import { createClient } from '@supabase/supabase-js'
import type { Instrument } from './dimensions'

/**
 * Böngészőoldali kliens: az anon kulcsot használja, ezért mindent az RLS véd.
 * A kitöltő oldal (kód alapú belépés) NEM ezt használja — az kizárólag a
 * szerveroldali /api route-okon át ír, mert a kitöltőnek nincs Auth-fiókja.
 */
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export type Role = 'admin' | 'manager'

/**
 * Admin által elnevezhető, opcionálisan hierarchikus csoport (pl. "Sales" →
 * "Keleti"/"Nyugati", vagy egy vele párhuzamos "Diverz csapat"). A `parent_id`
 * null a legfelső szintű csoportoknál. Az `instrument` dönti el, melyik
 * kérdéssor-szövegezést látja az adott csoportba tartozó kitöltő.
 */
export type Group = {
  id: string
  name: string
  parent_id: string | null
  instrument: Instrument
}

export type AppUser = {
  id: string
  email: string
  full_name: string
  role: Role
  group_id: string | null
  group: Group | null
}
