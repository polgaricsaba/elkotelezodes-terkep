import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Elköteleződés-térkép',
  description: 'Elköteleződés-mérés csapatoknak',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hu">
      <body className="font-sans">{children}</body>
    </html>
  )
}
