import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { Photo } from '@/models/Photo'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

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
