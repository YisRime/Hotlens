import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '我的日报',
  description: '按本机关注源、标签与话题过滤的个性化日报视图。',
}

export default function MyDigestLayout({ children }: { children: React.ReactNode }) {
  return children
}
