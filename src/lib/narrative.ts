import Anthropic from '@anthropic-ai/sdk'
import { ENG_DIMS, ENG_DIM_META, LIKERT_MIN, LIKERT_MAX, type EngDim } from './engagement'

/**
 * AI-generált vezetői értékelés egy csoport elköteleződés-eredményéről.
 *
 * Az attitud-terkep narrative.ts mintája, de MÁS célközönségnek: ott egy
 * tréner kap egyéni fejlesztési támpontot egy konkrét emberhez. Itt egy
 * vezető/admin kap CSOPORTSZINTŰ helyzetképet — nincs "az illető", csak "a
 * csapat". Ez nem kozmetikai különbség: a rendszerüzenet és a kért kimenet is
 * eltér, mert itt a cél cselekvési pont a szervezet felé, nem coaching-kérdés
 * egy emberhez.
 *
 * ── MIT KAP A MODELL ─────────────────────────────────────────────────────
 * Kizárólag a már ANONIMIZÁLT, aggregált számokat (dimenziónkénti átlag vagy
 * eNPS) és — ha van — a névtelen szöveges válaszokat. Nincs csoportnév, nincs
 * létszám, nincs semmi, ami visszavezetne egy konkrét személyhez vagy akár
 * csak beazonosítaná, melyik csapatról van szó. Ezt a hívó (az API route)
 * kényszeríti ki azzal, hogy csak a MIN_GROUP_N küszöb feletti, már aggregált
 * cellát adja át — soha nyers választ.
 */

let cached: Anthropic | null = null
function client(): Anthropic {
  if (!cached) {
    const key = process.env.ANTHROPIC_API_KEY
    if (!key) throw new Error('ANTHROPIC_API_KEY nincs beállítva')
    cached = new Anthropic({ apiKey: key })
  }
  return cached
}

// Opus 5: a feltétel- és állapot-dimenziók közti ok-okozati összefüggés
// felismerése (pl. alacsony Eszközök + alacsony Energia = erőforrás-, nem
// motivációs probléma) árnyaltabb következtetést igényel, mint egy sima
// leírás. A szöveg csoportonként/hullámonként csak egyszer generálódik
// (DB-cache), a drágább modell költsége elhanyagolható marad.
const MODEL = 'claude-opus-5'

const ALAP_SYSTEM_PROMPT = `Egy magyar cég vezetője/HR-je kap tőled elemzést egy csapat
elköteleződés-felméréséről. Az adat 9 dimenzió (1–5 skálás gyakoriság-átlag) egy
CSOPORT szintjén — nem egyéni eredmény, a válaszok névtelenek voltak.

A 9 dimenzió két blokkra oszlik, ezt a különbséget a válaszodban HASZNÁLD FEL:

- ÁLLAPOT-dimenziók (Energia, Odaadás, Belefeledkezés): azt mutatják, HOL TART
  a csapat. Önmagukban tünetek, nem okok.
- FELTÉTEL-dimenziók (Elvárások tisztasága, Eszközök, Elismerés, Fejlődés, Cél,
  Beleszólás): azt mutatják, MIÉRT. Ha egy feltétel-dimenzió alacsony, az
  szervezeti/vezetői beavatkozást igényel — NEM azt, hogy "legyen motiváltabb
  a csapat". Ha csak az állapot-dimenziók alacsonyak, de a feltételek jók, az
  inkább átmeneti terhelés (pl. szezonális hajtás), nem strukturális probléma.

FONTOS KORLÁTOK:
- Az adat egy csoport ÁTLAGA, nem minden tagra igaz egyformán — ne fogalmazz
  úgy, mintha egyénekről tudnál bármit.
- Ne adj személyre szabott HR-döntési javaslatot (elbocsátás, bérezés) — ez
  vezetői/szervezeti gyakorlatokról szóló elemzés, nem személyzeti döntés.
- Ha szöveges válaszok is érkeztek, azokat használd fel a számok
  alátámasztására vagy árnyalására — de ne idézz szó szerint hosszan, inkább
  szintetizáld a visszatérő témákat.

A válaszod magyar nyelvű, folyó szöveg (NE lista, NE felsorolásjelek), HÁROM
bekezdésben, összesen kb. 200–260 szó:

1. HELYZETKÉP (2-3 mondat): mi a domináns mintázat — hol áll jól, hol nem a
   csapat, és van-e az állapot- és feltétel-dimenziók között olyan eltérés,
   ami ok-okozati következtetést enged meg.
2. LEGSÜRGETŐBB PONT (3-4 mondat, ez a legfontosabb bekezdés): melyik EGY
   dimenzió (vagy dimenziópár) érdemli a legtöbb figyelmet, és KONKRÉT,
   szervezeti szintű lépést javasolj — ne "kommunikáljanak többet" típusú
   általánosságot, hanem tényleges gyakorlatot (pl. "heti 15 perces
   egyéni check-in bevezetése", "a célok írásos, számonkérhető formában
   kommunikálva", "eszközbeszerzési igényfelmérés a csapattal").
3. KÖVETKEZŐ LÉPÉS (1-2 mondat): mit érdemes a vezetőnek tennie a következő
   pulzusmérésig — mit figyeljen, mit kérdezzen meg konkrétan a csapattól.

Ne köszönj be, ne vezesd fel, egyből a tartalommal kezdj. Ne számozd vagy
címkézd a bekezdéseket a fenti neveikkel — a kimenet sima folyó szöveg legyen,
bekezdésenként üres sorral elválasztva.`

