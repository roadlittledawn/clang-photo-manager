import { NextResponse } from 'next/server'
import { authSettings } from '@/lib/auth/clang-auth'
import { requireUser } from '@/lib/auth/current-user'

// GET /api/settings — return masked config status and the signed-in account
export async function GET() {
  const guard = await requireUser()
  if (guard.response) return guard.response
  const { user } = guard

  return NextResponse.json({
    s3: {
      region:    process.env.AWS_REGION ?? null,
      bucket:    process.env.AWS_S3_BUCKET ?? null,
      hasKey:    !!process.env.AWS_ACCESS_KEY_ID,
      hasSecret: !!process.env.AWS_SECRET_ACCESS_KEY,
    },
    ai: {
      hasKey: !!process.env.ANTHROPIC_API_KEY,
    },
    db: {
      uri: process.env.MONGODB_URI
        ? process.env.MONGODB_URI.replace(/:\/\/[^@]+@/, '://***@')
        : null,
    },
    account: {
      email:       user.email,
      name:        user.name,
      roles:       user.roles,
      authBaseUrl: authSettings().authBaseUrl,
    },
  })
}
