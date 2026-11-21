import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth/current-user'
import { connectDB } from '@/lib/mongodb'
import { Photo } from '@/models/Photo'

export async function GET() {
  const guard = await requireUser()
  if (guard.response) return guard.response

  await connectDB()

  const cameras = await Photo.aggregate([
    { $match: { 'exif.Model': { $exists: true, $ne: null } } },
    {
      $group: {
        _id: '$exif.Model',
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
    { $project: { _id: 0, model: '$_id', count: 1 } },
  ])

  return NextResponse.json({ cameras })
}
