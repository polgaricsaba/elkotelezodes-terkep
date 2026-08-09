import type { NextRequest } from 'next/server'
import { serviceClient, requireUser, requireAdmin, unauthorized, withRetry } from '@/lib/apiAuth'
import { makeCode } from '@/lib/codes'
import { ENG_DIMS, MIN_GROUP_N, enpsScore, type EngDim } from '@/lib/engagement'

/**
 * Elköteleződés-mérés admin API — hullámok, kódok, és az AGGREGÁLT eredmény.
 *
 * ── MIÉRT ITT AGGREGÁLUNK ───────────────────────────────────────────────────
 * Az att_eng_responses táblán nincs select policy, tehát a kliens az anon
 * kulccsal egyetlen nyers választ sem tud lekérdezni. Ez szándékos: az
 * anonimitási küszöb (MIN_GROUP_N) csak akkor ér valamit, ha a nyers sorok el
 * sem hagyják a szervert. Ha a szűrés a kliensen történne, egy 2 fős csoport
 * válaszai már átmentek volna a hálózaton, és a böngésző hálózati fülén
 * bárki elolvashatná őket.
 *
 * A GET ezért soha nem ad vissza egyedi válaszsort — csak csoportonkénti
 * átlagot, darabszámot és (a küszöb felett) a szabad szöveges válaszokat.
 */

/* ── Olvasás ───────────────────────────────────────────────────────────────── */

type ResponseRow = {
  wave_id: string
  group_id: string
  scores: Record<string, number> | null
  enps: number | null
  comment: string | null
}

/** Egy csoport egy hullámbeli aggregátuma. */
type Cell = {
  waveId: string
  groupId: string
  n: number
  /** Csak a küszöb felett — alatta null, hogy a kliens ne is lássa. */
  scores: Partial<Record<EngDim, number>> | null
  enps: number | null
  comments: string[]
  /** A kliens ebből tudja, miért nem lát adatot: kevés válasz vagy nulla. */
  suppressed: boolean
}

function aggregate(rows: ResponseRow[]): Cell[] {
  const byKey = new Map<string, ResponseRow[]>()
  for (const r of rows) {
    const key = `${r.wave_id}|${r.group_id}`
    const list = byKey.get(key)
    if (list) list.push(r)
    else byKey.set(key, [r])
  }

  const out: Cell[] = []
  for (const [key, list] of byKey) {
    const [waveId, groupId] = key.split('|')
    const n = list.length
    const suppressed = n < MIN_GROUP_N

    if (suppressed) {
      // A darabszám önmagában nem azonosít senkit, és kell az adminnak, hogy
      // lássa, érdemes-e még várni a válaszokra — de tartalom nem megy ki.
      out.push({ waveId, groupId, n, scores: null, enps: null, comments: [], suppressed: true })
      continue
    }

    const scores: Partial<Record<EngDim, number>> = {}
    for (const dim of ENG_DIMS) {
      const values = list
        .map((r) => r.scores?.[dim])
        .filter((v): v is number => typeof v === 'number')
      if (values.length === 0) continue
      const avg = values.reduce((a, b) => a + b, 0) / values.length
      scores[dim] = Math.round(avg * 100) / 100
    }

    const enpsValues = list
      .map((r) => r.enps)
      .filter((v): v is number => typeof v === 'number')

    // A szabad szöveges válaszok sorrendjét megkeverjük: beérkezési sorrendben
    // kiadva a kitöltés ideje alapján egy figyelmes vezető visszakövetkeztethetne
    // a szerzőre ("ő töltötte ki elsőként").
    const comments = list
      .map((r) => r.comment)
      .filter((c): c is string => !!c && c.trim().length > 0)
      .sort(() => Math.random() - 0.5)

    out.push({
      waveId,
      groupId,
      n,
      scores: Object.keys(scores).length ? scores : null,
      enps: enpsValues.length ? enpsScore(enpsValues) : null,
      comments,
      suppressed: false,
    })
  }
  return out
}

/**
 * GET — hullámok, kód-állás és aggregált eredmény.
 *
 * Admin mindent lát; a manager csak a saját csoportjának aggregátumát. (A
 * manager scope itt is közvetlen group_id-egyezés, nem hierarchikus — ugyanaz
 * a korlát, mint az RLS-ben, lásd 0005_groups.sql.)
 */
