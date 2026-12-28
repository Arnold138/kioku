// v1.64 — Ce que la sauvegarde retient d'une partie de « À la caisse ». À part de till.ts, pour que les phrases du jeu
// ne se chargent qu'en l'ouvrant : avant, elles partaient avec l'accueil.
export type TillKind = 'prix' | 'heure' | 'date' | 'quai'
export type TillLevel = 1 | 2 | 3
export const TILL_XP = 2

// `ca:<genre>:<ms>` = niveau × 10000 + bonnes réponses × 100 + questions
export const tillKey = (k: TillKind, t: number) => `ca:${k}:${t}`
export const tillValue = (lvl: number, ok: number, n: number) => lvl * 10_000 + ok * 100 + n

export interface TillAnswer { k: TillKind; lvl: TillLevel; ok: boolean }
/** Une partie finie, une ligne par genre joué. */
export function tillEntries(answers: TillAnswer[], now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const k of ['prix', 'heure', 'date', 'quai'] as TillKind[]) {
    const mine = answers.filter((a) => a.k === k)
    if (mine.length) out[tillKey(k, now)] = tillValue(mine[0].lvl, mine.filter((a) => a.ok).length, mine.length)
  }
  return out
}
