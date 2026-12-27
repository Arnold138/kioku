// v1.47.2 — Kioku 会話 : les objectifs, revérifiés à la fin de la conversation.
// Pendant l'appel, Sora oublie souvent de cocher un objectif. À la fin, la relecture qui donne déjà la note dit
// quelles phrases d'Arnold servent chaque objectif, et Kioku compte : c'est lui qui décide, pas l'IA.
import { needFor } from './scenes'
import { isCopy } from './oral'
import type { Line } from './session'

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
const bare = (t: string) => t.replace(/[\s。、！？!?.,「」…]/g, '')
const SENTENCE = /[^。！？!?\n]+[。！？!?\n]*/g

export interface Numbered {
  /** la conversation, avec un numéro devant chaque phrase japonaise d'Arnold : « [3] 山へ行きました。 » */
  lines: Array<{ role: 'model' | 'user'; text: string }>
  /** ses phrases ; la phrase numéro n est à l'index n - 1 */
  mine: string[]
}

/** v1.53 : la marque d'une phrase lue dans les idées, expliquée au correcteur côté serveur */
export const COPY_MARK = '(idée recopiée)'

export function numberLines(lines: Pick<Line, 'who' | 'text' | 'ideas'>[], max = 90): Numbered {
  const mine: string[] = []
  const out = lines.filter((l) => l.text.trim()).slice(-max).map((l) => {
    const text = l.text.slice(0, 300)
    if (l.who === 'sora') return { role: 'model' as const, text }
    return { role: 'user' as const, text: (text.match(SENTENCE) ?? [text]).map((s) => (JP.test(s) ? `[${mine.push(s.trim())}] ${s.trim()}` : s.trim())).join(' ') + (isCopy(l) ? ` ${COPY_MARK}` : '') }
  })
  return { lines: out, mine }
}

/**
 * Le nombre de phrases dites pour chaque objectif, d'après la relecture. null si la réponse est inutilisable.
 * La même phrase redite compte une fois. Pour raconter, « はい » ou un mot isolé ne compte pas comme une phrase.
 */
export function countGoals(raw: unknown, goals: string[], mine: string[]): number[] | null {
  const list = (raw as { objectives?: unknown } | null)?.objectives
  if (!Array.isArray(list)) return null
  return goals.map((g, i) => {
    const ids = list.filter((o) => Number(o?.n) === i + 1).flatMap((o) => (Array.isArray(o.phrases) ? o.phrases : []))
    const said = ids.map((id) => bare(mine[Number(id) - 1] ?? '')).filter((t) => t && (needFor(g) === 1 || t.length >= 4))
    return new Set(said).size
  })
}

/**
 * Les objectifs réussis. Assez de phrases → réussi. Sinon, ce que Sora a coché en direct reste acquis,
 * sauf pour les objectifs à plusieurs phrases : là, c'est le compte qui décide.
 * v1.48.1 : `sure` = Kioku les a déjà comptés pendant l'appel → la relecture n'enlève rien (« Mission réussie » reste vrai).
 */
export function doneGoals(goals: string[], live: number[], counts: number[], sure = false): number[] {
  return goals.flatMap((g, i) => (counts[i] >= needFor(g) || ((sure || needFor(g) === 1) && live.includes(i + 1)) ? [i + 1] : []))
}
