import type { Instrument } from './dimensions'

/**
 * Elköteleződés-mérés (engagement) — dimenziók, kérdések, pontozás.
 *
 * ── HONNAN JÖN A MODELL ─────────────────────────────────────────────────────
 *
 * Két bevált iskola ihlette, de EGYETLEN ÁLLÍTÁS SEM ÁTVÉTEL:
 *
 * 1. UWES (Utrecht Work Engagement Scale) — az akadémiailag legjobban
 *    validált engagement-mérő, három dimenzióval: energia (vigor), odaadás
 *    (dedication), belefeledkezés (absorption). Ez azt méri, MILYEN ÁLLAPOTBAN
 *    van a munkatárs.
 *
 * 2. Gallup Q12 — a gyakorlat-orientált üzleti standard. Nem állapotot mér,
 *    hanem CSELEKVÉSRE FORDÍTHATÓ feltételeket: tiszták-e az elvárások, megvan-e
 *    az eszköz, kap-e elismerést, van-e fejlődési út, van-e értelme a munkának,
 *    számít-e a véleménye. A Q12 pontos kérdései licencvédettek, ezért itt
 *    kizárólag a TÉMAKÖRÖK vannak felhasználva, saját megfogalmazású, magyar,
 *    agrár-sales kontextusra írt állításokkal — ugyanaz a módszer, ahogy az
 *    attitűd-térkép is a CAPTain modelljéből indult ki saját tartalommal.
 *
 * A kettő együtt adja meg azt, amit egyik önmagában nem: az UWES-blokk
 * megmutatja, HOL TART a csapat, a Q12-ihletésű blokk pedig azt, MIÉRT — és
 * hogy hova kell nyúlni. Egy alacsony energia-érték önmagában csak tünet;
 * ha mellette az "eszközök" és a "terhelés" is alacsony, akkor erőforrás-
 * probléma, nem motivációs.
 *
 * ── MÉRÉSI ELVEK ────────────────────────────────────────────────────────────
 *
 * 1. LIKERT, NEM IPSATÍV. Az attitűd-teszt szándékosan páros választás
 *    (ipsatív): ott az a kérdés, mi jellemzőbb a kettő közül. Az engagement
 *    viszont ABSZOLÚT szintet mér — az a lényeg, hogy egy csapat átlaga nőtt
 *    vagy csökkent-e két mérés között. Ipsatív skálán ez elvileg sem
 *    értelmezhető, mert ott az összpontszám mindig ugyanannyi.
 *
 * 2. MINDEN ÁLLÍTÁS POZITÍVAN KULCSOLT. A magasabb érték mindig kedvezőbb —
 *    így nincs fordított kódolás, ami a kitöltők egy részét rendre megzavarja
 *    és zajt visz az adatba.
 *
 * 3. KÉT VARIÁNS, UGYANAZ A MÉRÉS. Ahogy az attitűd-tesztnél: a `sales`
 *    variáns ügyfél-nyelvezetű, az `altalanos` szerepkör-semleges. A kérdés-
 *    azonosítók és a dimenzió-hozzárendelés AZONOS, ezért a két variáns
 *    eredménye összevethető.
 *
 * 4. RÖVID. A szakirodalom egységes abban, hogy a hosszú vagy túl gyakori
 *    felmérés rontja a válaszadási arányt ("survey fatigue"). Ezért 12 kérdés,
 *    félévente — a köztes trendet az egykérdéses pulzus adja.
 */

/* ── Dimenziók ─────────────────────────────────────────────────────────────── */

export const ENG_DIMS = [
  'ENERGIA',
  'ODAADAS',
  'BELEFELEDKEZES',
  'ELVARAS',
  'ESZKOZ',
  'ELISMERES',
  'FEJLODES',
  'CEL',
  'HANG',
] as const

export type EngDim = (typeof ENG_DIMS)[number]

export type EngScores = Partial<Record<EngDim, number>>

/**
 * `blokk` — melyik iskolából jön a dimenzió. Ez a riporton nem kozmetika:
 * az `allapot` blokk megmutatja, hol tart a csapat, a `felteteI` blokk pedig
 * azt, hogy min kell változtatni. Ha az állapot rossz, de a feltételek jók,
 * az jellemzően személyes/munkakör-illeszkedési kérdés; ha a feltételek is
 * rosszak, akkor szervezeti beavatkozás kell, nem egyéni coaching.
 *
 * `beavatkozas` — konkrét fogódzó a visszajelző beszélgetéshez: ha ez a
 * dimenzió alacsony, jellemzően mihez kell nyúlni.
 */
