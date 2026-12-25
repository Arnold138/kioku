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

// ───────── v1.47 : le niveau choisi (N5, N4, N3) et la vitesse ─────────
export type Jlpt = 'N5' | 'N4' | 'N3'
export const JLPTS: Jlpt[] = ['N5', 'N4', 'N3']
export const asJlpt = (x: unknown): Jlpt | null => (JLPTS.includes(x as Jlpt) ? (x as Jlpt) : null)
/** Le palier de chaque niveau : Sora y commence, descend si Arnold est perdu, puis y remonte. Au-dessus, c'est lui qui demande. */
export const LEVEL_OF: Record<Jlpt, Level> = { N5: 2, N4: 3, N3: 4 }
export const nextJlpt = (j: Jlpt): Jlpt | null => JLPTS[JLPTS.indexOf(j) + 1] ?? null

export type Speed = 'tres-lent' | 'lent' | 'normal'
export const SPEEDS: Array<[Speed, string]> = [['tres-lent', 'Très lent'], ['lent', 'Lent'], ['normal', 'Normal']]
export const RATE_OF: Record<Speed, number> = { 'tres-lent': 0.7, lent: 0.85, normal: 1 }
export const speedName = (s: Speed) => SPEEDS.find(([v]) => v === s)![1]
export const slowerThan = (s: Speed): Speed => (s === 'normal' ? 'lent' : 'tres-lent')
/** Un tap sur le bouton : Lent → Très lent → Normal → Lent. */
export const cycleSpeed = (s: Speed): Speed => (s === 'lent' ? 'tres-lent' : s === 'tres-lent' ? 'normal' : 'lent')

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

export const LS_PREFS = 'kioku:kaiwa:prefs'
/** v1.52 : le niveau choisi dans les réglages de Sora sur cet appareil (absent = pas encore choisi). */
export function chosenJlpt(): Jlpt | undefined {
  try { return asJlpt(JSON.parse(localStorage.getItem(LS_PREFS) ?? '{}')?.jlpt) ?? undefined } catch { return undefined }
}
