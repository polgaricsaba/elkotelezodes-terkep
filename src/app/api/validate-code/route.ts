import type { NextRequest } from 'next/server'
import { serviceClient, withRetry, isTransientError } from '@/lib/apiAuth'

/**
 * POST { code } → az elköteleződés-kérdőív kódjának ellenőrzése.
 *
 * Az attitűd-teszt /api/validate-code párja, egy lényeges eltéréssel: itt NEM
 * adunk vissza nevet, mert a kód nem személyhez, hanem csoporthoz tartozik.
 * A kitöltő névtelen — ez a modul alapfeltevése, lásd 0006_engagement.sql.
 *
 * Az attitűd-teszthez hasonlóan itt sem jelöljük felhasználtnak a kódot: a
 * foglalás a /api/engagement/submit-ban történik, atomikusan.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const code = String(body?.code || '').trim().toUpperCase()
  if (!code) return Response.json({ error: 'Add meg a kitöltési kódot.' }, { status: 400 })

  const db = serviceClient()

  const { data: found, error } = await withRetry(() =>
    db
      .from('att_eng_codes')
      .select(
        'id, code, used_at, att_groups ( id, name, instrument ), att_eng_waves ( id, label, kind, closed_at )'
      )
      .eq('code', code)
      .maybeSingle()
  )

  if (error) {
    return Response.json(
      {
        error: isTransientError(error)
          ? 'Pillanatnyi szerverhiba. Várj pár másodpercet, és próbáld újra.'
          : 'Nem sikerült ellenőrizni a kódot. Próbáld újra.',
      },
      { status: 503 }
    )
  }
  if (!found) return Response.json({ error: 'Érvénytelen kód.' }, { status: 401 })
  if (found.used_at) {
    return Response.json(
      { error: 'Ezt a kódot már felhasználták.' },
      { status: 403 }
    )
  }

  // A beágyazott kapcsolatok a generált típusok nélkül `any`-ként jönnek.
  const row = found as unknown as {
    id: string
    code: string
    att_groups: { id: string; name: string; instrument: string } | null
    att_eng_waves: { id: string; label: string; kind: string; closed_at: string | null } | null
  }

  if (!row.att_groups || !row.att_eng_waves) {
    return Response.json(
      { error: 'A kódhoz nem tartozik érvényes mérés. Szólj az adminnak.' },
      { status: 500 }
    )
  }

  // A lezárt hullámra érkező kitöltést itt fogjuk meg, hogy a kitöltő ne
  // töltsön ki 12 kérdést fölöslegesen — a submit is ellenőrzi újra.
  if (row.att_eng_waves.closed_at) {
    return Response.json(
      { error: 'Ez a mérési kör már lezárult. Szólj az adminnak, ha még kitöltenéd.' },
      { status: 410 }
    )
  }

  return Response.json({
    codeId: row.id,
    code: row.code,
    waveLabel: row.att_eng_waves.label,
    waveKind: row.att_eng_waves.kind,
    groupName: row.att_groups.name,
    instrument: row.att_groups.instrument,
  })
}
