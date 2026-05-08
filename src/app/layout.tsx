import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'clang-photo-manager',
  description: 'Personal photo library',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
