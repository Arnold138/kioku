// v1.70 — « Les mots qui bougent » : les mots de sensation (ふわふわ, ぐらぐら), animés selon leur sens. Aucune demande à Google.
// Les phrases (src/data/bougent.json) sont écrites à la main, la voix vient de scripts/voix/ja.py, les mouvements de styles.css.
import raw from '../data/bougent.json'
import { drawRound, easesOf, entriesOf, type Ease } from './rounds'

export type Feel = 'ciel' | 'corps' | 'gens' | 'toucher'
export const FEELS: Array<{ id: Feel; label: string; ex: string }> = [
  { id: 'ciel', label: 'Le temps et les choses', ex: 'ざあざあ　きらきら' },
  { id: 'corps', label: 'Le corps', ex: 'ぺこぺこ　どきどき' },
  { id: 'gens', label: 'Les gens', ex: 'にこにこ　わくわく' },
  { id: 'toucher', label: 'Toucher et goûter', ex: 'ふわふわ　さくさく' },
]
const IDS = FEELS.map((f) => f.id)
export interface Moving { p: Feel; /** le mouvement : classe `mv-…` */ move: string; word: string; jp: string; kana: string; fr: string; /** le bon sens d'abord */ acts: [string, string, string] }
export const MOVING: Moving[] = (raw as string[][]).map(([p, move, word, jp, kana, fr, a, b, c]) => ({ p: p as Feel, move, word, jp, kana, fr, acts: [a, b, c] }))
export const MOVE_N = 8
export const MOVE_XP = 2

// `mq:<famille>:<ms>` dans l'historique
export const moveEases = (ach: Record<string, number>): Record<Feel, Ease> => easesOf('mq', IDS, ach)
export const moveEntries = (answers: Array<{ p: Feel; ok: boolean }>, now: number) => entriesOf('mq', IDS, answers, now)
export const drawMoves = (state: Record<Feel, Ease>, rnd: () => number = Math.random) => drawRound(MOVING, IDS, state, MOVE_N, rnd).slice(0, MOVE_N)
