// v1.70 — « À qui tu parles ? » : la même demande à un ami, une inconnue ou son patron. Aucune demande à Google.
// Les phrases (src/data/aqui.json) sont écrites à la main, la voix vient de scripts/voix/ja.py.
import raw from '../data/aqui.json'
import { drawRound, easesOf, entriesOf, mix, type Ease } from './rounds'

export type Who = 'ami' | 'inconnu' | 'patron'
export const WHO: Array<{ id: Who; label: string; ex: string; tip: string }> = [
  { id: 'ami', label: 'Ton ami', ex: '待って。', tip: 'Avec un ami, la forme courte suffit.' },
  { id: 'inconnu', label: 'Une passante', ex: '待ってください。', tip: 'Poli, avec です, ます ou もらえますか.' },
  { id: 'patron', label: 'Ton patron', ex: 'お待ちいただけますか。', tip: 'Un cran au-dessus, souvent avec いただけますか.' },
]
const IDS = WHO.map((w) => w.id)
export interface Line { who: Who; jp: string; kana: string }
export interface Ask { p: Who; /** la situation */ ctx: string; lines: Line[] }
const SITS = (raw as Array<[string, ...Array<[string, string]>]>).map(([ctx, ...l]) => ({ ctx, lines: l.map(([jp, kana], i) => ({ who: IDS[i], jp, kana })) }))
export const ASKS: Ask[] = SITS.flatMap((s) => IDS.map((p) => ({ p, ...s })))
export const WHOM_N = 8
export const WHOM_XP = 2

/** Juste, un peu trop poli (accepté avec une inconnue, comme en vrai), trop distant ou trop direct. */
export type Mark = 'ok' | 'plus' | 'distant' | 'direct'
export function markOf(p: Who, chosen: Who): Mark {
  if (chosen === p) return 'ok'
  if (IDS.indexOf(chosen) < IDS.indexOf(p)) return 'direct'
  return p === 'inconnu' ? 'plus' : 'distant'
}
export const passes = (m: Mark) => m === 'ok' || m === 'plus'

// `qp:<personne>:<ms>` dans l'historique
export const whomEases = (ach: Record<string, number>): Record<Who, Ease> => easesOf('qp', IDS, ach)
export const whomEntries = (answers: Array<{ p: Who; ok: boolean }>, now: number) => entriesOf('qp', IDS, answers, now)
/** Huit situations différentes. Une situation déjà prise est remplacée par une autre, avec la même personne. */
export function drawAsks(state: Record<Who, Ease>, rnd: () => number = Math.random): Ask[] {
  const seen = new Set<string>()
  return drawRound(ASKS, IDS, state, WHOM_N, rnd).slice(0, WHOM_N).map((a) => {
    const x = seen.has(a.ctx) ? mix(ASKS.filter((y) => y.p === a.p && !seen.has(y.ctx)), rnd)[0] : a
    seen.add(x.ctx)
    return x
  })
}
export const askLines = (a: Ask, rnd: () => number = Math.random) => mix(a.lines, rnd)
