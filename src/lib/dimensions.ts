/**
 * Az elköteleződés-modul a csoportok kérdéssor-variánsát (sales / altalanos)
 * használja a szövegváltozathoz. A teljes attitűd-dimenzió-készlet itt nem
 * kell — csak a variáns típusa, amit az att_groups.instrument oszlop és az
 * engagement kérdésbank (engagement.ts) is használ.
 *
 * A típus szándékosan itt, ezen a néven él (nem instrument.ts), hogy az
 * engagement.ts importja (`from './dimensions'`) megegyezzen az attitűd-térkép
 * forrásáéval — így a két repó között a fájl gond nélkül szinkronban tartható.
 */
export const INSTRUMENTS = ['sales', 'altalanos'] as const
export type Instrument = (typeof INSTRUMENTS)[number]

export const INSTRUMENT_LABEL: Record<Instrument, string> = {
  sales: 'Sales (ügyfél-nyelvezet)',
  altalanos: 'Általános (szerepkör-semleges)',
}
