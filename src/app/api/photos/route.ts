import { NextResponse } from 'next/server'
import { after } from 'next/server'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { Photo } from '@/models/Photo'
import { processPhoto } from '@/lib/processing'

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

  // Background: EXIF extraction + thumbnail generation
  // Runs after the response is sent — does not block the client
  after(async () => {
    await processPhoto(photoId, s3Key)
  })

  return NextResponse.json({ photo: { id: photoId, s3Key, filename } }, { status: 201 })
}
