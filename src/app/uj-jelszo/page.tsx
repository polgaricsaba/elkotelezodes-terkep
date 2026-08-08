'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { NarrowShell, Brand, Footer } from '@/components/Shell'
import { PasswordInput } from '@/components/PasswordInput'

const labelClass = 'text-xs uppercase tracking-wider text-muted mb-1.5 block'
const buttonClass =
  'w-full flex items-center justify-center gap-2 rounded-lg bg-wheat px-5 py-3 font-semibold text-onwheat disabled:opacity-40'

const MIN_LENGTH = 8

type Phase = 'checking' | 'ready' | 'invalid'

/**
 * A jelszó-helyreállító levélben lévő link ide vezet. A Supabase kliens a
 * linkből felismeri a helyreállító munkamenetet (detectSessionInUrl), és
 * PASSWORD_RECOVERY eseményt küld — ettől kezdve tud jelszót írni a user.
 */
export default function UjJelszoPage() {
  const [phase, setPhase] = useState<Phase>('checking')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  useEffect(() => {
    let active = true

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') setPhase('ready')
    })

    async function check() {
      // Ha a link lejárt vagy már felhasználták, a Supabase a címsor
      // hash részében küldi vissza a hibát.
      if (window.location.hash.includes('error')) {
        if (active) setPhase('invalid')
        return
      }

      // PKCE-folyamat: a kódot munkamenetre kell váltani.
      const code = new URLSearchParams(window.location.search).get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (active) setPhase(error ? 'invalid' : 'ready')
        return
      }

      const { data } = await supabase.auth.getSession()
      if (!active) return
      // Az esemény késhet pár száz ezredmásodpercet, ezért csak akkor
      // mondjuk ki az érvénytelent, ha munkamenet sincs.
      if (data.session) setPhase('ready')
      else
        setTimeout(() => {
          if (active) setPhase((p) => (p === 'checking' ? 'invalid' : p))
        }, 1500)
    }

    check()
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (password.length < MIN_LENGTH) {
      setError(`A jelszó legalább ${MIN_LENGTH} karakter legyen.`)
      return
    }
    if (password !== password2) {
      setError('A két jelszó nem egyezik.')
      return
    }

    setSaving(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setError('Nem sikerült elmenteni: ' + updateError.message)
      setSaving(false)
      return
    }

    // Kiléptetjük, hogy tisztán, az új jelszóval lépjen be.
    await supabase.auth.signOut()
    router.push('/login?jelszo=ok')
  }

  return (
    <NarrowShell>
      <Brand />
      <h1 className="font-serif text-3xl font-semibold mb-5">Új jelszó megadása</h1>

      {phase === 'checking' && <p className="text-muted text-sm">Link ellenőrzése…</p>}

      {phase === 'invalid' && (
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed">
            Ez a link érvénytelen vagy lejárt. A jelszóbeállító link egy óráig érvényes, és csak
            egyszer használható fel.
          </p>
          <p className="text-muted text-sm leading-relaxed">
            Kérj egy újat a belépő oldalon, az „Elfelejtett jelszó?” gombbal.
          </p>
          <button type="button" onClick={() => router.push('/login')} className={buttonClass}>
            Vissza a belépéshez
          </button>
        </div>
      )}

      {phase === 'ready' && (
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div>
            <label className={labelClass} htmlFor="pw1">
              Új jelszó
            </label>
            <PasswordInput
              id="pw1"
              value={password}
              onChange={setPassword}
              autoFocus
              autoComplete="new-password"
            />
            <p className="text-muted text-xs mt-1.5">Legalább {MIN_LENGTH} karakter.</p>
          </div>
          <div>
            <label className={labelClass} htmlFor="pw2">
              Új jelszó még egyszer
            </label>
            <PasswordInput
              id="pw2"
              value={password2}
              onChange={setPassword2}
              autoComplete="new-password"
            />
          </div>

          {error && <p className="text-clay text-[13px]">{error}</p>}

          <button type="submit" disabled={saving} className={buttonClass}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            Jelszó mentése
          </button>
        </form>
      )}

      <Footer />
    </NarrowShell>
  )
}
