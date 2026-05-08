import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { Album } from '@/models/Album'

type RouteContext = { params: Promise<{ id: string }> }

// POST /api/albums/[id]/share — generate a share token
export async function POST(req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json().catch(() => ({}))

  // Default expiry: 30 days; accept optional daysValid from body
  const daysValid = Math.min(Math.max(Number(body.daysValid ?? 30), 1), 365)
  const expiresAt = new Date(Date.now() + daysValid * 24 * 60 * 60 * 1000)
  const token = randomBytes(24).toString('base64url')

  await connectDB()
  const album = await Album.findById(id)
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  album.shares.push({ token, expiresAt } as never)
  await album.save()

  const share = album.shares[album.shares.length - 1]

  return NextResponse.json({
    share: {
      _id: String(share._id),
      token: share.token,
      expiresAt: share.expiresAt,
    },
  })
}

// GET /api/albums/[id]/share — list active shares
export async function GET(_req: Request, { params }: RouteContext) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await connectDB()
  const album = await Album.findById(id).select('shares').lean()
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const now = new Date()
  const shares = (album.shares ?? [])
    .filter((s) => s.expiresAt > now)
    .map((s) => ({
      _id: String(s._id),
      token: s.token,
      expiresAt: s.expiresAt,
    }))

  return NextResponse.json({ shares })
}