export async function GET(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return unauthorized()

  const db = serviceClient()

  const { data: waves, error: waveErr } = await withRetry(() =>
    db
      .from('att_eng_waves')
      .select('id, label, kind, group_id, opened_at, closed_at')
      .order('opened_at', { ascending: false })
  )
  if (waveErr) return Response.json({ error: 'Nem sikerült betölteni a méréseket.' }, { status: 503 })

  let responseQuery = db
    .from('att_eng_responses')
    .select('wave_id, group_id, scores, enps, comment')
  if (user.role !== 'admin') {
    if (!user.group_id) return Response.json({ waves: waves ?? [], cells: [], codes: [] })
    responseQuery = responseQuery.eq('group_id', user.group_id)
  }

  const { data: responses, error: respErr } = await withRetry(() => responseQuery)
  if (respErr) return Response.json({ error: 'Nem sikerült betölteni a válaszokat.' }, { status: 503 })

  // Kód-állás — csak adminnak, mert a manager számára a nyers kódlista nem
  // hasznos, csak az összesített aggregátum.
  //
  // A TELJES kódlistát (allCodes) is visszaadjuk, nem csak a darabszámot. Ez
  // NEM sérti az anonimitást: az anonimitás arra vonatkozik, hogy egy
  // BEÉRKEZETT VÁLASZ ne legyen visszaköthető senkihez (ezért nincs
  // rep_id/code_id a válaszsoron) — annak, hogy az admin lássa a saját maga
  // által generált kódokat (kiosztásra vagy már felhasználva), semmi köze
  // ehhez. Az Attitűd-térkép kódkezelőjével egyező táblázatos nézethez kell.
  let codes: { waveId: string; groupId: string; issued: number; used: number }[] = []
  let allCodes: {
    id: string
    waveId: string
    groupId: string
    code: string
    usedAt: string | null
    createdAt: string
  }[] = []
  if (user.role === 'admin') {
    const { data: codeRows } = await withRetry(() =>
      db
        .from('att_eng_codes')
        .select('id, wave_id, group_id, code, used_at, created_at')
        .order('created_at', { ascending: false })
    )
    const tally = new Map<string, { issued: number; used: number }>()
    for (const c of (codeRows ?? []) as {
      id: string
      wave_id: string
      group_id: string
      code: string
      used_at: string | null
      created_at: string
    }[]) {
      const key = `${c.wave_id}|${c.group_id}`
      const acc = tally.get(key) ?? { issued: 0, used: 0 }
      acc.issued += 1
      if (c.used_at) acc.used += 1
      tally.set(key, acc)
      allCodes.push({
        id: c.id,
        waveId: c.wave_id,
        groupId: c.group_id,
        code: c.code,
        usedAt: c.used_at,
        createdAt: c.created_at,
      })
    }
    codes = [...tally].map(([key, v]) => {
      const [waveId, groupId] = key.split('|')
      return { waveId, groupId, ...v }
    })
  }

  return Response.json({
    waves: waves ?? [],
    cells: aggregate((responses ?? []) as ResponseRow[]),
    codes,
    allCodes,
    minGroupN: MIN_GROUP_N,
  })
}

/* ── Írás ──────────────────────────────────────────────────────────────────── */

/** Egy hullámhoz egyszerre generálható kódok felső határa — elgépelés ellen. */
const MAX_BATCH = 200