const PULZUS_SYSTEM_PROMPT = `Egy magyar cég vezetője/HR-je kap tőled elemzést egy csapat
negyedéves eNPS-pulzusméréséről. Az adat: egy eNPS-érték (−100…+100, a
"mennyire ajánlanád munkahelyként" kérdésből, promóter% − detraktor%) és
névtelen szöveges válaszok arra, "mi az az egy dolog, amin változtatnál".

FONTOS KORLÁTOK:
- Egyetlen szám és néhány mondat — ne állíts fel messzemenő következtetést,
  ha kevés a szöveges válasz. Ilyenkor mondd ki, hogy a minta kicsi.
- Ne adj személyre szabott HR-döntési javaslatot.
- A szöveges válaszokat SZINTETIZÁLD (visszatérő témák), ne idézz hosszan.

A válaszod magyar nyelvű, folyó szöveg (NE lista), KÉT bekezdésben, összesen
kb. 100–150 szó:

1. Mit jelez az eNPS-érték önmagában, és mi a szöveges válaszokból kiolvasható
   1-2 visszatérő téma.
2. Egy konkrét javaslat, mit érdemes tennie a vezetőnek a következő mérésig.

Ne köszönj be, egyből a tartalommal kezdj. Bekezdésenként üres sorral
elválasztva, cím/számozás nélkül.`

export async function generateAlapNarrative(
  scores: Partial<Record<EngDim, number>>,
  comments: string[]
): Promise<string> {
  const lines = ENG_DIMS.filter((d) => scores[d] !== undefined)
    .map((d) => {
      const meta = ENG_DIM_META[d]
      const blokk = meta.blokk === 'allapot' ? 'állapot' : 'feltétel'
      return `${meta.label} [${blokk}] (${meta.desc}): ${scores[d]!.toFixed(1)} / ${LIKERT_MAX} (skála ${LIKERT_MIN}–${LIKERT_MAX})`
    })
    .join('\n')

  const commentBlock = comments.length
    ? `\n\nSzöveges válaszok (névtelenek, véletlen sorrendben):\n${comments.map((c) => `- ${c}`).join('\n')}`
    : ''

  const response = await client().messages.create({
    model: MODEL,
    max_tokens: 1800,
    system: ALAP_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: `Egy csapat elköteleződés-alapmérésének eredménye, dimenziónkénti átlaggal:\n\n${lines}${commentBlock}`,
      },
    ],
  })

  const text = response.content.find((b) => b.type === 'text')
  if (!text || text.type !== 'text') throw new Error('A modell nem adott szöveges választ.')
  return text.text.trim()
}

export async function generatePulzusNarrative(
  enps: number | null,
  comments: string[]
): Promise<string> {
  const enpsLine = enps === null ? 'Nincs elegendő eNPS-adat.' : `eNPS: ${enps} (−100…+100 skálán)`
  const commentBlock = comments.length
    ? `\n\nSzöveges válaszok (névtelenek, véletlen sorrendben):\n${comments.map((c) => `- ${c}`).join('\n')}`
    : '\n\nNem érkezett szöveges válasz.'

  const response = await client().messages.create({
    model: MODEL,
    max_tokens: 1200,
    system: PULZUS_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: `${enpsLine}${commentBlock}` }],
  })

  const text = response.content.find((b) => b.type === 'text')
  if (!text || text.type !== 'text') throw new Error('A modell nem adott szöveges választ.')
  return text.text.trim()
}
