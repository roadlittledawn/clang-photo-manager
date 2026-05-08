import mongoose from 'mongoose'

const MONGODB_URI = process.env.MONGODB_URI!

if (!MONGODB_URI) {
  throw new Error('MONGODB_URI environment variable is not set')
}

// Cached connection for hot reloads in dev
declare global {
  // eslint-disable-next-line no-var
  var _mongooseConn: typeof mongoose | null
}

let cached = global._mongooseConn ?? null

export async function connectDB(): Promise<typeof mongoose> {
  if (cached) return cached

  cached = await mongoose.connect(MONGODB_URI)
  global._mongooseConn = cached
  return cached
}
