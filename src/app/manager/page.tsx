'use client'
import { WideShell, Footer } from '@/components/Shell'
import { AppHeader } from '@/components/AppHeader'
import { useAppUser } from '@/lib/useAppUser'

export default function ManagerPage() {
  const { user, loading } = useAppUser('manager')

  if (loading || !user) {
    return (
      <WideShell>
        <p className="text-muted text-sm">Betöltés…</p>
      </WideShell>
    )
  }

  return (
    <WideShell>
      <AppHeader user={user} />
      <h1 className="font-serif text-2xl font-semibold mb-2">{user.group?.name ?? '—'}</h1>
      {/* A vezetői nézet egyelőre nincs megépítve. Az adatmodell és az admin API
          viszont támogatja (a GET a manager csoportjára szűr), ezért ez az oldal
          létezik: egy manager fiók így nem 404-be fut, hanem érthető választ kap. */}
      <p className="text-muted text-sm max-w-prose leading-relaxed">
        Vezetői nézet egyelőre nem készült. Az elköteleződés-eredményekért fordulj az
        adminisztrátorhoz.
      </p>
      <Footer />
    </WideShell>
  )
}
