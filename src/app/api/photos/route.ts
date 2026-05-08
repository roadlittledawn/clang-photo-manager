import { NextResponse } from 'next/server'
import { after } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Photo } from '@/models/Photo'
import { processPhoto } from '@/lib/processing'

export async function GET(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const cursor    = searchParams.get('cursor') ?? undefined
  const limit     = Math.min(Number(searchParams.get('limit') ?? '50'), 100)
  const tagsParam = searchParams.get('tags')   // comma-separated slugs
  const dateFrom  = searchParams.get('dateFrom')
  const dateTo    = searchParams.get('dateTo')
  const camera    = searchParams.get('camera')

  await connectDB()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: Record<string, any> = {}

  if (tagsParam) {
    const slugs = tagsParam.split(',').map((s) => s.trim()).filter(Boolean)
    if (slugs.length) filter['tags.slug'] = { $in: slugs }
  }

  if (dateFrom || dateTo) {
    filter.takenAt = {}
    if (dateFrom) filter.takenAt.$gte = new Date(dateFrom)
    if (dateTo)   filter.takenAt.$lte = new Date(dateTo)
  }

  if (camera) {
    filter['exif.Model'] = new RegExp(camera, 'i')
  }

  if (cursor) {
    filter._id = { $lt: cursor }
  }

  const photos = await Photo.find(filter)
    .sort({ takenAt: -1, _id: -1 })
    .limit(limit + 1)
    .select('_id thumbnailKeys filename takenAt tags gpsLat gpsLng sizeBytes')
    .lean()

  const hasMore = photos.length > limit
  if (hasMore) photos.pop()

  // Generate presigned URLs for sm thumbnails (signing is local, no S3 request)
  const photosWithUrls = await Promise.all(
    photos.map(async (photo) => {
      const keys = photo.thumbnailKeys as Record<string, string> | undefined
      const smKey = keys?.sm
      const thumbnailUrl = smKey
        ? await getSignedUrl(
            s3,
            new GetObjectCommand({ Bucket: S3_BUCKET, Key: smKey }),
            { expiresIn: 3600 }
          )
        : null
      return { ...photo, _id: String(photo._id), thumbnailUrl }
    })
  )

  return NextResponse.json({
    photos: photosWithUrls,
    nextCursor: hasMore ? String(photos[photos.length - 1]._id) : null,
  })
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { s3Key, filename, mimeType, sha256, sizeBytes } = await req.json()
  if (!s3Key || !filename || !mimeType || !sha256 || !sizeBytes) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  await connectDB()

  const photo = await Photo.create({
    s3Key,
    filename,
    mimeType,
    sha256,
    sizeBytes,
    thumbnailKeys: {},
    tags: [],
  })

  const photoId = String(photo._id)

  after(async () => {
    await processPhoto(photoId, s3Key)
  })

  return NextResponse.json({ photo: { id: photoId, s3Key, filename } }, { status: 201 })
}
