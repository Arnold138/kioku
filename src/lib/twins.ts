// v1.71 — « Les verbes jumeaux » : 割れる (ça se casse) et 割る (quelqu'un casse), côte à côte au dos des cartes.
// Les phrases (src/data/jumeaux.json) sont écrites à la main, la voix vient de scripts/voix/ja.py. Rien n'est gardé dans la sauvegarde.
import raw from '../data/jumeaux.json'

type Row = [number[], number[], [string, string], [string, string, string], [string, string, string]]

export interface TwinSide {
  /** ce que la chose fait toute seule (が), ou ce que quelqu'un fait (を) */
  p: 'が' | 'を'
  noun: string
  verb: string
  kana: string
  fr: string
}
export interface Twins { ids: [string[], string[]]; sides: [TwinSide, TwinSide] }

export const TWINS: Twins[] = (raw as unknown as Row[]).map(([a, b, [noun, nk], ...v]) => ({
  ids: [a.map((n) => `w${n}`), b.map((n) => `w${n}`)],
  sides: v.map(([verb, vk, fr], i) => ({ p: i ? 'を' : 'が', noun, verb, kana: `${nk}${i ? 'を' : 'が'}${vk}`, fr })) as [TwinSide, TwinSide],
}))

/** Le texte lu par la voix enregistrée. */
export const twinLine = (s: TwinSide) => `${s.kana}。`

const BY_ID = new Map(TWINS.flatMap((t) => t.ids.flatMap((ids, side) => ids.map((id) => [id, { t, side }] as const))))
/** Les deux phrases d'un verbe, et laquelle est la sienne. Rien pour les autres mots. */
export const twinsOf = (id: string) => BY_ID.get(id)
