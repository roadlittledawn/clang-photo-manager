import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth/current-user'
import { connectDB } from '@/lib/mongodb'
import { Album } from '@/models/Album'

type RouteContext = { params: Promise<{ id: string; shareId: string }> }

// DELETE /api/albums/[id]/share/[shareId] — revoke a share link
export async function DELETE(_req: Request, { params }: RouteContext) {
  const guard = await requireUser()
  if (guard.response) return guard.response

  const { id, shareId } = await params
  await connectDB()

  const album = await Album.findById(id)
  if (!album) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const before = album.shares.length
  album.shares = album.shares.filter((s) => String(s._id) !== shareId) as typeof album.shares
  if (album.shares.length === before) {
    return NextResponse.json({ error: 'Share not found' }, { status: 404 })
  }

  await album.save()
  return NextResponse.json({ ok: true })
}
