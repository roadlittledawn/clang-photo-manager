import { NextResponse } from 'next/server'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { auth } from '@/auth'
import { s3, S3_BUCKET } from '@/lib/s3'

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/x-canon-cr2': 'cr2',
  'image/x-canon-cr3': 'cr3',
  'image/x-nikon-nef': 'nef',
  'image/x-sony-arw': 'arw',
  'image/tiff': 'tiff',
}

function extFromMime(mimeType: string, filename: string): string {
  if (MIME_TO_EXT[mimeType]) return MIME_TO_EXT[mimeType]
  const fromFilename = filename.split('.').pop()?.toLowerCase()
  return fromFilename ?? 'bin'
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { filename, mimeType, sha256 } = await req.json()
  if (!filename || !mimeType || !sha256) {
    return NextResponse.json({ error: 'filename, mimeType, sha256 required' }, { status: 400 })
  }

  const now = new Date()
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  const ext = extFromMime(mimeType, filename)
  const s3Key = `originals/${year}/${month}/${sha256}.${ext}`

  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: s3Key,
      ContentType: mimeType,
    }),
    { expiresIn: 3600 }
  )

  return NextResponse.json({ uploadUrl, s3Key })
}
