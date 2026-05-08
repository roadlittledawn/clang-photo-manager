/**
 * AI auto-tagging via Claude Vision.
 * Called server-side after thumbnails are ready.
 */
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { anthropic } from './anthropic'
import { s3, S3_BUCKET } from './s3'
import { connectDB } from './mongodb'
import { Photo } from '@/models/Photo'

interface TaggingResult {
  scene: string[]
  landmarks: string[]
  confidence: Record<string, number>
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function parseTaggingResponse(text: string): TaggingResult | null {
  // Extract JSON from the response (Claude may wrap it in markdown)
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    return JSON.parse(match[0]) as TaggingResult
  } catch {
    return null
  }
}

export async function tagPhoto(photoId: string, thumbnailKey: string): Promise<void> {
  await connectDB()

  // Short-lived presigned URL so Claude can fetch the image
  const thumbnailUrl = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: thumbnailKey }),
    { expiresIn: 300 }
  )

  let result: TaggingResult | null = null

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'url', url: thumbnailUrl },
            },
            {
              type: 'text',
              text: `Analyze this photo and return a JSON object with exactly these keys:
- "scene": array of scene and subject labels (e.g. ["beach", "sunset", "portrait", "architecture"])
- "landmarks": array of recognizable location or landmark names, empty array if none (e.g. ["Eiffel Tower", "Paris"])
- "confidence": object mapping every tag from both arrays to a 0.0–1.0 confidence score

Return only valid JSON, no markdown, no explanation.`,
            },
          ],
        },
      ],
    })

    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { type: 'text'; text: string }).text)
      .join('')

    result = parseTaggingResponse(text)
  } catch (err) {
    console.error(`[tagging] Claude Vision failed for ${photoId}:`, err)
    return
  }

  if (!result) {
    console.error(`[tagging] Could not parse Claude response for ${photoId}`)
    return
  }

  const allTags = [
    ...result.scene.map((name) => ({ name, source: 'ai' as const })),
    ...result.landmarks.map((name) => ({ name, source: 'ai' as const })),
  ]

  const tagDocs = allTags.map(({ name, source }) => ({
    name,
    slug: slugify(name),
    source,
    confidence: result!.confidence[name] ?? null,
  }))

  await Photo.findByIdAndUpdate(photoId, {
    $push: { tags: { $each: tagDocs } },
    aiTagsGeneratedAt: new Date(),
  })
}
