import Link from 'next/link'

const LINKS = [
  { href: '/', label: '看板' },
  { href: '/search', label: '搜索' },
  { href: '/digests', label: '日报' },
  { href: '/health', label: '健康' },
] as const

export function MobileNav() {
  return (
    <nav
      aria-label="移动端导航"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-800 bg-neutral-950/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="grid grid-cols-4">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="flex min-h-11 items-center justify-center text-xs text-neutral-400 hover:text-neutral-100"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
