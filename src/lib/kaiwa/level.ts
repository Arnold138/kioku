// v1.36 — Kioku 会話 : le palier de difficulté (1 = secours … 5 = défi), mêmes règles que dans le prompt.

export type Level = 1 | 2 | 3 | 4 | 5
export const clampLevel = (n: number): Level => Math.max(1, Math.min(5, Math.round(n || 3))) as Level

export const LEVEL_NAME: Record<Level, string> = { 1: 'Secours', 2: 'Facile', 3: 'Ton niveau', 4: 'Naturel', 5: 'Défi' }

/** Il est perdu : 「え？」「もう一回」「わからない」, du français, ou rien. */
export function isLost(heard: string): boolean {
  const h = heard.trim()
  if (!h) return true
  if (/わから|分から|もう一回|もういちど|もう一度|え[？?]?$|^え[っー]*[？?]?$|なに[？?]|何[？?]$|ゆっくり/.test(h)) return true
  // une phrase surtout en lettres latines = il a répondu en français
  const latin = (h.match(/[a-zA-Zàâçéèêëîïôûùüÿœ]/g) ?? []).length
  const jp = (h.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) ?? []).length
  return latin > 6 && latin > jp * 2
}

export interface LevelState {
  level: Level
  /** réponses justes et fluides d'affilée */
  streak: number
  /** erreurs d'affilée */
  misses: number
}

export const startLevel = (lastEnd: number | undefined): LevelState => ({
  // la dernière fois moins un, pour bien démarrer (jamais sous 2 au départ)
  level: clampLevel(lastEnd ? Math.max(2, lastEnd - 1) : 3),
  streak: 0,
  misses: 0,
})

/**
 * Après une réplique d'Arnold.
 * - perdu → -2 ; 2 erreurs de suite ou réponse d'un seul mot → -1
 * - 3 réponses justes d'affilée, ou une phrase plus longue que celle de Sora → +1
 */
export function nextLevel(s: LevelState, t: { heard: string; errors: number; soraLen: number; silent?: boolean }): LevelState {
  if (t.silent || isLost(t.heard)) return { level: clampLevel(s.level - (t.silent ? 1 : 2)), streak: 0, misses: 0 }
  const len = t.heard.replace(/[\s、。！？!?]/g, '').length
  if (t.errors > 0) {
    const misses = s.misses + 1
    if (misses >= 2) return { level: clampLevel(s.level - 1), streak: 0, misses: 0 }
    return { ...s, streak: 0, misses }
  }
  if (len <= 3 && t.soraLen > 12) return { level: clampLevel(s.level - 1), streak: 0, misses: 0 }
  const streak = s.streak + 1
  if (streak >= 3 || (len > t.soraLen && len >= 12)) return { level: clampLevel(s.level + 1), streak: 0, misses: 0 }
  return { ...s, streak, misses: 0 }
}
