// v1.68 — « Les panneaux » : reconnaître les panneaux de la rue et savoir quoi faire. Aucune demande à Google.
// Les panneaux (src/data/panneaux.json) sont écrits à la main, la voix vient de scripts/voix/ja.py.
import raw from '../data/panneaux.json'
import { drawRound, easesOf, entriesOf, mixActs, type Ease } from './rounds'

export type Spot = 'porte' | 'manger' | 'lieux' | 'stop'
export type Look = 'wood' | 'paper' | 'steel' | 'green' | 'red' | 'yellow' | 'noren'
export const SPOTS: Array<{ id: Spot; label: string; ex: string }> = [
  { id: 'porte', label: 'À la porte', ex: '営業中　定休日' },
  { id: 'manger', label: 'Manger et payer', ex: '満席　現金のみ' },
  { id: 'lieux', label: 'Gare, toilettes, bain', ex: '自由席　使用中' },
  { id: 'stop', label: 'Interdit ou attention', ex: '立入禁止　注意' },
]
const IDS = SPOTS.map((s) => s.id)
export interface Sign { p: Spot; look: Look; /** où tu es */ ctx: string; jp: string; kana: string; fr: string; /** le morceau qui revient ailleurs */ key: string; keyFr: string; /** la bonne réaction d'abord */ acts: [string, string, string] }
export const SIGNS: Sign[] = (raw as string[][]).map(([p, look, ctx, jp, kana, fr, key, keyFr, a, b, c]) => ({ p: p as Spot, look: look as Look, ctx, jp, kana, fr, key, keyFr, acts: [a, b, c] }))
export const SIGN_N = 8
export const SIGN_XP = 2

/** Deux autres panneaux avec le même morceau. */
export const alsoOn = (s: Sign) => SIGNS.filter((x) => x.jp !== s.jp && x.jp.includes(s.key) && !s.keyFr.includes(x.jp)).slice(0, 2)

// `pn:<endroit>:<ms>` dans l'historique
export const signEases = (ach: Record<string, number>): Record<Spot, Ease> => easesOf('pn', IDS, ach)
export const signEntries = (answers: Array<{ p: Spot; ok: boolean }>, now: number) => entriesOf('pn', IDS, answers, now)
export const drawSigns = (state: Record<Spot, Ease>, rnd: () => number = Math.random) => drawRound(SIGNS, IDS, state, SIGN_N, rnd).slice(0, SIGN_N)
export const signActs = (s: Sign, rnd: () => number = Math.random) => mixActs(s.acts, rnd)
