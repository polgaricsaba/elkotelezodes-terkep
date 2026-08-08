'use client'
import { useState, useCallback } from 'react'
import { ArrowRight, KeyRound, Loader2, CheckCircle2, ShieldCheck } from 'lucide-react'
import { NarrowShell, Brand, Footer } from '@/components/Shell'
import type { Instrument } from '@/lib/dimensions'
import {
  getQuestionsForVariant,
  LIKERT_LABELS,
  LIKERT_MIN,
  LIKERT_MAX,
  ENPS_MIN,
  ENPS_MAX,
  ENPS_QUESTION,
  ENPS_FOLLOWUP,
  ANONYMITY_NOTE,
} from '@/lib/engagement'
import { logVisit } from '@/lib/visit'

type WaveKind = 'alap' | 'pulzus'
type Session = {
  codeId: string
  code: string
  waveLabel: string
  waveKind: WaveKind
  groupName: string
  instrument: Instrument
}

/**
 * Az elköteleződés-kérdőív kitöltő oldala.
 *
 * Szándékosan NINCS localStorage-mentés: a kérdőív rövid (12 kérdés / 2-3 perc),
 * a válaszok viszont érzékenyek (elismerés, vezetés, továbbállás) — ezeket nem
 * hagyjuk ott a közös vagy céges gép böngészőjének tárolójában.
 *
 * Minden kérdés EGY képernyőn, görgetve: 12 tételnél a kérdésenkénti léptetés
 * fölösleges súrlódás, és a kitöltő így látja, mennyi van hátra.
 */
export default function KitoltPage() {
  const [phase, setPhase] = useState<'code' | 'intro' | 'fill' | 'done'>('code')
  const [session, setSession] = useState<Session | null>(null)

  const onCodeReady = useCallback((s: Session) => {
    setSession(s)
    setPhase('intro')
  }, [])

  const start = useCallback(() => {
    setPhase('fill')
    if (session) logVisit('/kitolt', { code: session.code })
  }, [session])

  return (
    <NarrowShell>
      <Brand />

      {phase === 'code' && <CodeGate onReady={onCodeReady} />}

      {phase === 'intro' && session && <IntroScreen session={session} onStart={start} />}

      {phase === 'fill' && session && (
        <FillForm
          session={session}
          onDone={() => setPhase('done')}
          onCodeRejected={() => {
            setSession(null)
            setPhase('code')
          }}
        />
      )}

      {phase === 'done' && <ThankYou />}

      <Footer />
    </NarrowShell>
  )
}

/* ── Kód bekérése ─────────────────────────────────────────────────────────── */

function CodeGate({ onReady }: { onReady: (s: Session) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!code.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/validate-code', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Nem sikerült ellenőrizni a kódot.')
        return
      }
      onReady(data as Session)
    } catch {
      setError('Nincs kapcsolat a szerverrel. Ellenőrizd az internetet.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col">
      <h1 className="font-serif text-3xl font-semibold mb-3">Elköteleződés-mérés</h1>
      <p className="text-muted text-sm leading-relaxed mb-6">
        Add meg a kapott kitöltési kódot. A kérdőív rövid, és a válaszaid névtelenek.
      </p>

      <label className="text-xs uppercase tracking-wider text-muted mb-1.5" htmlFor="code">
        Kitöltési kód
      </label>
      <div className="relative">
        <KeyRound
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
        />
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="PL. K7M2X9QF"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          className="w-full rounded-lg border border-line bg-surface pl-9 pr-3 py-3 font-mono tracking-[0.2em] text-ink outline-none focus:border-wheat"
        />
      </div>

      {error && <p className="text-clay text-[13px] mt-2.5">{error}</p>}

      <button
        type="submit"
        disabled={!code.trim() || busy}
        className="mt-6 flex items-center justify-center gap-2 rounded-lg bg-wheat px-5 py-3 font-semibold text-onwheat disabled:opacity-40"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : null}
        Tovább <ArrowRight size={16} />
      </button>
    </form>
  )
}

/* ── Bevezető ─────────────────────────────────────────────────────────────── */

function IntroScreen({ session, onStart }: { session: Session; onStart: () => void }) {
  const isPulse = session.waveKind === 'pulzus'

  return (
    <div className="flex flex-col">
      <h1 className="font-serif text-3xl font-semibold mb-1">{session.waveLabel}</h1>
      <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted mb-6">
        {session.groupName}
      </p>

      {/* Az anonimitás ígéretét a kitöltés ELŐTT kell kimondani, konkrétan és
          ellenőrizhetően — enélkül a kérdések egy részére nem érkezik őszinte
          válasz, és a mérés önmagát rontja el. */}
      <div className="flex items-start gap-3 rounded-lg border border-line bg-surface p-4 mb-4">
        <ShieldCheck size={18} className="text-sage shrink-0 mt-0.5" />
        <p className="text-[14px] leading-relaxed">{ANONYMITY_NOTE}</p>
      </div>

      <p className="text-muted text-sm mb-6 leading-relaxed">
        {isPulse ? (
          <>Egyetlen kérdés és egy szabad szöveges válasz. Nagyjából egy perc.</>
        ) : (
          <>
            12 állítás, mindegyiknél azt jelöld, milyen <strong>gyakran</strong> igaz rád az
            elmúlt néhány hónapban. Nincs jó vagy rossz válasz. Körülbelül 3&nbsp;perc.
          </>
        )}
      </p>

      <button
        onClick={onStart}
        className="flex items-center justify-center gap-2 rounded-lg bg-wheat px-5 py-3 font-semibold text-onwheat"
      >
        Kezdés <ArrowRight size={16} />
      </button>
    </div>
  )
}

