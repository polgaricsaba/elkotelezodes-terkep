import Link from 'next/link'
import { Compass } from 'lucide-react'

/** Keskeny, mobilra tervezett oszlop — a kitöltő és a belépő oldalakhoz. */
export function NarrowShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg text-ink flex justify-center px-4 py-8">
      <div className="w-full max-w-[480px] flex flex-col">{children}</div>
    </div>
  )
}

/** Széles felület — a manager/admin nézetekhez, ahol hőtérkép is elfér. */
export function WideShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg text-ink px-4 py-8">
      <div className="mx-auto w-full max-w-6xl flex flex-col">{children}</div>
    </div>
  )
}

export function Brand({ label = 'ELKÖTELEZŐDÉS-TÉRKÉP' }: { label?: string }) {
  return (
    <Link href="/" className="flex items-center gap-2 mb-5 w-fit">
      <Compass size={20} className="text-wheat" />
      <span className="font-mono text-[13px] tracking-[0.18em] text-wheat">{label}</span>
    </Link>
  )
}

export function Footer() {
  return (
    <footer className="mt-12 pt-5 border-t border-line text-center font-mono text-[11px] text-muted">
      © Polgári Csaba. Minden jog fenntartva.
    </footer>
  )
}
