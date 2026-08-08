import Link from 'next/link'
import { ArrowRight, KeyRound, LogIn } from 'lucide-react'
import { NarrowShell, Brand, Footer } from '@/components/Shell'

export default function HomePage() {
  return (
    <NarrowShell>
      <Brand />
      <h1 className="font-serif text-3xl font-semibold mb-3">Elköteleződés-mérés</h1>
      <p className="text-muted text-sm leading-relaxed mb-7">
        Rövid, névtelen kérdőív a csapat elköteleződéséről. A válaszaid nem köthetők vissza
        hozzád — az eredmény csak csoportszinten, összesítve jelenik meg.
      </p>

      <Link
        href="/kitolt"
        className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-4 mb-3 hover:border-wheat transition-colors"
      >
        <span className="flex items-center gap-3">
          <KeyRound size={18} className="text-wheat" />
          <span>
            <span className="block font-semibold">Kitöltöm a kérdőívet</span>
            <span className="block text-xs text-muted mt-0.5">A kapott kitöltési kóddal</span>
          </span>
        </span>
        <ArrowRight size={16} className="text-muted shrink-0" />
      </Link>

      <Link
        href="/login"
        className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-4 hover:border-wheat transition-colors"
      >
        <span className="flex items-center gap-3">
          <LogIn size={18} className="text-sage" />
          <span>
            <span className="block font-semibold">Belépés</span>
            <span className="block text-xs text-muted mt-0.5">Vezetőknek és adminnak</span>
          </span>
        </span>
        <ArrowRight size={16} className="text-muted shrink-0" />
      </Link>

      <Footer />
    </NarrowShell>
  )
}
