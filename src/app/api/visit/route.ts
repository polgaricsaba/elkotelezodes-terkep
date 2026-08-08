import type { NextRequest } from 'next/server'
import { serviceClient, requireUser } from '@/lib/apiAuth'

/**
 * POST { path, code? } → egy sor a látogatottsági naplóba.
 *
 * A "ki" mezőt sosem a kliens mondja meg: manager/admin esetén a Bearer
 * tokenből azonosítjuk, kitöltőnél pedig a megadott kódnak léteznie kell.
 * Enélkül bárki tetszőleges nevében naplóbejegyzést hamisíthatna.
 *
 * A kitöltői ágnál az att_eng_codes táblát nézzük (nem att_access_codes,
 * mint az Attitűd-térképen) — ez az app kódja.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const path = String(body?.path || '').slice(0, 200)
  if (!path) return Response.json({ ok: false }, { status: 400 })

  const db = serviceClient()

  const user = await requireUser(req)
  if (user) {
    await db.from('att_visit_log').insert({
      actor_type: user.role === 'admin' ? 'admin' : 'manager',
      actor_ref: user.email,
      path,
    })
    return Response.json({ ok: true })
  }

  const code = String(body?.code || '').trim().toUpperCase()
  if (!code) return Response.json({ ok: false }, { status: 401 })

  const { data: found } = await db
    .from('att_eng_codes')
    .select('code')
    .eq('code', code)
    .maybeSingle()
  if (!found) return Response.json({ ok: false }, { status: 401 })

  await db.from('att_visit_log').insert({ actor_type: 'rep', actor_ref: found.code, path })
  return Response.json({ ok: true })
}