/* ── Köszönő képernyő ─────────────────────────────────────────────────────── */

function ThankYou() {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2.5 mb-4 text-sage">
        <CheckCircle2 size={22} className="shrink-0" />
        <span className="font-mono text-[12px] tracking-[0.14em] uppercase">Elküldve</span>
      </div>

      <h1 className="font-serif text-3xl font-semibold mb-3">Köszönjük!</h1>
      <p className="text-ink text-[15px] leading-relaxed mb-4">
        A válaszaidat névtelenül rögzítettük. Az eredmény csak csoportszinten, összesítve
        jelenik meg — egyetlen válasz sem köthető vissza hozzád.
      </p>
      <p className="text-muted text-sm leading-relaxed">
        A kódod ezzel lezárult. Nyugodtan bezárhatod az oldalt.
      </p>
    </div>
  )
}

/* ── A kérdőív ────────────────────────────────────────────────────────────── */

function FillForm({
  session,
  onDone,
  onCodeRejected,
}: {
  session: Session
  onDone: () => void
  onCodeRejected: () => void
}) {
  const isPulse = session.waveKind === 'pulzus'
  const questions = isPulse ? [] : getQuestionsForVariant(session.instrument)

  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [enps, setEnps] = useState<number | null>(null)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const complete = isPulse ? enps !== null : questions.every((q) => answers[q.id] !== undefined)

  async function submit() {
    if (busy || !complete) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code: session.code,
          ...(isPulse ? { enps } : { answers }),
          comment,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Nem sikerült elküldeni a válaszaidat.')
        // Érvénytelen/elhasznált kód vagy lezárt mérés: nincs értelme itt ragadni.
        if (res.status === 401 || res.status === 409 || res.status === 410) {
          setTimeout(onCodeRejected, 4000)
        }
        return
      }
      onDone()
    } catch {
      setError('Nincs kapcsolat a szerverrel. Próbáld újra.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col">
      {isPulse ? (
        <EnpsQuestion value={enps} onChange={setEnps} />
      ) : (
        <>
          <p className="text-muted text-sm mb-5">
            Milyen gyakran igaz rád? ({LIKERT_LABELS[LIKERT_MIN]} → {LIKERT_LABELS[LIKERT_MAX]})
          </p>
          {questions.map((q, i) => (
            <LikertItem
              key={q.id}
              index={i + 1}
              text={q.text}
              value={answers[q.id]}
              onChange={(v) => setAnswers((prev) => ({ ...prev, [q.id]: v }))}
            />
          ))}
        </>
      )}

      <label className="text-xs uppercase tracking-wider text-muted mt-6 mb-1.5" htmlFor="comment">
        {isPulse ? ENPS_FOLLOWUP : 'Bármi, amit hozzátennél (nem kötelező)'}
      </label>
      <textarea
        id="comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={4}
        maxLength={2000}
        className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink outline-none focus:border-wheat resize-y"
      />

      {error && <p className="text-clay text-[13px] mt-3">{error}</p>}

      <button
        onClick={submit}
        disabled={!complete || busy}
        className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-wheat px-5 py-3 font-semibold text-onwheat disabled:opacity-40"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : null}
        Beküldés
      </button>

      {!complete && !isPulse && (
        <p className="text-muted text-xs mt-3 text-center">
          Még {questions.length - Object.keys(answers).length} állítás van hátra.
        </p>
      )}
    </div>
  )
}

function LikertItem({
  index,
  text,
  value,
  onChange,
}: {
  index: number
  text: string
  value: number | undefined
  onChange: (v: number) => void
}) {
  const options = [1, 2, 3, 4, 5]

  return (
    <div className="rounded-[10px] border border-line bg-surface p-4 mb-3">
      <p className="text-[15px] leading-relaxed mb-3.5">
        <span className="font-mono text-xs text-muted mr-2">{String(index).padStart(2, '0')}</span>
        {text}
      </p>
      <div className="flex gap-1.5">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            // A számérték mellé a szöveges címke is odakerül képernyőolvasónak:
            // a puszta "3" gomb önmagában nem mond semmit.
            aria-label={LIKERT_LABELS[n]}
            aria-pressed={value === n}
            className={`flex-1 rounded-lg border py-2.5 font-mono text-sm transition-colors ${
              value === n
                ? 'border-wheat bg-wheat text-onwheat font-bold'
                : 'border-line text-muted hover:border-wheat'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between mt-1.5">
        <span className="text-[10px] text-muted">{LIKERT_LABELS[LIKERT_MIN]}</span>
        <span className="text-[10px] text-muted">{LIKERT_LABELS[LIKERT_MAX]}</span>
      </div>
    </div>
  )
}

function EnpsQuestion({
  value,
  onChange,
}: {
  value: number | null
  onChange: (v: number) => void
}) {
  const options = Array.from({ length: ENPS_MAX - ENPS_MIN + 1 }, (_, i) => ENPS_MIN + i)

  return (
    <div className="rounded-[10px] border border-line bg-surface p-4">
      <p className="text-[15px] leading-relaxed mb-4">{ENPS_QUESTION}</p>
      {/* 11 gomb egy sorban mobilon szétesne — tördelhető rácsba tesszük. */}
      <div className="grid grid-cols-6 gap-1.5">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className={`rounded-lg border py-2.5 font-mono text-sm transition-colors ${
              value === n
                ? 'border-wheat bg-wheat text-onwheat font-bold'
                : 'border-line text-muted hover:border-wheat'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between mt-2">
        <span className="text-[10px] text-muted">Egyáltalán nem</span>
        <span className="text-[10px] text-muted">Teljes mértékben</span>
      </div>
    </div>
  )
}
