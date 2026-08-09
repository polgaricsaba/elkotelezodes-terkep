'use client'
import { useEffect, useMemo, useState, useCallback } from 'react'
import {
  Loader2,
  Plus,
  Lock,
  Unlock,
  Copy,
  Check,
  Trash2,
  ShieldAlert,
  Sparkles,
  RotateCw,
} from 'lucide-react'
import { WideShell, Footer } from '@/components/Shell'
import { AppHeader } from '@/components/AppHeader'
import { useAppUser } from '@/lib/useAppUser'
import { supabase, type Group } from '@/lib/supabase'
import { sortedGroupTree, groupPath, groupIndex } from '@/lib/groups'
import {
  ENG_DIMS,
  ENG_DIM_META,
  LIKERT_MAX,
  LIKERT_MIN,
  type EngDim,
} from '@/lib/engagement'

type Wave = {
  id: string
  label: string
  kind: 'alap' | 'pulzus'
  group_id: string | null
  opened_at: string
  closed_at: string | null
}

type Cell = {
  waveId: string
  groupId: string
  n: number
  scores: Partial<Record<EngDim, number>> | null
  enps: number | null
  comments: string[]
  suppressed: boolean
}

type CodeTally = { waveId: string; groupId: string; issued: number; used: number }
type CodeRow = {
  id: string
  waveId: string
  groupId: string
  code: string
  usedAt: string | null
  createdAt: string
}

type Payload = {
  waves: Wave[]
  cells: Cell[]
  codes: CodeTally[]
  allCodes: CodeRow[]
  minGroupN: number
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('hu-HU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * Elköteleződés-mérés adminfelülete.
 *
 * A nézet szándékosan HULLÁM × CSOPORT bontású, nem személyenkénti: az
 * engagement-válaszok névtelenek, egyéni sor nem is létezik. Amit az admin lát,
 * az mindig egy csoport adott mérési körben mutatott aggregátuma — és csak
 * akkor, ha elég válasz érkezett (anonimitási küszöb, lásd lib/engagement.ts).
 *
 * A kódkezelő UI (CodesTable, CodeGenerator) szándékosan az Attitűd-térkép
 * /admin/kodok oldalával egyező felépítésű — táblázat, kattintható másolás
 * pipa-visszajelzéssel, visszavonás gomb —, hogy ugyanaz a mintázat ismerős
 * legyen mindkét appban.
 */
export default function EngagementAdminPage() {
  const { user, token, loading: authLoading } = useAppUser('admin')
  const [data, setData] = useState<Payload | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true)
    const [res, groupRes] = await Promise.all([
      fetch('/api/admin/engagement', { headers: { authorization: `Bearer ${token}` } }),
      supabase.from('att_groups').select('id, name, parent_id, instrument').order('name'),
    ])
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(payload.error || 'Nem sikerült betölteni a méréseket.')
    } else {
      setData(payload as Payload)
      setError(groupRes.error?.message ?? null)
      setGroups((groupRes.data ?? []) as Group[])
    }
    setLoading(false)
  }, [token])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  const byId = useMemo(() => groupIndex(groups), [groups])

  if (authLoading || !user) {
    return (
      <WideShell>
        <p className="text-muted text-sm">Betöltés…</p>
      </WideShell>
    )
  }

  return (
    <WideShell>
      <AppHeader user={user} />

      <h1 className="font-serif text-3xl font-semibold mb-1">Elköteleződés</h1>
      <p className="text-muted text-sm mb-7 leading-relaxed max-w-2xl">
        Két mérési típus: a <strong>félévente</strong> futó alapmérés (12 kérdés) adja a
        diagnosztikát, a <strong>negyedéves pulzus</strong> (eNPS + egy nyitott kérdés) a
        köztes trendet. A válaszok névtelenek, az eredmény csoportszinten,{' '}
        {data?.minGroupN ?? 4} válasz felett jelenik meg.
      </p>

      {token && <NewWaveForm token={token} groups={groups} onCreated={load} />}

      {error && <p className="text-clay text-[13px] mb-4">{error}</p>}

      {loading ? (
        <p className="text-muted text-sm">Betöltés…</p>
      ) : !data?.waves.length ? (
        <p className="text-muted text-sm">Még nincs elindított mérés.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {data.waves.map((w) => (
            <WaveCard
              key={w.id}
              wave={w}
              cells={data.cells.filter((c) => c.waveId === w.id)}
              codes={data.codes.filter((c) => c.waveId === w.id)}
              allCodes={data.allCodes.filter((c) => c.waveId === w.id)}
              groups={groups}
              byId={byId}
              minGroupN={data.minGroupN}
              token={token!}
              onChanged={load}
            />
          ))}
        </div>
      )}

      <Footer />
    </WideShell>
  )
}

