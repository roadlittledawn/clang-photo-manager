import { NextResponse } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Types } from 'mongoose'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Album } from '@/models/Album'
import { Photo } from '@/models/Photo'

type RouteContext = { params: Promise<{ token: string; photoId: string }> }

async function signKey(key: string | undefined): Promise<string | null> {
  if (!key) return null
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), { expiresIn: 3600 })
}

// GET /api/share/[token]/photos/[photoId] — single photo detail for share viewer
export async function GET(_req: Request, { params }: RouteContext) {
  const { token, photoId } = await params

  await connectDB()

  const album = await Album.findOne({ 'shares.token': token }).lean()
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const share = (album.shares ?? []).find((s) => s.token === token)
  if (!share || share.expiresAt < new Date()) {
    return NextResponse.json({ error: 'Link expired' }, { status: 410 })
  }

  const shareMetadata = (album as { shareMetadata?: boolean }).shareMetadata !== false

  const photoIds = (album.photoIds ?? []) as Types.ObjectId[]
  const idx = photoIds.findIndex((id) => String(id) === photoId)
  if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const prevId = idx > 0 ? String(photoIds[idx - 1]) : null
  const nextId = idx < photoIds.length - 1 ? String(photoIds[idx + 1]) : null

  const selectFields = shareMetadata
    ? '_id thumbnailKeys s3Key filename takenAt sizeBytes gpsLat gpsLng exif rotation'
    : '_id thumbnailKeys s3Key filename takenAt sizeBytes rotation'

  const photo = await Photo.findById(photoId).select(selectFields).lean()
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const keys = photo.thumbnailKeys as Record<string, string> | undefined
  const [lgUrl, mdUrl, originalUrl] = await Promise.all([
    signKey(keys?.lg),
    signKey(keys?.md),
    signKey(photo.s3Key as string),
  ])

  return NextResponse.json({
    photo: {
      _id: String(photo._id),
      filename: photo.filename,
      takenAt: (photo.takenAt as Date | undefined)?.toISOString() ?? null,
      sizeBytes: photo.sizeBytes,
      exif: shareMetadata ? ((photo.exif as Record<string, unknown> | undefined) ?? null) : null,
      gpsLat: shareMetadata ? ((photo.gpsLat as number | undefined) ?? null) : null,
      gpsLng: shareMetadata ? ((photo.gpsLng as number | undefined) ?? null) : null,
      lgUrl,
      mdUrl,
      originalUrl,
      rotation: (photo.rotation as number | undefined) ?? 0,
    },
    prevId,
    nextId,
    shareMetadata,
  })
}