export const ENG_DIM_META: Record<
  EngDim,
  { label: string; short: string; blokk: 'allapot' | 'feltetel'; desc: string; beavatkozas: string }
> = {
  ENERGIA: {
    label: 'Energia',
    short: 'ENE',
    blokk: 'allapot',
    desc: 'lendület, erő, kitartás a nap során',
    beavatkozas:
      'Terhelés és regenerálódás kérdése. Nézd meg a munkamennyiséget, az utazási terhet és a holtidőket, mielőtt motivációról beszélnél.',
  },
  ODAADAS: {
    label: 'Odaadás',
    short: 'ODA',
    blokk: 'allapot',
    desc: 'lelkesedés, büszkeség, jelentőségérzet',
    beavatkozas:
      'Az odaadás a munka jelentőségéből táplálkozik. Ha alacsony, jellemzően a Cél és az Elismerés dimenzióval együtt esik — ott érdemes kezdeni.',
  },
  BELEFELEDKEZES: {
    label: 'Belefeledkezés',
    short: 'BEL',
    blokk: 'allapot',
    desc: 'elmélyülés, koncentráció a munkában',
    beavatkozas:
      'Ritkán motivációs kérdés: sokkal gyakrabban a megszakítások, az adminisztráció és a szétaprózott naptár akadályozza. A körülményeket nézd, ne az embert.',
  },
  ELVARAS: {
    label: 'Elvárások tisztasága',
    short: 'ELV',
    blokk: 'feltetel',
    desc: 'tudja-e, mit várnak tőle',
    beavatkozas:
      'A leggyorsabban javítható tétel, és sokszor a legnagyobb hozamú. Vezetői feladat: konkrét, számonkérhető elvárások kimondása.',
  },
  ESZKOZ: {
    label: 'Eszközök és feltételek',
    short: 'ESZ',
    blokk: 'feltetel',
    desc: 'megvan-e, ami a munkához kell',
    beavatkozas:
      'Erőforrás-probléma, nem hozzáállásbeli. Tréninggel nem javítható — eszközt, adatot, időt vagy hatáskört kell adni.',
  },
  ELISMERES: {
    label: 'Elismerés',
    short: 'ELI',
    blokk: 'feltetel',
    desc: 'észreveszik-e, amit jól csinál',
    beavatkozas:
      'Vezetői rutin kérdése, nem költségvetésé. A rendszeres, konkrét visszajelzés hatása jellemzően nagyobb, mint az alkalmi jutalomé.',
  },
  FEJLODES: {
    label: 'Fejlődés',
    short: 'FEJ',
    blokk: 'feltetel',
    desc: 'van-e előrelépési és tanulási út',
    beavatkozas:
      'Ha ez tartósan alacsony, az a fluktuáció legerősebb előjelzője. Karrierbeszélgetés és konkrét fejlődési terv kell, nem általános ígéret.',
  },
  CEL: {
    label: 'Cél és értelem',
    short: 'CEL',
    blokk: 'feltetel',
    desc: 'látja-e, mihez járul hozzá a munkája',
    beavatkozas:
      'A "miért" hiánya. A cégcél és a napi munka közti kapcsolatot kell láthatóvá tenni — konkrét ügyfél- és eredménytörténetekkel.',
  },
  HANG: {
    label: 'Beleszólás',
    short: 'HAN',
    blokk: 'feltetel',
    desc: 'számít-e a véleménye',
    beavatkozas:
      'Ez az a dimenzió, amit maga a felmérés is ronthat: ha kérdezel és nem történik semmi, ez esik először. Csak akkor mérj, ha lesz utána lépés.',
  },
}

/* ── A skála ───────────────────────────────────────────────────────────────── */

export const LIKERT_MIN = 1
export const LIKERT_MAX = 5

/**
 * A skálacímkék GYAKORISÁGOT mérnek, nem egyetértést. Az "egyetért–nem ért
 * egyet" skálán a kitöltők hajlamosak elvi állásfoglalást adni ("persze, hogy
 * fontos a fejlődés"); a gyakoriság konkrét viselkedésre és tapasztalatra
 * kérdez, ezért kevésbé torzít.
 */
export const LIKERT_LABELS: Record<number, string> = {
  1: 'Szinte soha',
  2: 'Ritkán',
  3: 'Néha',
  4: 'Gyakran',
  5: 'Szinte mindig',
}

