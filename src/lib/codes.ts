/**
 * Belépési/kitöltési kódok generálása.
 *
 * Közös az attitűd-teszt (att_access_codes) és az elköteleződés-mérés
 * (att_eng_codes) között — ugyanaz az ábécé és hossz kell mindkettőhöz, hogy
 * a kitöltőnek ne kelljen kétféle formátumot megjegyeznie.
 */

// Félreolvasható karakterek nélkül (0/O, 1/I/L) — telefonon is be lehet gépelni.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 8

export function makeCode() {
  // crypto.getRandomValues, nem Math.random: a kód belépési adat, kitalálható
  // sorozat nem lehet belőle.
  const bytes = new Uint32Array(CODE_LENGTH)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length]
  return out
}
