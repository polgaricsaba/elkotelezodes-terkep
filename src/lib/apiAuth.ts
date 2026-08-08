import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'
import type { AppUser } from './supabase'

let cached: SupabaseClient | null = null

/**
 * Service role kulcsú kliens: megkerüli az RLS-t, ezért CSAK szerveroldalon.
 *
 * Szándékosan lustán jön létre, nem a modul betöltésekor — különben a build
 * elbukna azon a gépen, ahol nincs beállítva a SUPABASE_SERVICE_KEY.
 */
export function serviceClient(): SupabaseClient {
  if (!cached) {
    const key = process.env.SUPABASE_SERVICE_KEY
    if (!key) throw new Error('SUPABASE_SERVICE_KEY nincs beállítva')
    cached = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
      auth: { persistSession: false },
    })
  }
  return cached
}

/**
 * A kliens az Authorization fejlécben küldi a Supabase session access tokent.
 * Visszaadja a hitelesített felhasználót az att_app_users táblából, vagy null-t.
 *
 * A hívó által küldött adatokat (szerep, régió) sosem hisszük el — mindig
 * innen, a tokenből azonosított sorból vesszük.
 */
export async function requireUser(req: NextRequest): Promise<AppUser | null> {
  const header = req.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null

  const db = serviceClient()
  const { data, error } = await db.auth.getUser(header.slice(7))
  if (error || !data.user) return null

  const { data: row } = await db
    .from('att_app_users')
    .select('id, email, full_name, role, group_id, group:att_groups ( id, name, parent_id, instrument )')
    .eq('id', data.user.id)
    .maybeSingle()

  // A beágyazott kapcsolat a generált típusok nélkül `any`-ként/tömbként jön.
  return (row as unknown as AppUser) ?? null
}

/** Csak adminnak engedélyezett végpontokhoz. */
export async function requireAdmin(req: NextRequest): Promise<AppUser | null> {
  const user = await requireUser(req)
  return user?.role === 'admin' ? user : null
}

export function unauthorized() {
  return Response.json({ error: 'Nincs jogosultság.' }, { status: 401 })
}

// ── Átmeneti hibák ──────────────────────────────────────────────────────────
// A Supabase az új típusú (sb_secret_) kulcsot belül rövid életű JWT-re váltja,
// és a saját komponensei közti órapontatlanság miatt ez néha "JWT issued at
// future" hibával elutasításra kerül — tipikusan hidegindulás után, és a
// következő próbálkozás már sikerül. Ezt nem tudjuk a Supabase-en megjavítani,
// de nem is kell a felhasználó elé engedni. (A disc-kerdoiv appban élesben is
// jelentkezett.)
export function isTransientError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { message?: string; details?: string; hint?: string; code?: string }
  const text = `${e.message || ''} ${e.details || ''} ${e.hint || ''}`.toLowerCase()
  if (/issued at future|jwt|token/.test(text)) return true
  if (/fetch failed|network|socket|econnreset|etimedout|timeout|aborted|unavailable/.test(text)) {
    return true
  }
  // Postgres kapcsolati és leállás-kódok
  return /^(08\d{3}|53\d{3}|57P0[123])$/.test(String(e.code || ''))
}

/**
 * Egy művelet újrapróbálása átmeneti hiba esetén.
 *
 * ⚠️ CSAK IDEMPOTENS műveletre használd: olvasásra, vagy olyan írásra, aminek
 * a megismétlése ugyanazt az állapotot hagyja maga után. Egy foglaló jellegű
 * írást (pl. "állítsd felhasználtra, ha még nem az") TILOS újrapróbálni: ha az
 * első kérés valójában lefutott és csak a válasz veszett el, a második már nem
 * talál mit módosítani, és tévesen "a kód már felhasznált" választ adna.
 */
// PromiseLike, nem Promise: a Supabase lekérdezés-építője thenable, de nem
// valódi Promise — Promise<T> paraméterrel a típuskikövetkeztetés `unknown`-ra esne.
export async function withRetry<T>(
  run: () => PromiseLike<T>,
  { attempts = 2, delayMs = 350 }: { attempts?: number; delayMs?: number } = {}
): Promise<T> {
  let result!: T
  for (let i = 0; i < attempts; i++) {
    result = await run()
    // A Supabase válasza unió típus ({data,error:null} | {data:null,error}), ezért
    // nem szűkítjük generikus megkötéssel — az elnyelné a `data` mezőt a hívónál.
    const err = (result as { error?: unknown } | null)?.error
    if (!err || !isTransientError(err)) return result
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs))
  }
  return result
}
