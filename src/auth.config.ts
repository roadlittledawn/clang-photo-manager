import type { NextAuthConfig } from 'next-auth'

// Lightweight config — no Node.js/DB imports. Safe to use in Edge middleware.
export const authConfig = {
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  providers: [],
  callbacks: {},
} satisfies NextAuthConfig
