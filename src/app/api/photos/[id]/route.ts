import { NextResponse } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Photo } from '@/models/Photo'

type RouteContext = { params: Promise<{ id: string }> }

async function signKey(key: string | undefined, ttl = 3600): Promise<string | null> {
  if (!key) return null
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), { expiresIn: ttl })
}

// GET /api/photos/[id]
export async function GET(_req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await connectDB()

  const photo = await Photo.findById(id).lean()
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const keys = photo.thumbnailKeys as Record<string, string> | undefined

  // Presign all useful sizes + the original
  const [lgUrl, mdUrl, originalUrl] = await Promise.all([
    signKey(keys?.lg),
    signKey(keys?.md),
    signKey(photo.s3Key, 3600),
  ])

  // Prev/next by takenAt desc, _id desc (same order as library grid)
  const [prev, next] = await Promise.all([
    Photo.findOne({
      $or: [
        { takenAt: { $gt: photo.takenAt } },
        { takenAt: photo.takenAt ?? null, _id: { $gt: photo._id } },
      ],
    }).sort({ takenAt: 1, _id: 1 }).select('_id').lean(),

    Photo.findOne({
      $or: [
        { takenAt: { $lt: photo.takenAt } },
        { takenAt: photo.takenAt ?? null, _id: { $lt: photo._id } },
      ],
    }).sort({ takenAt: -1, _id: -1 }).select('_id').lean(),
  ])

  return NextResponse.json({
    photo: {
      ...photo,
      _id: String(photo._id),
      lgUrl,
      mdUrl,
      originalUrl,
    },
    prevId: prev ? String(prev._id) : null,
    nextId: next ? String(next._id) : null,
  })
}

// PATCH /api/photos/[id]
export async function PATCH(req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const { addTag, removeTagSlug, rotation } = await req.json()

  await connectDB()
  const photo = await Photo.findById(id)
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (addTag && typeof addTag === 'string') {
    const slug = addTag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const already = photo.tags.some((t) => t.slug === slug)
    if (!already) {
      photo.tags.push({ name: addTag.trim(), slug, source: 'manual' })
    }
  }

  if (removeTagSlug && typeof removeTagSlug === 'string') {
    photo.tags = photo.tags.filter((t) => t.slug !== removeTagSlug)
  }

  if (typeof rotation === 'number' && [0, 90, 180, 270].includes(rotation)) {
    photo.rotation = rotation
  }

  await photo.save()

  return NextResponse.json({ tags: photo.tags })
}

// DELETE /api/photos/[id]
export async function DELETE(_req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await connectDB()

  const photo = await Photo.findById(id)
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Delete originals + all thumbnails from S3
  const { DeleteObjectCommand } = await import('@aws-sdk/client-s3')
  const keys = photo.thumbnailKeys as Record<string, string> | undefined
  const toDelete = [photo.s3Key, keys?.sm, keys?.md, keys?.lg].filter(Boolean) as string[]

  await Promise.allSettled(
    toDelete.map((key) => s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key })))
  )

  await photo.deleteOne()

  return NextResponse.json({ ok: true })
}
