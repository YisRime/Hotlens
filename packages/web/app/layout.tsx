import type { Metadata } from 'next'

import './globals.css'
import { siteUrl } from '../src/site-url'

const DESCRIPTION = '自托管的资讯与热榜聚合器：同一事件跨平台只出现一次。'

export const metadata: Metadata = {

  metadataBase: new URL(siteUrl()),
  title: {
    default: 'HotLens · 热镜',

    template: '%s · HotLens',
  },
  description: DESCRIPTION,
  applicationName: 'HotLens',

  alternates: { types: { 'application/rss+xml': '/feed.xml' } },
  openGraph: {
    type: 'website',
    siteName: 'HotLens · 热镜',
    locale: 'zh_CN',
    title: 'HotLens · 热镜',
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary',
    title: 'HotLens · 热镜',
    description: DESCRIPTION,
  },
}

import { LocalData } from '../components/local-data'
import { MobileNav } from '../components/mobile-nav'
import { ServiceWorkerRegister } from '../components/sw-register'
import { ThemeToggle } from '../components/theme-toggle'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script src={(process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/theme-init.js'} />
      </head>
      <body className="min-h-screen bg-neutral-950 text-neutral-100 antialiased">
        { }
        <a href="#main" className="skip-link">
          跳到正文
        </a>
        { }
        <div id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pb-24 outline-none">
          {children}
          <div className="mt-8 flex items-center justify-end gap-3 border-t border-neutral-900 pt-4">
            <LocalData />
            <ThemeToggle />
          </div>
        </div>
        <MobileNav />
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
