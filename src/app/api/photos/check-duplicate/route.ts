import { NextResponse } from 'next/server'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Photo } from '@/models/Photo'

export async function POST(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { sha256 } = await req.json()
  if (!sha256) return NextResponse.json({ error: 'sha256 required' }, { status: 400 })

  await connectDB()
  const existing = await Photo.findOne({ sha256 }).lean()

  if (!existing) {
    return NextResponse.json({ exists: false })
  }

  // Generate a short-lived presigned URL for the small thumbnail so the
  // DuplicateWarning modal can display the existing photo.
  let thumbnailUrl: string | null = null
  const smKey = (existing.thumbnailKeys as Record<string, string> | undefined)?.sm
  if (smKey) {
    thumbnailUrl = await getSignedUrl(
      s3,
      new GetObjectCommand({ Bucket: S3_BUCKET, Key: smKey }),
      { expiresIn: 3600 }
    )
  }

  return NextResponse.json({
    exists: true,
    photo: {
      id: String(existing._id),
      filename: existing.filename,
      sizeBytes: existing.sizeBytes,
      takenAt: existing.takenAt ?? null,
      thumbnailUrl,
    },
  })
}
