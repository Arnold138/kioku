// v1.64 — « Le vrai parlé » : comprendre les formes raccourcies de la rue (買っとく = 買っておく). Aucune demande à Google.
// Les phrases (src/data/parle.json) sont écrites à la main, les voix viennent de scripts/voix/ja.py.
import raw from '../data/parle.json'

export type FormId = 'teru' | 'toku' | 'chau' | 'nakya' | 'teku' | 'cha' | 'n' | 'tte'
/** la rue, les livres, et ce que ça veut dire */
export const FORMS: Array<{ id: FormId; street: string; book: string; tip: string }> = [
  { id: 'teru', street: 'てる', book: 'ている', tip: 'C\'est en train de se passer, ou c\'est comme ça.' },
  { id: 'toku', street: 'とく', book: 'ておく', tip: 'On le fait d\'avance, ou on laisse comme ça.' },
  { id: 'chau', street: 'ちゃう', book: 'てしまう', tip: 'C\'est fait, souvent avec un petit « mince ».' },
  { id: 'nakya', street: 'なきゃ', book: 'なければ', tip: 'Il faut. La fin de la phrase disparaît.' },
  { id: 'teku', street: 'てく', book: 'ていく', tip: 'On fait quelque chose, puis on y va.' },
  { id: 'cha', street: 'ちゃ', book: 'ては', tip: 'Avec だめ, c\'est interdit.' },
  { id: 'n', street: 'ん', book: 'ら, り, て(い)る', tip: 'La syllabe s\'écrase et devient ん.' },
  { id: 'tte', street: 'って', book: 'と, という', tip: 'On répète ce que quelqu\'un a dit, ou on donne un nom.' },
]

/** La lecture, coupée autour du morceau qui change. */
export type Parts = [string, string, string]
export interface SpokenQ { f: FormId; jp: string; street: Parts; bookJp: string; book: Parts; fr: string; /** les deux mauvaises réponses : lecture, français */ wrong: Array<[string, string]> }
const parts = (s: string): Parts => { const m = /^(.*)\[(.+)\](.*)$/.exec(s)!; return [m[1], m[2], m[3]] }
/** ce qu'on donne à la voix (c'est aussi la clé du son) */
export const textOf = (p: Parts) => p.join('')

export const SPOKEN: SpokenQ[] = (raw as string[][]).map(([f, jp, st, bookJp, bk, fr, w1, f1, w2, f2]) => ({ f: f as FormId, jp, street: parts(st), bookJp, book: parts(bk), fr, wrong: [[w1, f1], [w2, f2]] }))
export const SPOKEN_N = 10
export const SPOKEN_XP = 2

// ───────── Où en est chaque forme, rangé dans `ach` (synchronisé, fusion par union) ─────────
// `vp:<forme>:<ms>` = bonnes réponses × 100 + questions
const LAST = 4
export type Ear = 'new' | 'soon' | 'known'

/** Bien entendue : au moins 3 bonnes réponses sur 4 dans les dernières parties. */
export function ears(ach: Record<string, number>): Record<FormId, Ear> {
  const rounds: Record<string, Array<[number, number]>> = {}
  for (const [key, v] of Object.entries(ach)) {
    const m = /^vp:([a-z]+):(\d+)$/.exec(key)
    if (m && v > 0) (rounds[m[1]] ??= []).push([Number(m[2]), v])
  }
  return Object.fromEntries(FORMS.map(({ id }) => {
    let ok = 0, n = 0
    for (const [, v] of (rounds[id] ?? []).sort((a, b) => b[0] - a[0])) { if (n >= LAST) break; ok += Math.floor(v / 100); n += v % 100 }
    return [id, !n ? 'new' : n >= LAST && ok / n >= 0.75 ? 'known' : 'soon']
  })) as Record<FormId, Ear>
}

const mix = <T,>(l: T[], rnd: () => number): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

/** Phrases dans l'ordre où les prendre : d'abord les formes pas encore bien entendues, deux phrases par forme, puis le reste. */
export function drawSpoken(state: Record<FormId, Ear>, rnd: () => number = Math.random): SpokenQ[] {
  const rank: Record<Ear, number> = { soon: 0, new: 1, known: 2 }
  const forms = mix(FORMS.map((f) => f.id), rnd).sort((a, b) => rank[state[a]] - rank[state[b]])
  const piles = forms.map((f) => mix(SPOKEN.filter((q) => q.f === f), rnd))
  return [0, 2, 4].flatMap((i) => piles.flatMap((p) => p.slice(i, i + 2)))
}
export const choicesOf = (q: SpokenQ, rnd: () => number = Math.random) => mix([{ kana: textOf(q.book), fr: q.fr, ok: true }, ...q.wrong.map(([kana, fr]) => ({ kana, fr, ok: false }))], rnd)

export function spokenEntries(answers: Array<{ f: FormId; ok: boolean }>, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const { id } of FORMS) {
    const mine = answers.filter((a) => a.f === id)
    if (mine.length) out[`vp:${id}:${now}`] = mine.filter((a) => a.ok).length * 100 + mine.length
  }
  return out
}
