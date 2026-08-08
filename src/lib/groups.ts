import type { Group } from './supabase'

/**
 * Csoport-fa segédfüggvények. A csoportok admin által szabadon elnevezhetők,
 * opcionális szülővel (`parent_id`) — így pl. "Sales" alá kerülhet "Keleti"
 * és "Nyugati", egy azzal párhuzamos "Diverz csapat" pedig saját, teljesen
 * más struktúrával.
 */

/** Gyors id → Group kikeresés. */
export function groupIndex(groups: Group[]): Map<string, Group> {
  return new Map(groups.map((g) => [g.id, g]))
}

/** A csoport teljes útvonala gyökértől lefelé, pl. "Sales › Keleti". */
export function groupPath(id: string | null, byId: Map<string, Group>): string {
  if (!id) return ''
  const parts: string[] = []
  let cur: Group | undefined = byId.get(id)
  let guard = 0
  while (cur && guard++ < 20) {
    parts.unshift(cur.name)
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
  }
  return parts.join(' › ')
}

/**
 * `candidateId` a `ofId` leszármazottja-e (vagy vele azonos)? A csoport-
 * kezelő felület ezzel zárja ki, hogy egy csoport a saját leszármazottját
 * válassza szülőnek — az ciklust hozna létre a fában.
 */
export function isDescendantOrSelf(
  byId: Map<string, Group>,
  candidateId: string,
  ofId: string
): boolean {
  let cur: Group | undefined = byId.get(candidateId)
  let guard = 0
  while (cur && guard++ < 20) {
    if (cur.id === ofId) return true
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
  }
  return false
}

/**
 * A csoportok mélységi bejárási sorrendben (szülő, majd gyerekei ábécésorrendben),
 * a mélységgel együtt — ez adja a beljebb-tolt (indentált) listát a
 * csoportkezelőn és a kódgenerálás csoport-választóján.
 */
export function sortedGroupTree(groups: Group[]): { group: Group; depth: number }[] {
  const byParent = new Map<string | null, Group[]>()
  for (const g of groups) {
    const key = g.parent_id
    const list = byParent.get(key)
    if (list) list.push(g)
    else byParent.set(key, [g])
  }
  for (const list of byParent.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'hu'))

  const out: { group: Group; depth: number }[] = []
  function walk(parentId: string | null, depth: number) {
    for (const g of byParent.get(parentId) ?? []) {
      out.push({ group: g, depth })
      walk(g.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** A legfelső szintű (szülő nélküli) csoportok — a fő szűrőkhöz. */
export function topLevelGroups(groups: Group[]): Group[] {
  return groups.filter((g) => !g.parent_id).sort((a, b) => a.name.localeCompare(b.name, 'hu'))
}

/**
 * Validált, N csoportra elegendő kategorikus paletta.
 *
 * Az első kettő (piros/kék) színlátás-validátorral ellenőrzött pár — ez a
 * gyakori eset (két csoport összevetése, pl. egy szülő csoport két gyereke).
 * A további négy jó eséllyel, de nem minden párra garantáltan szétválik
 * színtévesztésnél is — ezért a diagramok MINDIG szöveges jelmagyarázatot is
 * adnak (a DimRadar Legend-je), ami másodlagos kódolásként fedezi a
 * színlátástól független azonosítást 3+ csoport esetén.
 */
export const GROUP_COLORS = [
  '#E05A4D', // piros
  '#4E8CC9', // kék
  '#7CA05C', // zöld
  '#B98A3D', // arany
  '#9955C9', // lila
  '#4FA8A8', // türkiz
]

/**
 * Stabil szín-hozzárendelés: a szín az adott csoport AZONOSÍTÓJÁT követi (a
 * teljes, rendezett csoportlista pozíciója alapján), nem a szűrt/látható
 * listáét — így egy szűrés nem fest át más csoportokat.
 */
export function colorForGroup(groupId: string, allGroupsSorted: Group[]): string {
  const idx = allGroupsSorted.findIndex((g) => g.id === groupId)
  return GROUP_COLORS[idx >= 0 ? idx % GROUP_COLORS.length : 0]
}
