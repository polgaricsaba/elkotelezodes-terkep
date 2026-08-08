'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase, type AppUser } from './supabase'
import { logVisit } from './visit'

type State = { user: AppUser | null; token: string | null; loading: boolean }

/**
 * Védett oldalak belépője. Munkamenet és att_app_users sor nélkül a /login-ra
 * irányít, rossz szerepkörnél pedig a saját oldalára.
 *
 * Fontos: ez kényelmi átirányítás, nem a védelem. Az adatokat az RLS őrzi —
 * egy manager akkor sem látna más régiót, ha kézzel nyitná meg az /admin-t.
 */
export function useAppUser(required?: 'admin' | 'manager'): State {
  const [state, setState] = useState<State>({ user: null, token: null, loading: true })
  const router = useRouter()

  useEffect(() => {
    let active = true

    async function load() {
      const { data: sessionData } = await supabase.auth.getSession()
      const session = sessionData.session
      if (!session) {
        if (active) router.replace('/login')
        return
      }

      const { data: row } = await supabase
        .from('att_app_users')
        .select('id, email, full_name, role, group_id, group:att_groups ( id, name, parent_id, instrument )')
        .eq('id', session.user.id)
        .maybeSingle()

      if (!active) return

      if (!row) {
        // Belépett a közös Authba, de ehhez az apphoz nincs joga.
        await supabase.auth.signOut()
        router.replace('/login')
        return
      }

      // A beágyazott kapcsolat a generált típusok nélkül `any`-ként jön.
      const user = row as unknown as AppUser
      if (required && user.role !== required) {
        router.replace(user.role === 'admin' ? '/admin' : '/manager')
        return
      }

      setState({ user, token: session.access_token, loading: false })
      logVisit(window.location.pathname, { token: session.access_token })
    }

    load()
    return () => {
      active = false
    }
  }, [required, router])

  return state
}

export async function signOut() {
  await supabase.auth.signOut()
  window.location.href = '/login'
}
