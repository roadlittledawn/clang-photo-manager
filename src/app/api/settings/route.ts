import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { AppSettings } from '@/models/AppSettings'

// GET /api/settings — return masked config status
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await connectDB()
  const settings = await AppSettings.findOne().lean()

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
      email:           process.env.ADMIN_EMAIL ?? null,
      passwordFromDb:  !!settings?.passwordHash,
    },
  })
}

// PATCH /api/settings — change password
export async function PATCH(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { currentPassword, newPassword } = await req.json()

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: 'currentPassword and newPassword required' }, { status: 400 })
  }
  if ((newPassword as string).length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 })
  }

  await connectDB()
  const settings = await AppSettings.findOne()
  const currentHash = settings?.passwordHash ?? process.env.ADMIN_PASSWORD_HASH

  if (!currentHash || !bcrypt.compareSync(currentPassword, currentHash)) {
    return NextResponse.json({ error: 'Current password is incorrect' }, { status: 403 })
  }

  const newHash = await bcrypt.hash(newPassword, 12)

  if (settings) {
    settings.passwordHash = newHash
    settings.updatedAt = new Date()
    await settings.save()
  } else {
    await AppSettings.create({ passwordHash: newHash })
  }

  return NextResponse.json({ ok: true })
}
