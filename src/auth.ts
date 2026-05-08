import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { connectDB } from '@/lib/mongodb'
import { AppSettings } from '@/models/AppSettings'

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = credentials?.email as string | undefined
        const password = credentials?.password as string | undefined

        if (!email || !password || email !== process.env.ADMIN_EMAIL) return null

        // Check DB-stored hash first; fall back to env var
        await connectDB()
        const settings = await AppSettings.findOne().lean()
        const hash = settings?.passwordHash ?? process.env.ADMIN_PASSWORD_HASH

        if (hash && bcrypt.compareSync(password, hash)) {
          return { id: '1', email }
        }
        return null
      },
    }),
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
})
