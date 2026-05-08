import { NextResponse } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Types } from 'mongoose'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Album } from '@/models/Album'
import { Photo } from '@/models/Photo'

async function signKey(key: string | undefined): Promise<string | null> {
  if (!key) return null
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), { expiresIn: 3600 })
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// GET /api/albums
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await connectDB()
  const albums = await Album.find().sort({ createdAt: -1 }).lean()

  // For each album resolve a cover photo thumbnail URL
  const albumsWithCovers = await Promise.all(
    albums.map(async (album) => {
      const coverId = album.coverPhotoId ?? album.photoIds?.[0]
      let coverUrl: string | null = null

      if (coverId) {
        const photo = await Photo.findById(coverId).select('thumbnailKeys').lean()
        const sm = (photo?.thumbnailKeys as Record<string, string> | undefined)?.sm
        coverUrl = await signKey(sm)
      }

      return {
        _id: String(album._id),
        name: album.name,
        slug: album.slug,
        photoCount: album.photoIds?.length ?? 0,
        coverUrl,
      }
    })
  )

  return NextResponse.json({ albums: albumsWithCovers })
}

// POST /api/albums
export async function POST(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { name } = await req.json()
  if (!name?.trim()) return NextResponse.json({ error: 'name required' }, { status: 400 })

  await connectDB()

  // Ensure unique slug
  let slug = slugify(name.trim())
  const existing = await Album.countDocuments({ slug })
  if (existing > 0) slug = `${slug}-${Date.now()}`

  const album = await Album.create({
    name: name.trim(),
    slug,
    photoIds: [],
    shares: [],
  })

  return NextResponse.json(
    { album: { _id: String(album._id), name: album.name, slug: album.slug } },
    { status: 201 }
  )
}
