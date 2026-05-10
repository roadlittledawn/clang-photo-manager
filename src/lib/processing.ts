/**
 * Server-side photo processing: EXIF extraction + thumbnail generation + AI tagging.
 * Called inside after() so it runs after the API response is sent.
 */
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { s3, S3_BUCKET } from './s3'
import { connectDB } from './mongodb'
import { Photo } from '@/models/Photo'
import { tagPhoto } from './tagging'

const THUMBNAIL_SIZES = [
  { name: 'sm', px: 400 },
  { name: 'md', px: 1200 },
  { name: 'lg', px: 2400 },
] as const

async function downloadFromS3(s3Key: string): Promise<Buffer> {
  const response = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key })
  )
  const bytes = await (response.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray()
  return Buffer.from(bytes)
}

export async function processPhoto(photoId: string, s3Key: string): Promise<void> {
  await connectDB()

  let buffer: Buffer
  try {
    buffer = await downloadFromS3(s3Key)
  } catch (err) {
    console.error(`[processing] Failed to download ${s3Key}:`, err)
    return
  }

  // --- EXIF extraction ---
  try {
    const exifr = (await import('exifr')).default
    const exif = await exifr.parse(buffer, {
      gps: true,
      tiff: true,
      xmp: false,
      iptc: false,
    })
    if (exif) {
      const update: Record<string, unknown> = { exif }
      if (exif.DateTimeOriginal instanceof Date) update.takenAt = exif.DateTimeOriginal
      if (exif.latitude != null) update.gpsLat = exif.latitude
      if (exif.longitude != null) update.gpsLng = exif.longitude
      await Photo.findByIdAndUpdate(photoId, update)
    }
  } catch (err) {
    console.error(`[processing] EXIF extraction failed for ${photoId}:`, err)
  }

  // --- Thumbnail generation ---
  // Derive sha256 from key: originals/{year}/{month}/{sha256}.{ext}
  const basename = s3Key.split('/').pop() ?? ''
  const sha256 = basename.replace(/\.[^.]+$/, '')

  const thumbnailKeys: Record<string, string> = {}
  let imageWidth: number | undefined
  let imageHeight: number | undefined

  for (const { name, px } of THUMBNAIL_SIZES) {
    try {
      const image = sharp(buffer)

      if (name === 'sm') {
        const meta = await sharp(buffer).rotate().metadata()
        imageWidth = meta.width
        imageHeight = meta.height
      }

      const webpBuffer = await sharp(buffer)
        .rotate()
        .resize(px, px, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer()

      const thumbKey = `thumbnails/${sha256}/${name}.webp`
      await s3.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: thumbKey,
          Body: webpBuffer,
          ContentType: 'image/webp',
        })
      )
      thumbnailKeys[name] = thumbKey
    } catch (err) {
      console.error(`[processing] Thumbnail ${name} failed for ${photoId}:`, err)
    }
  }

  const update: Record<string, unknown> = { thumbnailKeys }
  if (imageWidth) update.width = imageWidth
  if (imageHeight) update.height = imageHeight

  await Photo.findByIdAndUpdate(photoId, update)

  // AI tagging — uses the md thumbnail (best balance of detail vs size)
  if (thumbnailKeys.md) {
    await tagPhoto(photoId, thumbnailKeys.md)
  }
}
