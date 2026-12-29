// v1.66 — « Les annonces » : comprendre les annonces de gare et savoir quoi faire. Aucune demande à Google.
// Les annonces (src/data/annonces.json) sont écrites à la main, les voix et le son de la gare viennent de scripts/voix/ja.py.
import raw from '../data/annonces.json'
import { drawRound, easesOf, entriesOf, mixActs, type Ease } from './rounds'

export type Place = 'quai' | 'bord' | 'ligne' | 'souci'
export const PLACES: Array<{ id: Place; label: string; ex: string }> = [
  { id: 'quai', label: 'Sur le quai', ex: 'まもなく まいります' },
  { id: 'bord', label: 'Dans le train', ex: 'おのりかえ, しゅうてん' },
  { id: 'ligne', label: 'Le bon train', ex: 'かくえきていしゃ, とまりません' },
  { id: 'souci', label: 'Quand ça bloque', ex: 'おくれて おります' },
]
export interface Call { p: Place; /** où il va, ce qu'il a en main */ ctx: string; kana: string; fr: string; key: string; keyFr: string; /** la bonne réaction d'abord */ acts: [string, string, string] }
export const CALLS: Call[] = (raw as string[][]).map(([p, ctx, , kana, fr, key, keyFr, a, b, c]) => ({ p: p as Place, ctx, kana, fr, key, keyFr, acts: [a, b, c] }))
export const CALL_N = 8
export const CALL_XP = 2
/** le son comme à la gare : carillon, haut-parleur et bruit du quai */
export const hallOf = (c: Call) => `${c.kana}♪`

// `an:<endroit>:<ms>` dans l'historique ; le reste est commun avec « Les panneaux » (rounds.ts)
const IDS = PLACES.map((p) => p.id)
export const eases = (ach: Record<string, number>): Record<Place, Ease> => easesOf('an', IDS, ach)
export const callEntries = (answers: Array<{ p: Place; ok: boolean }>, now: number) => entriesOf('an', IDS, answers, now)
export const drawCalls = (state: Record<Place, Ease>, rnd: () => number = Math.random): Call[] => drawRound(CALLS, IDS, state, CALL_N, rnd)
export const actsOf = (c: Call, rnd: () => number = Math.random) => mixActs(c.acts, rnd)