/**
 * POST — új hullám indítása, vagy kódok generálása egy meglévő hullámhoz.
 *
 *   { label, kind, groupId? }        → új hullám
 *   { waveId, groupId, count }       → `count` darab kód az adott csoportnak
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return unauthorized()

  const body = await req.json().catch(() => ({}))
  const db = serviceClient()

  // ── Kódgenerálás ─────────────────────────────────────────────────────────
  if (body?.waveId) {
    const waveId = String(body.waveId)
    const groupId = String(body?.groupId || '')
    const count = Number(body?.count)

    if (!groupId) return Response.json({ error: 'Válassz csoportot.' }, { status: 400 })
    if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) {
      return Response.json(
        { error: `A darabszám 1 és ${MAX_BATCH} között lehet.` },
        { status: 400 }
      )
    }

    const { data: wave } = await db
      .from('att_eng_waves')
      .select('id, closed_at')
      .eq('id', waveId)
      .maybeSingle()
    if (!wave) return Response.json({ error: 'Nincs ilyen mérés.' }, { status: 404 })
    if (wave.closed_at) {
      return Response.json({ error: 'Lezárt méréshez nem generálható kód.' }, { status: 409 })
    }

    // Egyesével, mert a kód egyedi: egy ütközés így csak azt az egy kódot
    // dobja el, nem az egész köteget. Ütközés gyakorlatilag kizárt
    // (31^8 ≈ 8·10^11), de a `code` oszlop egyedi, ezért hibát adna a semmiért.
    const created: { id: string; code: string }[] = []
    for (let i = 0; i < count; i++) {
      let ok = false
      for (let attempt = 0; attempt < 5 && !ok; attempt++) {
        const code = makeCode()
        const { data: row, error } = await db
          .from('att_eng_codes')
          .insert({ code, wave_id: waveId, group_id: groupId })
          .select('id, code')
          .single()
        if (!error && row) {
          created.push(row)
          ok = true
        } else if (error?.code !== '23505') {
          // Nem ütközés, hanem valódi hiba — a már létrehozott kódok
          // érvényesek maradnak, ezért visszaadjuk őket a hibával együtt.
          return Response.json(
            { error: 'Nem sikerült minden kódot létrehozni.', codes: created },
            { status: 503 }
          )
        }
      }
      if (!ok) {
        return Response.json(
          { error: 'Nem sikerült egyedi kódot generálni. Próbáld újra.', codes: created },
          { status: 503 }
        )
      }
    }

    return Response.json({ codes: created })
  }

  // ── Új hullám ────────────────────────────────────────────────────────────
  const label = String(body?.label || '').trim()
  const kind = body?.kind
  const groupId = body?.groupId ? String(body.groupId) : null

  if (label.length < 2) return Response.json({ error: 'Add meg a mérés nevét.' }, { status: 400 })
  if (kind !== 'alap' && kind !== 'pulzus') {
    return Response.json({ error: 'Válassz mérés-típust.' }, { status: 400 })
  }

  const { data, error } = await db
    .from('att_eng_waves')
    .insert({ label, kind, group_id: groupId, created_by: admin.id })
    .select('id, label, kind, group_id, opened_at, closed_at')
    .single()

  if (error) return Response.json({ error: 'Nem sikerült létrehozni a mérést.' }, { status: 503 })
  return Response.json(data)
}

/**
 * PATCH { id, closed } — hullám lezárása vagy újranyitása.
 *
 * A lezárás nem töröl semmit, csak megállítja a beérkezést: a `closed_at`
 * kitöltése után a submit route elutasítja a kitöltést. Újranyitható, mert
 * tipikus eset, hogy valaki a határidő után jelez, hogy nem jutott hozzá.
 */
export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return unauthorized()

  const body = await req.json().catch(() => ({}))
  const id = String(body?.id || '')
  if (!id) return Response.json({ error: 'Hiányzik az azonosító.' }, { status: 400 })

  const closed = body?.closed !== false

  const { data, error } = await withRetry(() =>
    serviceClient()
      .from('att_eng_waves')
      .update({ closed_at: closed ? new Date().toISOString() : null })
      .eq('id', id)
      .select('id, label, kind, group_id, opened_at, closed_at')
      .single()
  )

  if (error) return Response.json({ error: 'Nem sikerült módosítani a mérést.' }, { status: 503 })
  return Response.json(data)
}

/**
 * DELETE ?codeId=... — még fel nem használt kód visszavonása.
 *
 * Ugyanaz a minta, mint az attitud-terkep /api/admin/codes DELETE-jénél: a
 * már felhasznált kódot nem engedjük törölni, mert az válasz(oka)t hordozó
 * hullám+csoport párra hivatkozik, aminek a nyoma elveszne.
 */
export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return unauthorized()

  const codeId = new URL(req.url).searchParams.get('codeId')
  if (!codeId) return Response.json({ error: 'Hiányzik az azonosító.' }, { status: 400 })

  const { data, error } = await withRetry(() =>
    serviceClient()
      .from('att_eng_codes')
      .delete()
      .eq('id', codeId)
      .is('used_at', null)
      .select('id')
  )

  if (error) return Response.json({ error: 'Nem sikerült visszavonni.' }, { status: 503 })
  if (!data?.length) {
    return Response.json({ error: 'Ez a kód már felhasznált, nem vonható vissza.' }, { status: 409 })
  }
  return Response.json({ ok: true })
}
