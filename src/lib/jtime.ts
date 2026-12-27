import type { AppState } from './state'
import { dayTotal } from './state'

/**
 * v1.30 — Temps total estimé à apprendre le japonais (pour se repérer), à part du temps passé dans l'app.
 * Tout vit dans `ach` (synchronisé, fusion par union) :
 *  - `jt:base` : le départ estimé, en minutes (posé une seule fois) ;
 *  - `jt:+<ms>` : une séance ajoutée à la main (valeur = minutes) ;
 *  - `jt:x<ms>` : cette séance a été annulée (une clé supprimée reviendrait avec la synchro, donc on marque).
 *  - `jt:i<ms>` (v1.58) : de l'immersion faite hors de Kioku (valeur = minutes). Elle s'ajoute toujours au temps passé dans l'app,
 *    alors qu'une séance `jt:+` d'avant pouvait déjà le comprendre.
 */
export const JT_BASE = 'jt:base'
/** Du mar. 1er sept. au mer. 9 déc. 2026 : 72 jours de semaine, moins ~10 % de jours sautés → 65 jours × 45 min. */
export const JT_BASE_DAYS = 65
export const JT_BASE_MIN = JT_BASE_DAYS * 45
export const JT_STEPS = [15, 30, 45, 60] as const

export interface JapaneseTime {
  base: number
  added: number
  total: number
  /** séances ajoutées encore valables, de la plus récente à la plus ancienne */
  entries: Array<{ t: number; min: number; imm: boolean }>
}
/** Le départ estimé s'arrête au 9 décembre 2026 : à partir du 10, le temps dans Kioku est compté pour de vrai. */
export const JT_COUNTED_FROM = Math.floor(Date.UTC(2026, 11, 10) / 86_400_000)

/** Pose le départ estimé, une seule fois (sans rien changer d'autre). */
export function withJapaneseBase(state: AppState): AppState {
  if (state.ach[JT_BASE]) return state
  return { ...state, ach: { ...state.ach, [JT_BASE]: JT_BASE_MIN } }
}

export function japaneseTime(ach: Record<string, number>): JapaneseTime {
  const base = ach[JT_BASE] ?? 0
  const entries: JapaneseTime['entries'] = []
  for (const [k, v] of Object.entries(ach)) {
    const imm = k.startsWith('jt:i')
    if (!imm && !k.startsWith('jt:+')) continue
    const t = Number(k.slice(4))
    if (!Number.isFinite(t) || !(v > 0) || ach[`jt:x${t}`]) continue
    entries.push({ t, min: Math.min(600, v), imm })
  }
  entries.sort((a, b) => b.t - a.t)
  const added = entries.reduce((s, e) => s + e.min, 0)
  return { base, added, total: base + added, entries }
}

/** Ajoute une séance (en minutes). Deux ajouts dans la même milliseconde ne s'écrasent pas. */
export function addJapaneseTime(ach: Record<string, number>, min: number, now: number): Record<string, number> {
  if (!(min > 0)) return ach
  let t = now
  while (ach[`jt:+${t}`]) t++
  return { ...ach, [`jt:+${t}`]: Math.round(min) }
}

/** v1.58 : de l'immersion hors de Kioku, aujourd'hui ou un jour passé. */
export function addImmersion(ach: Record<string, number>, min: number, at: number): Record<string, number> {
  if (!(min > 0)) return ach
  let t = at
  while (ach[`jt:i${t}`] || ach[`jt:+${t}`]) t++
  return { ...ach, [`jt:i${t}`]: Math.min(600, Math.round(min)) }
}

/** v1.58 : retire un ajout précis (marqué, jamais effacé : il reviendrait avec la synchro). */
export const removeJapaneseTime = (ach: Record<string, number>, t: number): Record<string, number> => ({ ...ach, [`jt:x${t}`]: 1 })

/** Annule la dernière séance ajoutée (s'il y en a une). */
export function undoJapaneseTime(ach: Record<string, number>): Record<string, number> {
  const last = japaneseTime(ach).entries[0]
  return last ? { ...ach, [`jt:x${last.t}`]: 1 } : ach
}

/** Temps passé dans Kioku (toutes les journées, tous les appareils), en minutes — pour info seulement. */
export function appMinutes(state: AppState): number {
  let sec = 0
  for (const day of Object.keys(state.daily)) sec += dayTotal(state, day).sec
  return Math.round(sec / 60)
}

/** « 48 h 45 », « 45 min », « 2 h ». */
export function fmtHours(min: number): string {
  const m = Math.max(0, Math.round(min))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`
}
