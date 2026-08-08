/**
 * Látogatás naplózása. Szándékosan "tűz és felejtsd el": a napló sosem
 * akadályozhatja meg, hogy a felhasználó használja az oldalt.
 */
export function logVisit(path: string, opts: { code?: string; token?: string } = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (opts.token) headers.authorization = `Bearer ${opts.token}`

  fetch('/api/visit', {
    method: 'POST',
    headers,
    body: JSON.stringify({ path, code: opts.code }),
  }).catch(() => {})
}
