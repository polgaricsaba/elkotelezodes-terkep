import type { NextRequest } from 'next/server'
import { serviceClient, withRetry, isTransientError } from '@/lib/apiAuth'
import {
  ENG_QUESTIONS,
  scoreAnswers,
  LIKERT_MIN,
  LIKERT_MAX,
  ENPS_MIN,
  ENPS_MAX,
} from '@/lib/engagement'

/** A nyitott válasz felső határa — a mezőt ne lehessen tárhely-szemetelésre használni. */
const MAX_COMMENT = 2000

/**
 * POST { code, answers?, enps?, comment? } → elköteleződés-válasz mentése.
 *
 * ── ANONIMITÁS ──────────────────────────────────────────────────────────────
 * A mentett sor NEM tartalmazza sem a kód azonosítóját, sem a személyt — csak
 * a hullámot és a csoportot. A kód szerepe kizárólag a jogosultság és az
 * egyszeri kitöltés biztosítása; a beszúrás után a kód és a válasz között
 * semmilyen adatbázis-szintű kapcsolat nem marad.
 *
 * ── AZ EGYSZERI KITÖLTÉS GARANCIÁJA ─────────────────────────────────────────
 * Az attitűd-teszt egy egyedi indexszel zárja ki a dupla kitöltést
 * (access_code_id), de itt pont ezt a hivatkozást nem tároljuk. Helyette a
 * kódot FOGLALJUK LE atomikusan, még a beszúrás előtt:
 *
 *   update att_eng_codes set used_at = now() where id = ? and used_at is null
 *
 * Ez egyetlen SQL utasítás, tehát két egyidejű kérésből csak az egyik kap
 * vissza sort — a másik üres eredményt lát, és elutasítjuk. Ha utána a
 * beszúrás mégis elhasal, a kódot visszaengedjük (used_at = null), különben
 * egy szerverhiba miatt veszne el valakinek a kitöltési lehetősége.
 *
 * Ezért ezt a foglaló írást szándékosan NEM próbáljuk újra (withRetry): ha az
 * első kérés valójában lefutott és csak a válasz veszett el, az ismétlés
 * tévesen "már kitöltve" hibát adna.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const code = String(body?.code || '').trim().toUpperCase()
  if (!code) return Response.json({ error: 'Hiányzik a kód.' }, { status: 400 })

  const db = serviceClient()

  const { data: found, error: findErr } = await withRetry(() =>
    db
      .from('att_eng_codes')
      .select('id, wave_id, group_id, used_at, att_eng_waves ( kind, closed_at )')
      .eq('code', code)
      .maybeSingle()
  )

  if (findErr) {
    return Response.json(
      {
        error: isTransientError(findErr)
          ? 'Pillanatnyi szerverhiba. Várj pár másodpercet, és próbáld újra.'
          : 'Nem sikerült menteni. Próbáld újra.',
      },
      { status: 503 }
    )
  }
  if (!found) return Response.json({ error: 'Érvénytelen kód.' }, { status: 401 })

  const row = found as unknown as {
    id: string
    wave_id: string
    group_id: string
    used_at: string | null
    att_eng_waves: { kind: string; closed_at: string | null } | null
  }

  if (row.used_at) {
    return Response.json({ error: 'Ezzel a kóddal már történt kitöltés.' }, { status: 409 })
  }
  if (!row.att_eng_waves) {
    return Response.json({ error: 'A kódhoz nem tartozik érvényes mérés.' }, { status: 500 })
  }
  if (row.att_eng_waves.closed_at) {
    return Response.json({ error: 'Ez a mérési kör már lezárult.' }, { status: 410 })
  }

  const kind = row.att_eng_waves.kind
  const comment = String(body?.comment || '').trim().slice(0, MAX_COMMENT)

  // ── A hullám típusa dönti el, mit várunk ─────────────────────────────────
  // A kliens által küldött típust sosem hisszük el: a hullám rekordjából
  // olvassuk ki, így egy "alap" hullámra nem lehet üres pulzus-választ küldeni.
  let answers: Record<string, number> = {}
  let scores: Record<string, number> = {}
  let enps: number | null = null

  if (kind === 'alap') {
    const raw = body?.answers
    if (!raw || typeof raw !== 'object') {
      return Response.json({ error: 'Hiányos kitöltés.' }, { status: 400 })
    }
    // Minden kérdésre pontosan egy, érvényes tartományba eső egész válasz.
    // Ismeretlen kérdés-id-t nem veszünk át — így a kliens nem tud a
    // pontozásba nem tartozó szemetet becsempészni a tárolt adatba.
    for (const q of ENG_QUESTIONS) {
      const v = (raw as Record<string, unknown>)[q.id]
      if (typeof v !== 'number' || !Number.isInteger(v) || v < LIKERT_MIN || v > LIKERT_MAX) {
        return Response.json({ error: 'Hiányos vagy érvénytelen kitöltés.' }, { status: 400 })
      }
      answers[q.id] = v
    }
    scores = scoreAnswers(answers) as Record<string, number>
  } else {
    const v = body?.enps
    if (typeof v !== 'number' || !Number.isInteger(v) || v < ENPS_MIN || v > ENPS_MAX) {
      return Response.json({ error: 'Válassz értéket a skálán.' }, { status: 400 })
    }
    enps = v
    answers = {}
    scores = {}
  }

  // ── A kód atomikus lefoglalása ───────────────────────────────────────────
  const { data: claimed, error: claimErr } = await db
    .from('att_eng_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', row.id)
    .is('used_at', null)
    .select('id')

  if (claimErr) {
    return Response.json({ error: 'Nem sikerült menteni. Próbáld újra.' }, { status: 503 })
  }
  if (!claimed?.length) {
    // Közben egy másik kérés lefoglalta — ugyanaz az eset, mint a fenti
    // used_at ellenőrzés, csak versenyhelyzetben.
    return Response.json({ error: 'Ezzel a kóddal már történt kitöltés.' }, { status: 409 })
  }

  const { error: insErr } = await db.from('att_eng_responses').insert({
    wave_id: row.wave_id,
    group_id: row.group_id,
    answers,
    scores,
    enps,
    comment: comment || null,
  })

  if (insErr) {
    // A foglalás visszaengedése: a kitöltő hibát lát, és újra próbálhatja
    // ugyanazzal a kóddal. Enélkül egy pillanatnyi adatbázishiba véglegesen
    // elvenné tőle a kitöltés lehetőségét.
    await withRetry(() => db.from('att_eng_codes').update({ used_at: null }).eq('id', row.id))
    return Response.json(
      { error: 'Nem sikerült menteni a válaszaidat. Próbáld újra.' },
      { status: 503 }
    )
  }

  // A kitöltő szándékosan nem kap vissza pontszámot: az eredmény csak
  // csoportszinten, az anonimitási küszöb felett értelmezhető.
  return Response.json({ ok: true })
}
