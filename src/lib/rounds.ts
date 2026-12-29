// v1.68 — Ce que « Les annonces » et « Les panneaux » ont en commun : où tu en es à chaque endroit, et comment choisir une partie.
// Rangé dans `ach` (synchronisé, fusion par union) : `<jeu>:<endroit>:<ms>` = bonnes réponses × 100 + questions
const LAST = 5
export type Ease = 'new' | 'soon' | 'known'
/** Acquis : au moins 4 bonnes réponses sur 5 dans les dernières parties. */
export function easesOf<P extends string>(game: string, places: P[], ach: Record<string, number>): Record<P, Ease> {
  const rounds: Record<string, Array<[number, number]>> = {}
  const re = new RegExp(`^${game}:([a-z]+):(\\d+)$`)
  for (const [key, v] of Object.entries(ach)) {
    const m = re.exec(key)
    if (m && v > 0) (rounds[m[1]] ??= []).push([Number(m[2]), v])
  }
  return Object.fromEntries(places.map((id) => {
    let ok = 0, n = 0
    for (const [, v] of (rounds[id] ?? []).sort((a, b) => b[0] - a[0])) { if (n >= LAST) break; ok += Math.floor(v / 100); n += v % 100 }
    return [id, !n ? 'new' : n >= LAST && ok / n >= 0.8 ? 'known' : 'soon']
  })) as Record<P, Ease>
}
export function entriesOf<P extends string>(game: string, places: P[], answers: Array<{ p: P; ok: boolean }>, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const id of places) {
    const mine = answers.filter((a) => a.p === id)
    if (mine.length) out[`${game}:${id}:${now}`] = mine.filter((a) => a.ok).length * 100 + mine.length
  }
  return out
}

export const mix = <T,>(l: T[], rnd: () => number): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
/** Toutes les questions dans l'ordre où les prendre : une par endroit acquis, le reste pour ceux qui ne le sont pas. Une partie de `n` est mélangée. */
export function drawRound<P extends string, T extends { p: P }>(items: T[], places: P[], state: Record<P, Ease>, n: number, rnd: () => number): T[] {
  const piles = places.map((id) => ({ known: state[id] === 'known', l: mix(items.filter((c) => c.p === id), rnd) }))
  const turn = (i: number, known: boolean) => mix(piles.filter((p) => p.known === known).flatMap((p) => p.l.slice(i, i + 1)), rnd)
  const after = Array.from({ length: Math.max(...piles.map((p) => p.l.length)) - 1 }, (_, i) => i + 1)
  const all = [...turn(0, false), ...turn(0, true), ...after.flatMap((i) => turn(i, false)), ...after.flatMap((i) => turn(i, true))]
  return [...mix(all.slice(0, n), rnd), ...all.slice(n)]
}
/** Les trois réactions, mélangées ; la bonne est écrite en premier. */
export const mixActs = (acts: string[], rnd: () => number = Math.random) => mix(acts.map((t, i) => ({ t, ok: i === 0 })), rnd)
