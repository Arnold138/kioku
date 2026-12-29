// v1.66 — « Les annonces » : comprendre les annonces de gare et savoir quoi faire. Aucune demande à Google.
// Les annonces (src/data/annonces.json) sont écrites à la main, les voix et le son de la gare viennent de scripts/voix/ja.py.
import raw from '../data/annonces.json'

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

// ───────── Où en est chaque endroit, rangé dans `ach` (synchronisé, fusion par union) ─────────
// `an:<endroit>:<ms>` = bonnes réponses × 100 + questions
const LAST = 5
export type Ease = 'new' | 'soon' | 'known'
/** Acquis : au moins 4 bonnes réponses sur 5 dans les dernières parties. */
export function eases(ach: Record<string, number>): Record<Place, Ease> {
  const rounds: Record<string, Array<[number, number]>> = {}
  for (const [key, v] of Object.entries(ach)) {
    const m = /^an:([a-z]+):(\d+)$/.exec(key)
    if (m && v > 0) (rounds[m[1]] ??= []).push([Number(m[2]), v])
  }
  return Object.fromEntries(PLACES.map(({ id }) => {
    let ok = 0, n = 0
    for (const [, v] of (rounds[id] ?? []).sort((a, b) => b[0] - a[0])) { if (n >= LAST) break; ok += Math.floor(v / 100); n += v % 100 }
    return [id, !n ? 'new' : n >= LAST && ok / n >= 0.8 ? 'known' : 'soon']
  })) as Record<Place, Ease>
}
export function callEntries(answers: Array<{ p: Place; ok: boolean }>, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const { id } of PLACES) {
    const mine = answers.filter((a) => a.p === id)
    if (mine.length) out[`an:${id}:${now}`] = mine.filter((a) => a.ok).length * 100 + mine.length
  }
  return out
}

const mix = <T,>(l: T[], rnd: () => number): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
/** Toutes les annonces dans l'ordre où les prendre : une par endroit acquis, le reste pour ceux qui ne le sont pas. Une partie est mélangée. */
export function drawCalls(state: Record<Place, Ease>, rnd: () => number = Math.random): Call[] {
  const piles = PLACES.map(({ id }) => ({ known: state[id] === 'known', l: mix(CALLS.filter((c) => c.p === id), rnd) }))
  const turn = (i: number, known: boolean) => mix(piles.filter((p) => p.known === known).flatMap((p) => p.l.slice(i, i + 1)), rnd)
  const all = [...turn(0, false), ...turn(0, true), ...[1, 2, 3, 4, 5].flatMap((i) => turn(i, false)), ...[1, 2, 3, 4, 5].flatMap((i) => turn(i, true))]
  return [...mix(all.slice(0, CALL_N), rnd), ...all.slice(CALL_N)]
}
export const actsOf = (c: Call, rnd: () => number = Math.random) => mix(c.acts.map((t, i) => ({ t, ok: i === 0 })), rnd)
