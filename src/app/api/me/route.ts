import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth/current-user'

// GET /api/me — the signed-in user and token expiry; drives AuthProvider
export async function GET() {
  const guard = await requireUser()
  if (guard.response) return guard.response
  return NextResponse.json(guard.user, { headers: { 'Cache-Control': 'no-store' } })
}