/* ── Kérdések ──────────────────────────────────────────────────────────────── */

export type EngQuestion = {
  id: string
  dim: EngDim
  /** A két kérdéssor-variáns szövege. A mérés azonos, csak a nyelvezet más. */
  text: Record<Instrument, string>
}

/**
 * 12 állítás, dimenziónként 1–2. Az `id` STABIL — soha ne írd át egy már
 * kiküldött hullám után, mert a korábbi válaszok ezekre az azonosítókra
 * hivatkoznak, és a trend összehasonlíthatatlanná válna. Új kérdés esetén új
 * id-t adj, a régit pedig hagyd bent vagy emeld ki verzióval.
 */
export const ENG_QUESTIONS: readonly EngQuestion[] = [
  // ── Állapot (UWES-ihletésű) ───────────────────────────────────────────────
  {
    id: 'e01',
    dim: 'ENERGIA',
    text: {
      sales: 'Reggel tettre készen indulok neki a napnak, még akkor is, ha nehéz tárgyalások várnak.',
      altalanos: 'Reggel tettre készen indulok neki a napnak, még akkor is, ha nehéz feladatok várnak.',
    },
  },
  {
    id: 'e02',
    dim: 'ENERGIA',
    text: {
      sales: 'A nap végén marad bennem energia — nem üresen érkezem haza az utolsó látogatásról.',
      altalanos: 'A nap végén marad bennem energia — nem teljesen kimerülten zárom a napot.',
    },
  },
  {
    id: 'e03',
    dim: 'ODAADAS',
    text: {
      sales: 'Büszkén mondom el másoknak, hogy hol és mivel foglalkozom.',
      altalanos: 'Büszkén mondom el másoknak, hogy hol és mivel foglalkozom.',
    },
  },
  {
    id: 'e04',
    dim: 'ODAADAS',
    text: {
      sales: 'Lelkesedéssel csinálom a munkámat, nem csak letudom a heti körutat.',
      altalanos: 'Lelkesedéssel csinálom a munkámat, nem csak letudom a heti feladatokat.',
    },
  },
  {
    id: 'e05',
    dim: 'BELEFELEDKEZES',
    text: {
      sales: 'Bele tudok merülni egy-egy ügyfél ügyébe annyira, hogy elszalad az idő.',
      altalanos: 'Bele tudok merülni egy-egy feladatba annyira, hogy elszalad az idő.',
    },
  },
  {
    id: 'e06',
    dim: 'BELEFELEDKEZES',
    text: {
      sales: 'Van a napomban olyan összefüggő idő, amikor zavartalanul a lényegre tudok koncentrálni.',
      altalanos: 'Van a napomban olyan összefüggő idő, amikor zavartalanul a lényegre tudok koncentrálni.',
    },
  },

  // ── Feltételek (Q12-témakörök ihletésében) ────────────────────────────────
  {
    id: 'e07',
    dim: 'ELVARAS',
    text: {
      sales: 'Pontosan tudom, mit várnak tőlem — nem csak a számot, hanem azt is, hogyan.',
      altalanos: 'Pontosan tudom, mit várnak tőlem — nem csak az eredményt, hanem azt is, hogyan.',
    },
  },
  {
    id: 'e08',
    dim: 'ESZKOZ',
    text: {
      sales: 'Megvan minden eszközöm és információm ahhoz, hogy jól végezzem a munkámat az ügyfélnél.',
      altalanos: 'Megvan minden eszközöm és információm ahhoz, hogy jól végezzem a munkámat.',
    },
  },
  {
    id: 'e09',
    dim: 'ELISMERES',
    text: {
      sales: 'Ha jól dolgozom, azt észreveszik és ki is mondják.',
      altalanos: 'Ha jól dolgozom, azt észreveszik és ki is mondják.',
    },
  },
  {
    id: 'e10',
    dim: 'FEJLODES',
    text: {
      sales: 'Látok magam előtt fejlődési utat itt, a következő egy-két évre.',
      altalanos: 'Látok magam előtt fejlődési utat itt, a következő egy-két évre.',
    },
  },
  {
    id: 'e11',
    dim: 'CEL',
    text: {
      sales: 'Értem, hogy az én munkám mihez járul hozzá a cég egészében.',
      altalanos: 'Értem, hogy az én munkám mihez járul hozzá a cég egészében.',
    },
  },
  {
    id: 'e12',
    dim: 'HANG',
    text: {
      sales: 'Amit a terepről visszajelzek, azt meghallgatják, és van, hogy lépés is lesz belőle.',
      altalanos: 'Amit visszajelzek, azt meghallgatják, és van, hogy lépés is lesz belőle.',
    },
  },
]

