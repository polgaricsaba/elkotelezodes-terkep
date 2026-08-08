'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, MailCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { NarrowShell, Brand, Footer } from '@/components/Shell'
import { PasswordInput } from '@/components/PasswordInput'
import { logVisit } from '@/lib/visit'

const labelClass = 'text-xs uppercase tracking-wider text-muted mb-1.5 block'
const inputClass =
  'w-full rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none focus:border-wheat'
const buttonClass =
  'w-full flex items-center justify-center gap-2 rounded-lg bg-wheat px-5 py-3 font-semibold text-onwheat disabled:opacity-40'

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [passwordChanged, setPasswordChanged] = useState(false)
  const router = useRouter()

  useEffect(() => {
    setPasswordChanged(new URLSearchParams(window.location.search).get('jelszo') === 'ok')
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError || !data.user) {
      setError('Hibás e-mail vagy jelszó.')
      setLoading(false)
      return
    }

    // Az Auth közös az Attitűd-térképpel és a kompetencia-térképpel, ezért a
    // sikeres belépés önmagában még nem jelent hozzáférést: att_app_users sor
    // kell hozzá. Ugyanaz a fiók lép be ebbe az appba is.
    const { data: appUser } = await supabase
      .from('att_app_users')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle()

    if (!appUser) {
      await supabase.auth.signOut()
      setError('Ehhez a fiókhoz nincs hozzáférés az Elköteleződés-térképhez.')
      setLoading(false)
      return
    }

    const { data: session } = await supabase.auth.getSession()
    logVisit('/login', { token: session.session?.access_token })
    router.push(appUser.role === 'admin' ? '/admin' : '/manager')
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/uj-jelszo`,
    })

    // Szándékosan akkor is sikert jelzünk, ha nincs ilyen fiók: különben a
    // belépő oldal elárulná, mely e-mail-címek léteznek a rendszerben.
    setSent(true)
    setLoading(false)
  }

  function switchTo(next: 'login' | 'forgot') {
    setMode(next)
    setError('')
    setSent(false)
    setPassword('')
  }

  return (
    <NarrowShell>
      <Brand />

      {mode === 'login' ? (
        <>
          <h1 className="font-serif text-3xl font-semibold mb-1">Belépés</h1>
          <p className="text-muted text-sm mb-6">Vezetőknek és adminnak.</p>

          {passwordChanged && (
            <p className="mb-5 rounded-lg border border-sage/40 bg-surface px-3 py-2.5 text-[13px] text-sage">
              Az új jelszó elmentve. Jelentkezz be vele.
            </p>
          )}

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <label className={labelClass} htmlFor="email">
                E-mail
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nev@ceg.hu"
                autoComplete="username"
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="password">
                Jelszó
              </label>
              <PasswordInput id="password" value={password} onChange={setPassword} />
            </div>

            {error && <p className="text-clay text-[13px]">{error}</p>}

            <button type="submit" disabled={loading} className={buttonClass}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : null}
              Belépés
            </button>
          </form>

          <button
            type="button"
            onClick={() => switchTo('forgot')}
            className="mt-5 text-[13px] text-muted hover:text-wheat transition-colors py-2"
          >
            Elfelejtett jelszó?
          </button>
        </>
      ) : (
        <>
          <h1 className="font-serif text-3xl font-semibold mb-1">Új jelszó kérése</h1>

          {sent ? (
            <div className="flex flex-col gap-4 mt-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-sage/40 bg-surface px-3 py-3 text-[13px] text-sage">
                <MailCheck size={16} className="shrink-0 mt-0.5" />
                <span>
                  Ha ehhez az e-mail-címhez tartozik fiók, elküldtük rá a jelszóbeállító linket.
                  Nézd meg a postaládádat — a levélszemét mappát is.
                </span>
              </div>
              <p className="text-muted text-xs">A link egy óráig érvényes.</p>
              <button type="button" onClick={() => switchTo('login')} className={buttonClass}>
                Vissza a belépéshez
              </button>
            </div>
          ) : (
            <>
              <p className="text-muted text-sm leading-relaxed mb-6">
                Add meg az e-mail-címedet, és küldünk egy linket, amivel új jelszót állíthatsz be.
              </p>
              <form onSubmit={handleForgot} className="flex flex-col gap-4">
                <div>
                  <label className={labelClass} htmlFor="femail">
                    E-mail
                  </label>
                  <input
                    id="femail"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nev@ceg.hu"
                    autoComplete="username"
                    required
                    className={inputClass}
                  />
                </div>
                {error && <p className="text-clay text-[13px]">{error}</p>}
                <button type="submit" disabled={loading} className={buttonClass}>
                  {loading ? <Loader2 size={16} className="animate-spin" /> : null}
                  Link küldése
                </button>
              </form>
              <button
                type="button"
                onClick={() => switchTo('login')}
                className="mt-5 text-[13px] text-muted hover:text-wheat transition-colors py-2"
              >
                Mégsem, vissza a belépéshez
              </button>
            </>
          )}
        </>
      )}

      <Footer />
    </NarrowShell>
  )
}
