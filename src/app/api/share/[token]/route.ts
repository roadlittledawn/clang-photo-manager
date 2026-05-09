import { NextResponse } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Types } from 'mongoose'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Album } from '@/models/Album'
import { Photo } from '@/models/Photo'

type RouteContext = { params: Promise<{ token: string }> }

async function signKey(key: string | undefined): Promise<string | null> {
  if (!key) return null
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), { expiresIn: 3600 })
}

// GET /api/share/[token] — public album view (no auth)
export async function GET(req: Request, { params }: RouteContext) {
  const { token } = await params
  const { searchParams } = new URL(req.url)
  const offset = Math.max(0, Number(searchParams.get('offset') ?? '0'))
  const limit  = Math.min(Number(searchParams.get('limit') ?? '50'), 100)

  await connectDB()

  const album = await Album.findOne({ 'shares.token': token }).lean()
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Verify token hasn't expired
  const share = (album.shares ?? []).find((s) => s.token === token)
  if (!share || share.expiresAt < new Date()) {
    return NextResponse.json({ error: 'Link expired' }, { status: 410 })
  }

  const shareMetadata = (album as { shareMetadata?: boolean }).shareMetadata !== false

  const photoIds = (album.photoIds ?? []) as Types.ObjectId[]
  const page    = photoIds.slice(offset, offset + limit)
  const hasMore = offset + limit < photoIds.length

  const photos = await Photo.find({ _id: { $in: page } })
    .select('_id thumbnailKeys s3Key filename takenAt gpsLat gpsLng')
    .lean()

  const photoMap = new Map(photos.map((p) => [String(p._id), p]))
  const ordered  = page.map((pid) => photoMap.get(String(pid))).filter(Boolean)

  const photosWithUrls = await Promise.all(
    ordered.map(async (photo) => {
      const keys = photo!.thumbnailKeys as Record<string, string> | undefined
      const [thumbnailUrl, lgUrl, originalUrl] = await Promise.all([
        signKey(keys?.sm),
        signKey(keys?.lg),
        signKey(photo!.s3Key as string | undefined),
      ])
      return {
        _id: String(photo!._id),
        filename: photo!.filename,
        takenAt: photo!.takenAt,
        thumbnailUrl,
        lgUrl,
        originalUrl,
        gpsLat: (photo!.gpsLat as number | undefined) ?? null,
        gpsLng: (photo!.gpsLng as number | undefined) ?? null,
      }
    })
  )

  return NextResponse.json({
    album: {
      _id: String(album._id),
      name: album.name,
      photoCount: photoIds.length,
      shareMetadata,
    },
    photos: photosWithUrls,
    hasMore,
    nextOffset: hasMore ? offset + limit : null,
  })
}
