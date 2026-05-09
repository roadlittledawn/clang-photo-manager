import { NextResponse } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Types } from 'mongoose'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Album } from '@/models/Album'
import { Photo } from '@/models/Photo'

type RouteContext = { params: Promise<{ id: string }> }

async function signKey(key: string | undefined): Promise<string | null> {
  if (!key) return null
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), { expiresIn: 3600 })
}

// GET /api/albums/[id]  — album metadata + paginated photos
export async function GET(req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const { searchParams } = new URL(req.url)
  const offset = Math.max(0, Number(searchParams.get('offset') ?? '0'))
  const limit  = Math.min(Number(searchParams.get('limit') ?? '50'), 100)

  await connectDB()
  const album = await Album.findById(id).lean()
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const photoIds = (album.photoIds ?? []) as Types.ObjectId[]
  const page     = photoIds.slice(offset, offset + limit)
  const hasMore  = offset + limit < photoIds.length

  // Fetch photos and restore album order
  const photos = await Photo.find({ _id: { $in: page } })
    .select('_id thumbnailKeys filename takenAt tags gpsLat gpsLng sizeBytes')
    .lean()

  const photoMap = new Map(photos.map((p) => [String(p._id), p]))
  const ordered  = page.map((pid) => photoMap.get(String(pid))).filter(Boolean)

  const photosWithUrls = await Promise.all(
    ordered.map(async (photo) => {
      const keys = photo!.thumbnailKeys as Record<string, string> | undefined
      const thumbnailUrl = await signKey(keys?.sm)
      return { ...photo, _id: String(photo!._id), thumbnailUrl }
    })
  )

  return NextResponse.json({
    album: {
      _id: String(album._id),
      name: album.name,
      slug: album.slug,
      coverPhotoId: album.coverPhotoId ? String(album.coverPhotoId) : null,
      photoCount: photoIds.length,
      shareMetadata: album.shareMetadata !== false,
    },
    photos: photosWithUrls,
    hasMore,
    nextOffset: hasMore ? offset + limit : null,
  })
}

// PATCH /api/albums/[id]
export async function PATCH(req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json()
  const { name, coverPhotoId, addPhotoId, addPhotoIds, removePhotoId, shareMetadata } = body

  await connectDB()
  const album = await Album.findById(id)
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (name?.trim()) album.name = name.trim()
  if (typeof shareMetadata === 'boolean') album.shareMetadata = shareMetadata

  if (coverPhotoId) album.coverPhotoId = new Types.ObjectId(coverPhotoId)

  if (addPhotoId) {
    const oid = new Types.ObjectId(addPhotoId)
    const already = album.photoIds.some((pid) => pid.equals(oid))
    if (!already) album.photoIds.push(oid)
  }

  if (addPhotoIds?.length) {
    const existing = new Set(album.photoIds.map((p: Types.ObjectId) => p.toString()))
    const newIds = (addPhotoIds as string[]).filter((id: string) => !existing.has(id))
    album.photoIds.push(...newIds.map((id: string) => new Types.ObjectId(id)))
  }

  if (removePhotoId) {
    const oid = new Types.ObjectId(removePhotoId)
    album.photoIds = album.photoIds.filter((pid) => !pid.equals(oid))
  }

  await album.save()

  return NextResponse.json({
    album: {
      _id: String(album._id),
      name: album.name,
      photoCount: album.photoIds.length,
      shareMetadata: album.shareMetadata !== false,
    },
  })
}

// DELETE /api/albums/[id]  — photos remain in library
export async function DELETE(_req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await connectDB()

  const album = await Album.findById(id)
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  await album.deleteOne()
  return NextResponse.json({ ok: true })
}
