import type { Metadata } from 'next'
import { AuthProvider } from '@/components/layout/AuthProvider'
import './globals.css'

export const metadata: Metadata = {
  title: 'clang-photo-manager',
  description: 'Personal photo library',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Read here (server) and handed to the browser helpers, so the auth host
  // isn't a NEXT_PUBLIC_ build-time constant. Empty only in a misconfigured
  // deploy; the server-side checks throw a clear error in that case.
  const authBaseUrl = (process.env.AUTH_BASE_URL ?? '').replace(/\/$/, '')

  return (
    <html lang="en">
      <body>
        <AuthProvider authBaseUrl={authBaseUrl}>{children}</AuthProvider>
      </body>
    </html>
  )
}
