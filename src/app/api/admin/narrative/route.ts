import type { NextRequest } from 'next/server'
import { serviceClient, requireAdmin, unauthorized, withRetry } from '@/lib/apiAuth'
import { ENG_DIMS, MIN_GROUP_N, enpsScore, type EngDim } from '@/lib/engagement'
import { generateAlapNarrative, generatePulzusNarrative } from '@/lib/narrative'

/**
 * POST { waveId, groupId, force? } → AI-generált vezetői értékelés, cache-elve.
 *
 * Ugyanaz a minta, mint az attitud-terkep /api/admin/narrative-jánál: ha már
 * van mentett szöveg ehhez a hullám+csoport párhoz, azt adjuk vissza —
 * `force` nélkül nem hívjuk újra a Claude API-t (költség, és a szöveg ne
 * változzon minden megnyitáskor a vezető szeme láttára).
 *
 * Az anonimitási küszöböt ITT IS kikényszerítjük, nem csak a GET-ben: ha a
 * csoportra még nincs elég válasz, a route egyáltalán nem számol aggregátumot
 * és nem hívja a modellt — így nem fordulhat elő, hogy valaki a narrative
 * végponton keresztül kerülgeti meg a küszöböt.
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req)
  if (!admin) return unauthorized()

  const body = await req.json().catch(() => ({}))
  const waveId = String(body?.waveId || '')
  const groupId = String(body?.groupId || '')
  const force = body?.force === true
  if (!waveId || !groupId) {
    return Response.json({ error: 'Hiányzik a hullám vagy a csoport azonosítója.' }, { status: 400 })
  }

  const db = serviceClient()

  if (!force) {
    const { data: existing } = await withRetry(() =>
      db
        .from('att_eng_narratives')
        .select('narrative')
        .eq('wave_id', waveId)
        .eq('group_id', groupId)
        .maybeSingle()
    )
    if (existing) return Response.json({ narrative: existing.narrative, cached: true })
  }

  const { data: wave, error: waveErr } = await db
    .from('att_eng_waves')
    .select('kind')
    .eq('id', waveId)
    .maybeSingle()
  if (waveErr || !wave) return Response.json({ error: 'Nincs ilyen mérés.' }, { status: 404 })

  const { data: rows, error: rowsErr } = await withRetry(() =>
    db
      .from('att_eng_responses')
      .select('scores, enps, comment')
      .eq('wave_id', waveId)
      .eq('group_id', groupId)
  )
  if (rowsErr) return Response.json({ error: 'Nem sikerült betölteni a válaszokat.' }, { status: 503 })

  const list = (rows ?? []) as { scores: Record<string, number> | null; enps: number | null; comment: string | null }[]
  if (list.length < MIN_GROUP_N) {
    return Response.json(
      { error: `Ehhez a csoporthoz még nincs elég válasz (minimum ${MIN_GROUP_N}).` },
      { status: 409 }
    )
  }

  const comments = list.map((r) => r.comment).filter((c): c is string => !!c && c.trim().length > 0)

  let narrative: string
  try {
    if (wave.kind === 'alap') {
      const scores: Partial<Record<EngDim, number>> = {}
      for (const dim of ENG_DIMS) {
        const values = list
          .map((r) => r.scores?.[dim])
          .filter((v): v is number => typeof v === 'number')
        if (values.length === 0) continue
        scores[dim] = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100
      }
      narrative = await generateAlapNarrative(scores, comments)
    } else {
      const enpsValues = list.map((r) => r.enps).filter((v): v is number => typeof v === 'number')
      narrative = await generatePulzusNarrative(enpsValues.length ? enpsScore(enpsValues) : null, comments)
    }
  } catch (e) {
    console.error('Engagement narrative generálási hiba', e)
    return Response.json({ error: 'Nem sikerült legenerálni az értékelést. Próbáld újra.' }, { status: 503 })
  }

  // Mentés (upsert, mert újragenerálásnál felülír) — ha ez elhasal, a szöveg
  // akkor is visszaadható, csak legközelebb újra generálódik.
  const { error: saveErr } = await db
    .from('att_eng_narratives')
    .upsert({ wave_id: waveId, group_id: groupId, narrative }, { onConflict: 'wave_id,group_id' })
  if (saveErr) console.error('Engagement narrative mentési hiba', saveErr)

  return Response.json({ narrative, cached: false })
}