/** A kérdések az adott variáns szövegével, kitöltésre kész formában. */
export function getQuestionsForVariant(
  instrument: Instrument
): { id: string; dim: EngDim; text: string }[] {
  return ENG_QUESTIONS.map((q) => ({ id: q.id, dim: q.dim, text: q.text[instrument] }))
}

/* ── Pulzus (eNPS) ─────────────────────────────────────────────────────────── */

export const ENPS_MIN = 0
export const ENPS_MAX = 10

export const ENPS_QUESTION =
  '0-tól 10-ig mennyire ajánlanád másnak ezt a céget munkahelyként?'

/**
 * A nyitott követő kérdés NEM elhagyható. Az eNPS önmagában egyetlen szám, ami
 * megmutatja, hogy változott valami — de arra nem válaszol, hogy miért. A
 * nyitott válasz nélkül a pulzus csak riasztás, beavatkozási pont nélkül.
 */
export const ENPS_FOLLOWUP = 'Mi az az egy dolog, amin változtatnál?'

/**
 * Klasszikus NPS-besorolás: promóter (9–10), passzív (7–8), detraktor (0–6).
 * Az eNPS = promóter% − detraktor%, tehát −100 és +100 közötti érték.
 */
export type EnpsBucket = 'promoter' | 'passziv' | 'detraktor'

export function enpsBucket(score: number): EnpsBucket {
  if (score >= 9) return 'promoter'
  if (score >= 7) return 'passziv'
  return 'detraktor'
}

export function enpsScore(values: number[]): number | null {
  if (values.length === 0) return null
  let promoter = 0
  let detraktor = 0
  for (const v of values) {
    const b = enpsBucket(v)
    if (b === 'promoter') promoter++
    else if (b === 'detraktor') detraktor++
  }
  return Math.round(((promoter - detraktor) / values.length) * 100)
}

/* ── Pontozás ──────────────────────────────────────────────────────────────── */

/**
 * Egy kitöltés dimenziónkénti pontszáma: az adott dimenzióhoz tartozó kérdések
 * ÁTLAGA, 1–5 skálán maradva. Szándékosan átlag és nem összeg: így az
 * egydimenziós (1 kérdéses) és a kétdimenziós (2 kérdéses) tételek azonos
 * skálán olvashatók, és a riporton nem kell fejben normalizálni.
 *
 * A hívó felelőssége, hogy csak validált (1–5 közötti, létező kérdés-id-jű)
 * válaszokat adjon át — ezt az API route végzi el.
 */
export function scoreAnswers(answers: Record<string, number>): EngScores {
  const sums = new Map<EngDim, { total: number; count: number }>()

  for (const q of ENG_QUESTIONS) {
    const value = answers[q.id]
    if (typeof value !== 'number') continue
    const acc = sums.get(q.dim) ?? { total: 0, count: 0 }
    acc.total += value
    acc.count += 1
    sums.set(q.dim, acc)
  }

  const out: EngScores = {}
  for (const [dim, { total, count }] of sums) {
    // Két tizedes: a csoportátlagnál a századok még hordoznak információt,
    // ennél többet viszont a Likert-skála pontossága nem indokol.
    out[dim] = Math.round((total / count) * 100) / 100
  }
  return out
}

/* ── Anonimitási küszöb ────────────────────────────────────────────────────── */

/**
 * Ennyi beérkezett válasz alatt a csoport eredménye NEM jeleníthető meg.
 *
 * Miért 4: három válasznál a vezető jellemzően ki tudja találni, ki mit írt
 * (kis csapat, ismert stílusok), és ezzel az anonimitás ígérete üressé válik —
 * ami az adatnál sokkal többet, a bizalmat rombolja. A 4 az a legkisebb szám,
 * ahol a visszafejtés már érdemben bizonytalan.
 *
 * A küszöböt a szerveroldali admin API kényszeríti ki, nem a kliens: ha a
 * kliens szűrne, a nyers adat akkor is átment volna a hálózaton.
 */
export const MIN_GROUP_N = 4

export const ANONYMITY_NOTE =
  `A válaszok névtelenek: a kitöltéshez kapott kód csak a csoportodhoz tartozik, ` +
  `a nevedhez nem. Az eredmény kizárólag csoportszinten, legalább ${MIN_GROUP_N} ` +
  `beérkezett válasz felett jelenik meg.`
