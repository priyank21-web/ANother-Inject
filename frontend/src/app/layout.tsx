import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/Providers'
import { Header } from '@/components/layout/Header'
import { Sidebar } from '@/components/layout/Sidebar'
import { Toaster } from '@/components/ui/toaster'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL('http://localhost:3000'),
  title: 'Resume Customizer Pro - AI-Powered Resume Enhancement',
  description: 'Transform your resume with AI-powered customization, bulk processing, and automated email delivery. Enterprise-grade solution for professionals.',
  keywords: 'resume, CV, customization, AI, job application, bulk processing, email automation',
  authors: [{ name: 'Resume Customizer Team' }],
  robots: 'index, follow',
  openGraph: {
    title: 'Resume Customizer Pro - AI-Powered Resume Enhancement',
    description: 'Transform your resume with AI-powered customization and bulk processing',
    type: 'website',
    locale: 'en_US',
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} min-h-screen bg-gray-50 dark:bg-gray-900`}>
        <Providers>
          <div className="flex h-screen overflow-hidden">
            {/* Sidebar */}
            <div className="hidden md:flex md:w-64 md:flex-col">
              <Sidebar />
            </div>
            
            {/* Main content area */}
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Header */}
              <Header />
              
              {/* Main content */}
              <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 dark:bg-gray-900">
                <div className="container mx-auto px-4 py-8 max-w-7xl">
                  {children}
                </div>
              </main>
            </div>
          </div>
          
          {/* Toast notifications */}
          <Toaster />
        </Providers>
      </body>
    </html>
  )
}
