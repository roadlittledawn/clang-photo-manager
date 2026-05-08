import { NextResponse } from 'next/server'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { anthropic } from '@/lib/anthropic'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { s3, S3_BUCKET } from '@/lib/s3'
import { Photo } from '@/models/Photo'

async function signKey(key: string | undefined): Promise<string | null> {
  if (!key) return null
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }), { expiresIn: 3600 })
}

interface SearchIntent {
  tags: string[]
  dateHint: {
    year?: number
    season?: 'spring' | 'summer' | 'fall' | 'winter'
    after?: string  // ISO date string
    before?: string // ISO date string
  } | null
  location: string | null
}

function parseIntent(text: string): SearchIntent | null {
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    return JSON.parse(match[0]) as SearchIntent
  } catch {
    return null
  }
}

// Map season name → UTC month range [start, end] (1-based)
const SEASON_MONTHS: Record<string, [number, number]> = {
  spring: [3, 5],
  summer: [6, 8],
  fall:   [9, 11],
  autumn: [9, 11],
  winter: [12, 2], // wraps year — handled below
}

function buildDateRange(dateHint: SearchIntent['dateHint']): { $gte?: Date; $lte?: Date } | null {
  if (!dateHint) return null

  if (dateHint.after || dateHint.before) {
    const range: { $gte?: Date; $lte?: Date } = {}
    if (dateHint.after) range.$gte = new Date(dateHint.after)
    if (dateHint.before) range.$lte = new Date(dateHint.before)
    return range
  }

  const year = dateHint.year
  const season = dateHint.season?.toLowerCase()

  if (year && season && SEASON_MONTHS[season]) {
    const [startMonth, endMonth] = SEASON_MONTHS[season]
    if (season === 'winter') {
      // e.g. "winter 2023" → Dec 2023 – Feb 2024
      return {
        $gte: new Date(`${year}-12-01`),
        $lte: new Date(`${year + 1}-02-28`),
      }
    }
    return {
      $gte: new Date(`${year}-${String(startMonth).padStart(2, '0')}-01`),
      $lte: new Date(`${year}-${String(endMonth).padStart(2, '0')}-30`),
    }
  }

  if (year) {
    return {
      $gte: new Date(`${year}-01-01`),
      $lte: new Date(`${year}-12-31`),
    }
  }

  if (season && SEASON_MONTHS[season]) {
    // No year — match that season across all years using $expr not practical;
    // fall back to last occurrence of that season
    const now = new Date()
    const [startMonth, endMonth] = SEASON_MONTHS[season]
    const y = now.getFullYear()
    return {
      $gte: new Date(`${y}-${String(startMonth).padStart(2, '0')}-01`),
      $lte: new Date(`${y}-${String(endMonth).padStart(2, '0')}-30`),
    }
  }

  return null
}

export async function GET(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q')?.trim()
  const cursor = searchParams.get('cursor') ?? undefined
  const limit = Math.min(Number(searchParams.get('limit') ?? '50'), 100)

  if (!q) return NextResponse.json({ error: 'q required' }, { status: 400 })

  // Ask Claude to parse the query into structured intent
  let intent: SearchIntent | null = null
  let interpretation = q

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      messages: [
        {
          role: 'user',
          content: `Parse this photo search query into structured intent.
Query: "${q}"

Return only valid JSON with these keys:
- "tags": array of tag/keyword strings to match (e.g. ["sunset", "beach", "portrait"])
- "dateHint": object with optional fields "year" (number), "season" (spring|summer|fall|winter), "after" (ISO date), "before" (ISO date) — or null if no date mentioned
- "location": location or landmark name string if mentioned, otherwise null`,
        },
      ],
    })

    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { type: 'text'; text: string }).text)
      .join('')

    intent = parseIntent(text)

    if (intent) {
      const parts: string[] = []
      if (intent.tags.length) parts.push(`tags: ${intent.tags.join(', ')}`)
      if (intent.location) parts.push(`location: ${intent.location}`)
      if (intent.dateHint?.year) parts.push(`year: ${intent.dateHint.year}`)
      if (intent.dateHint?.season) parts.push(`season: ${intent.dateHint.season}`)
      if (parts.length) interpretation = parts.join(' · ')
    }
  } catch (err) {
    console.error('[search] Claude intent parsing failed:', err)
    // Fall back to simple tag search using the raw query words
    intent = { tags: q.split(/\s+/), dateHint: null, location: null }
  }

  // Build MongoDB query from intent
  await connectDB()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: Record<string, any> = {}

  const tagSlugs: string[] = []
  if (intent?.tags.length) {
    tagSlugs.push(...intent.tags.map((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-')))
  }
  if (intent?.location) {
    tagSlugs.push(intent.location.toLowerCase().replace(/[^a-z0-9]+/g, '-'))
  }

  if (tagSlugs.length) {
    filter['tags.slug'] = { $in: tagSlugs }
  }

  const dateRange = intent?.dateHint ? buildDateRange(intent.dateHint) : null
  if (dateRange) {
    filter.takenAt = dateRange
  }

  if (cursor) {
    filter._id = { $lt: cursor }
  }

  const photos = await Photo.find(filter)
    .sort({ takenAt: -1, _id: -1 })
    .limit(limit + 1)
    .select('_id s3Key thumbnailKeys filename takenAt tags gpsLat gpsLng')
    .lean()

  const hasMore = photos.length > limit
  if (hasMore) photos.pop()

  const photosWithUrls = await Promise.all(
    photos.map(async (photo) => {
      const keys = photo.thumbnailKeys as Record<string, string> | undefined
      const thumbnailUrl = await signKey(keys?.sm)
      return { ...photo, _id: String(photo._id), thumbnailUrl }
    })
  )

  return NextResponse.json({
    photos: photosWithUrls,
    interpretation,
    nextCursor: hasMore ? String(photos[photos.length - 1]._id) : null,
  })
}
