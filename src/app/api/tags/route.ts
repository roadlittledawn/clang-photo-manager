import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth/current-user'
import { connectDB } from '@/lib/mongodb'
import { Photo } from '@/models/Photo'

export async function GET() {
  const guard = await requireUser()
  if (guard.response) return guard.response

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