/* ── Új mérés indítása ────────────────────────────────────────────────────── */

function NewWaveForm({
  token,
  groups,
  onCreated,
}: {
  token: string
  groups: Group[]
  onCreated: () => void
}) {
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<'alap' | 'pulzus'>('alap')
  const [groupId, setGroupId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const tree = useMemo(() => sortedGroupTree(groups), [groups])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/engagement', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ label, kind, groupId: groupId || null }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(payload.error || 'Nem sikerült létrehozni a mérést.')
        return
      }
      setLabel('')
      setGroupId('')
      setOpen(false)
      onCreated()
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mb-7 flex w-fit items-center gap-2 rounded-lg bg-wheat px-4 py-2.5 text-[14px] font-semibold text-onwheat"
      >
        <Plus size={15} /> Új mérés indítása
      </button>
    )
  }

  return (
    <form
      onSubmit={submit}
      className="mb-7 flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <div className="flex flex-col">
        <label className="text-xs uppercase tracking-wider text-muted mb-1.5" htmlFor="label">
          Megnevezés
        </label>
        <input
          id="label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="pl. 2026 ősz — alapmérés"
          className="rounded-lg border border-line bg-bg px-3 py-2 text-[14px] text-ink outline-none focus:border-wheat"
        />
      </div>

      <div className="flex flex-col">
        <label className="text-xs uppercase tracking-wider text-muted mb-1.5" htmlFor="kind">
          Típus
        </label>
        <select
          id="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as 'alap' | 'pulzus')}
          className="rounded-lg border border-line bg-bg px-3 py-2 text-[14px] text-ink outline-none focus:border-wheat"
        >
          <option value="alap">Alapmérés (12 kérdés, félévente)</option>
          <option value="pulzus">Pulzus (eNPS, negyedévente)</option>
        </select>
      </div>

      <div className="flex flex-col">
        <label className="text-xs uppercase tracking-wider text-muted mb-1.5" htmlFor="group">
          Csoport
        </label>
        <select
          id="group"
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          className="rounded-lg border border-line bg-bg px-3 py-2 text-[14px] text-ink outline-none focus:border-wheat"
        >
          <option value="">Minden csoport</option>
          {tree.map(({ group, depth }) => (
            <option key={group.id} value={group.id}>
              {' '.repeat(depth * 3)}
              {group.name}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={label.trim().length < 2 || busy}
        className="flex items-center gap-2 rounded-lg bg-wheat px-4 py-2 text-[14px] font-semibold text-onwheat disabled:opacity-40"
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : null}
        Indítás
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="px-3 py-2 text-[13px] text-muted"
      >
        Mégse
      </button>

      {error && <p className="w-full text-clay text-[13px]">{error}</p>}
    </form>
  )
}

/* ── Egy mérési kör ───────────────────────────────────────────────────────── */

function WaveCard({
  wave,
  cells,
  codes,
  allCodes,
  groups,
  byId,
  minGroupN,
  token,
  onChanged,
}: {
  wave: Wave
  cells: Cell[]
  codes: CodeTally[]
  allCodes: CodeRow[]
  groups: Group[]
  byId: Map<string, Group>
  minGroupN: number
  token: string
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)

  async function toggleClosed() {
    if (busy) return
    setBusy(true)
    try {
      await fetch('/api/admin/engagement', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ id: wave.id, closed: !wave.closed_at }),
      })
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  const totalResponses = cells.reduce((sum, c) => sum + c.n, 0)
  const totalIssued = codes.reduce((sum, c) => sum + c.issued, 0)

  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold">{wave.label}</h2>
          <p className="font-mono text-[11px] text-muted mt-0.5">
            {wave.kind === 'alap' ? 'ALAPMÉRÉS' : 'PULZUS'} · {formatDate(wave.opened_at)}
            {wave.group_id ? ` · ${groupPath(wave.group_id, byId)}` : ' · minden csoport'}
            {wave.closed_at ? ' · LEZÁRVA' : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] text-muted">
            {totalResponses} válasz{totalIssued ? ` / ${totalIssued} kód` : ''}
          </span>
          <button
            onClick={toggleClosed}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] text-muted hover:border-wheat hover:text-wheat transition-colors disabled:opacity-40"
          >
            {wave.closed_at ? <Unlock size={13} /> : <Lock size={13} />}
            {wave.closed_at ? 'Újranyitás' : 'Lezárás'}
          </button>
        </div>
      </div>

      {!wave.closed_at && (
        <CodeGenerator
          waveId={wave.id}
          groups={groups}
          restrictTo={wave.group_id}
          token={token}
          onGenerated={onChanged}
        />
      )}

      {allCodes.length > 0 && (
        <CodesTable codes={allCodes} byId={byId} token={token} onChanged={onChanged} />
      )}

      {cells.length === 0 ? (
        <p className="text-muted text-sm mt-4">Még nem érkezett válasz.</p>
      ) : (
        <div className="mt-5 flex flex-col gap-4">
          {cells.map((cell) => (
            <GroupResult
              key={cell.groupId}
              cell={cell}
              waveId={wave.id}
              kind={wave.kind}
              name={groupPath(cell.groupId, byId) || '—'}
              tally={codes.find((c) => c.groupId === cell.groupId)}
              minGroupN={minGroupN}
              token={token}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/* ── Kódgenerálás ─────────────────────────────────────────────────────────── */

function CodeGenerator({
  waveId,
  groups,
  restrictTo,
  token,
  onGenerated,
}: {
  waveId: string
  groups: Group[]
  restrictTo: string | null
  token: string
  onGenerated: () => void
}) {
  const [groupId, setGroupId] = useState(restrictTo ?? '')
  const [count, setCount] = useState(10)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const tree = useMemo(() => sortedGroupTree(groups), [groups])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !groupId) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/engagement', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ waveId, groupId, count }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) setError(payload.error || 'Nem sikerült kódot generálni.')
      // A friss kódok az onGenerated → load() után a lenti táblázatban
      // jelennek meg, ugyanúgy, mint a korábban generáltak.
      else onGenerated()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-xl border border-line bg-surface p-4 mb-4 flex flex-nowrap items-end gap-3"
    >
      <div className="w-[220px] shrink-0">
        <label className="text-xs uppercase tracking-wider text-muted mb-1.5 block" htmlFor="gcsoport">
          Csoport
        </label>
        <select
          id="gcsoport"
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          disabled={!!restrictTo}
          className="w-full rounded-lg border border-line bg-bg px-3.5 py-2.5 text-[15px] text-ink outline-none focus:border-wheat disabled:opacity-60"
        >
          <option value="">Válassz…</option>
          {tree.map(({ group, depth }) => (
            <option key={group.id} value={group.id}>
              {'  '.repeat(depth)}
              {group.name}
            </option>
          ))}
        </select>
      </div>

      <div className="w-24 shrink-0">
        <label className="text-xs uppercase tracking-wider text-muted mb-1.5 block" htmlFor="darab">
          Darab
        </label>
        <input
          id="darab"
          type="number"
          min={1}
          max={200}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          className="w-full rounded-lg border border-line bg-bg px-3.5 py-2.5 text-[15px] text-ink outline-none focus:border-wheat"
        />
      </div>

      <button
        type="submit"
        disabled={!groupId || busy}
        className="shrink-0 flex items-center gap-2 rounded-lg bg-wheat px-4 py-2.5 text-[14px] font-semibold text-onwheat disabled:opacity-40"
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
        Kódok generálása
      </button>

      {error && <p className="w-full text-clay text-[13px]">{error}</p>}
    </form>
  )
}

/* ── Kódok táblázata ──────────────────────────────────────────────────────── */

function CodesTable({
  codes,
  byId,
  token,
  onChanged,
}: {
  codes: CodeRow[]
  byId: Map<string, Group>
  token: string
  onChanged: () => void
}) {
  const [copied, setCopied] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(code)
      setTimeout(() => setCopied((c) => (c === code ? null : c)), 1800)
    } catch {
      setError('A böngésző nem engedte a vágólapra másolást. Jelöld ki kézzel.')
    }
  }

  async function revoke(id: string) {
    setBusyId(id)
    setError('')
    try {
      const res = await fetch(`/api/admin/engagement?codeId=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Nem sikerült visszavonni.')
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült visszavonni.')
    } finally {
      setBusyId(null)
    }
  }

  const used = codes.filter((c) => c.usedAt).length

  return (
    <div className="mb-5">
      <p className="text-muted text-xs mb-2">
        {codes.length} kiadott kód · {used} felhasználva
        {codes.length > 0 && ` (${Math.round((used / codes.length) * 100)}%)`}
      </p>

      {error && <p className="text-clay text-sm mb-2">{error}</p>}

      <div className="scroll-x rounded-xl border border-line bg-bg">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
              <th className="px-4 py-3 font-normal">Csoport</th>
              <th className="px-4 py-3 font-normal">Kód</th>
              <th className="px-4 py-3 font-normal">Státusz</th>
              <th className="px-4 py-3 font-normal">Generálva</th>
              <th className="px-4 py-3 font-normal text-right">Művelet</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => (
              <tr key={c.id} className="border-t border-line">
                <td className="px-4 py-3 text-muted">{groupPath(c.groupId, byId) || '—'}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => copy(c.code)}
                    title="Kód másolása"
                    className="inline-flex items-center gap-2 font-mono tracking-[0.15em] hover:text-wheat transition-colors"
                  >
                    {c.code}
                    {copied === c.code ? (
                      <Check size={13} className="text-sage" />
                    ) : (
                      <Copy size={13} className="text-muted" />
                    )}
                  </button>
                </td>
                <td className="px-4 py-3">
                  {c.usedAt ? (
                    <span className="text-muted">
                      felhasználva · {new Date(c.usedAt).toLocaleDateString('hu-HU')}
                    </span>
                  ) : (
                    <span className="text-wheat">vár rá</span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted font-mono text-[12px]">
                  {new Date(c.createdAt).toLocaleDateString('hu-HU')}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    {!c.usedAt && (
                      <button
                        onClick={() => revoke(c.id)}
                        disabled={busyId === c.id}
                        title="Kód visszavonása"
                        className="rounded-md border border-line p-1.5 text-muted hover:border-clay hover:text-clay transition-colors disabled:opacity-40"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ── Egy csoport eredménye ────────────────────────────────────────────────── */

function GroupResult({
  cell,
  waveId,
  kind,
  name,
  tally,
  minGroupN,
  token,
}: {
  cell: Cell
  waveId: string
  kind: 'alap' | 'pulzus'
  name: string
  tally?: CodeTally
  minGroupN: number
  token: string
}) {
  return (
    <div className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h3 className="font-semibold text-[15px]">{name}</h3>
        <span className="font-mono text-[11px] text-muted">
          {cell.n} válasz
          {tally?.issued ? ` / ${tally.issued} kód (${Math.round((cell.n / tally.issued) * 100)}%)` : ''}
        </span>
      </div>

      {cell.suppressed ? (
        <div className="flex items-start gap-2.5 text-muted">
          <ShieldAlert size={16} className="shrink-0 mt-0.5 text-clay" />
          <p className="text-[13px] leading-relaxed">
            Az eredmény {minGroupN} beérkezett válasz alatt rejtve marad — ennél kevesebbnél
            kitalálható lenne, ki mit válaszolt. Jelenleg {cell.n} válasz érkezett.
          </p>
        </div>
      ) : (
        <>
          {kind === 'pulzus' ? (
            <EnpsResult value={cell.enps} />
          ) : (
            <ScoreBars scores={cell.scores} />
          )}

          {cell.comments.length > 0 && (
            <div className="mt-4">
              <p className="text-xs uppercase tracking-wider text-muted mb-2">
                Szöveges válaszok ({cell.comments.length}) — véletlen sorrendben
              </p>
              <ul className="flex flex-col gap-2">
                {cell.comments.map((c, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-line bg-bg px-3 py-2 text-[14px] leading-relaxed"
                  >
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <NarrativeBox waveId={waveId} groupId={cell.groupId} token={token} />
        </>
      )}
    </div>
  )
}

/* ── AI-értékelés ─────────────────────────────────────────────────────────── */

function NarrativeBox({
  waveId,
  groupId,
  token,
}: {
  waveId: string
  groupId: string
  token: string
}) {
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function generate(force: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/narrative', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ waveId, groupId, force }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(payload.error || 'Nem sikerült legenerálni az értékelést.')
        return
      }
      setText(payload.narrative as string)
    } finally {
      setBusy(false)
    }
  }

  if (!text) {
    return (
      <div className="mt-4">
        <button
          onClick={() => generate(false)}
          disabled={busy}
          className="flex items-center gap-2 rounded-lg border border-line px-3.5 py-2 text-[13px] text-muted hover:border-wheat hover:text-wheat transition-colors disabled:opacity-40"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          AI-értékelés generálása
        </button>
        {error && <p className="text-clay text-[13px] mt-2">{error}</p>}
      </div>
    )
  }

  return (
    <div className="mt-4 rounded-lg border border-wheat/40 bg-bg p-4">
      <div className="flex items-center justify-between mb-2.5">
        <p className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-wheat">
          <Sparkles size={13} /> AI-értékelés
        </p>
        <button
          onClick={() => generate(true)}
          disabled={busy}
          className="flex items-center gap-1.5 text-[12px] text-muted hover:text-wheat transition-colors disabled:opacity-40"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />}
          Újragenerálás
        </button>
      </div>
      <div className="flex flex-col gap-3">
        {text.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="text-[14px] leading-relaxed">
            {p}
          </p>
        ))}
      </div>
      {error && <p className="text-clay text-[13px] mt-2">{error}</p>}
    </div>
  )
}

function EnpsResult({ value }: { value: number | null }) {
  if (value === null) return <p className="text-muted text-sm">Nincs értékelhető adat.</p>

  // Az eNPS −100…+100 skálán mozog; a nullát emeljük ki viszonyítási pontként,
  // mert az a "kiegyenlített" állapot (ugyanannyi promóter, mint detraktor).
  const tone = value > 20 ? 'text-sage' : value < 0 ? 'text-clay' : 'text-ink'

  return (
    <div className="flex items-baseline gap-3">
      <span className={`font-serif text-4xl font-semibold ${tone}`}>
        {value > 0 ? '+' : ''}
        {value}
      </span>
      <span className="text-muted text-[13px]">eNPS (−100 … +100)</span>
    </div>
  )
}

function ScoreBars({ scores }: { scores: Partial<Record<EngDim, number>> | null }) {
  if (!scores) return <p className="text-muted text-sm">Nincs értékelhető adat.</p>

  const range = LIKERT_MAX - LIKERT_MIN

  return (
    <div className="flex flex-col gap-2.5">
      {ENG_DIMS.map((dim) => {
        const value = scores[dim]
        if (value === undefined) return null
        const meta = ENG_DIM_META[dim]
        // A sáv a skála ALJÁTÓL (1) indul, nem nulláról: egy 1-es érték üres
        // sávot ad, egy 5-ös telit — így a különbségek arányosan látszanak.
        const pct = ((value - LIKERT_MIN) / range) * 100
        // 3,5 alatt érdemes ránézni: a Likert-közép (3) körüli érték már
        // "néha" gyakoriságot jelent, ami a feltétel-dimenzióknál hiányt jelez.
        const low = value < 3.5

        return (
          <div key={dim} className="flex items-center gap-3">
            <span className="w-[140px] shrink-0 text-[13px]" title={meta.desc}>
              {meta.label}
              <span className="ml-1.5 font-mono text-[10px] text-muted">
                {meta.blokk === 'allapot' ? 'ÁLL' : 'FEL'}
              </span>
            </span>
            <div className="h-2 flex-1 rounded bg-line">
              <div
                className={`h-full rounded ${low ? 'bg-clay' : 'bg-sage'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-10 shrink-0 text-right font-mono text-[12px] text-muted">
              {value.toFixed(1)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
