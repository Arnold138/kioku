import { isKnown } from './scheduler'
import type { AppState } from './state'
import type { Item } from './deck'

/**
 * v1.31 — Fin de manche « Tes mots » : combien de mots et phrases tu connais, ta part du vocabulaire JLPT,
 * et les kanji qui s'allument (un kanji s'allume quand tu connais au moins 2 mots qui le contiennent).
 * « Connu » = la règle habituelle de l'app (carte retenue : révision à 3 jours ou plus).
 */
export const JLPT_LEVELS = ['N5', 'N4', 'N3'] as const
export type JlptLevel = (typeof JLPT_LEVELS)[number]
export const LIGHT_AT = 2
const HAN = /\p{Script=Han}/gu

export interface KnownSnap {
  /** mots + phrases connus */
  total: number
  /** mots connus par niveau JLPT */
  lvl: Record<JlptLevel, number>
  /** kanji allumés */
  lit: string[]
}

export const kanjiOf = (text: string): string[] => [...new Set(text.match(HAN) ?? [])]
const isJlpt = (l: string): l is JlptLevel => (JLPT_LEVELS as readonly string[]).includes(l)

/** Pour chaque kanji : combien de mots connus le contiennent. */
export function kanjiCounts(state: AppState, items: Item[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const it of items) {
    if (it.kind !== 'word') continue
    const r = state.cards[`${it.id}:r`]
    if (!r || !isKnown(r)) continue
    for (const k of kanjiOf(it.jp)) m.set(k, (m.get(k) ?? 0) + 1)
  }
  return m
}

export function knownSnap(state: AppState, items: Item[]): KnownSnap {
  const lvl: Record<JlptLevel, number> = { N5: 0, N4: 0, N3: 0 }
  let total = 0
  for (const it of items) {
    if (it.kind !== 'word' && it.kind !== 'sentence') continue
    const r = state.cards[`${it.id}:r`]
    if (!r || !isKnown(r)) continue
    total++
    if (it.kind === 'word' && isJlpt(it.lvl)) lvl[it.lvl]++
  }
  const lit = [...kanjiCounts(state, items)].filter(([, n]) => n >= LIGHT_AT).map(([k]) => k)
  return { total, lvl, lit }
}

/** Nombre de mots de chaque niveau JLPT dans l'app. */
export function levelTotals(items: Item[]): Record<JlptLevel, number> {
  const t: Record<JlptLevel, number> = { N5: 0, N4: 0, N3: 0 }
  for (const it of items) if (it.kind === 'word' && isJlpt(it.lvl)) t[it.lvl]++
  return t
}

export interface RoundKanji {
  k: string
  /** mots connus qui le contiennent */
  n: number
  lit: boolean
  /** vient de s'allumer pendant la manche */
  fresh: boolean
}

/** Les kanji des cartes de la manche : d'abord ceux qui viennent de s'allumer, puis les presque allumés, puis les autres. */
export function roundKanji(roundItems: Item[], counts: Map<string, number>, before: string[], max = 6): RoundKanji[] {
  const was = new Set(before)
  const seen = new Set<string>()
  const out: RoundKanji[] = []
  for (const it of roundItems) {
    for (const k of kanjiOf(it.jp)) {
      if (seen.has(k)) continue
      seen.add(k)
      const n = counts.get(k) ?? 0
      const lit = n >= LIGHT_AT
      out.push({ k, n, lit, fresh: lit && !was.has(k) })
    }
  }
  const rank = (x: RoundKanji) => (x.fresh ? 0 : !x.lit && x.n === LIGHT_AT - 1 ? 1 : x.lit ? 2 : 3)
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, max)
}
