'use client'
import Link from 'next/link'
import { HeartHandshake, LogOut } from 'lucide-react'
import { signOut } from '@/lib/useAppUser'
import type { AppUser } from '@/lib/supabase'

/**
 * Fejléc a védett oldalakhoz. Az attitűd-térkép fejlécével szemben itt NINCS
 * al-navigáció: ez az app egyetlen admin nézetből áll (az elköteleződés-
 * eredmények), a csoportokat és a fiókokat az Attitűd-térkép kezeli.
 */
export function AppHeader({ user }: { user: AppUser }) {
  return (
    <header className="mb-7">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Link
          href={user.role === 'admin' ? '/admin' : '/manager'}
          className="flex items-center gap-2"
        >
          <HeartHandshake size={20} className="text-wheat" />
          <span className="font-mono text-[13px] tracking-[0.18em] text-wheat">
            ELKÖTELEZŐDÉS-TÉRKÉP
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] text-muted">
            {user.full_name} · {user.role === 'admin' ? 'admin' : user.group?.name ?? '—'}
          </span>
          <button
            onClick={signOut}
            className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] text-muted hover:border-clay hover:text-clay transition-colors"
          >
            <LogOut size={13} /> Kilépés
          </button>
        </div>
      </div>
    </header>
  )
}
