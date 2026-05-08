import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { connectDB } from '@/lib/mongodb'
import { Photo } from '@/models/Photo'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await connectDB()

  const tags = await Photo.aggregate([
    { $unwind: '$tags' },
    {
      $group: {
        _id: '$tags.slug',
        name:  { $first: '$tags.name' },
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
    { $project: { _id: 0, slug: '$_id', name: 1, count: 1 } },
  ])

  return NextResponse.json({ tags })
}
