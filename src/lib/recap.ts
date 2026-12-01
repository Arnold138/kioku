// v1.26 — Résumé de fin de séance : d'où tu viens, où tu en es, où tu vas.
// Tout est calculé à partir de ce que l'app enregistre déjà chaque jour (cartes, bonnes réponses, temps,
// nouveaux mots), plus un relevé du nombre de mots retenus pris à la fin de la 1re séance de chaque jour
// (clé `kw:<jour>` dans `ach` — avant la v1.26 la courbe est reconstituée à partir des mots appris).
import type { AppState, DayStat } from './state'
import { MILESTONES } from './level'
import { dayKey } from './scheduler'

const DAY_MS = 86_400_000
export const keyToDay = (k: string): number => Math.floor(Date.parse(`${k}T12:00:00Z`) / DAY_MS)
export const KW_PREFIX = 'kw:'
export const kwKey = (day: number) => `${KW_PREFIX}${dayKey(day)}`

export interface WeekPoint { end: number; acc: number | null; known: number }
export interface Recap {
  weeks: WeekPoint[] // de la plus ancienne à cette semaine (16 au plus)
  accNow: number | null
  accFirst: number | null
  minsPerDayFirst: number
  minsPerDayNow: number
  wordsWeekFirst: number
  wordsWeekNow: number
  totalHours: number
  pace: number // nouveaux mots par jour (moyenne des 14 derniers jours)
  known: number
  target: { label: string; at: number } | null
  /** dates estimées pour atteindre la cible : à ton rythme, puis un peu plus vite */
  options: Array<{ perDay: number; day: number; mine: boolean }>
}

function sumDay(devs: Record<string, DayStat> | undefined) {
  const t = { n: 0, ok: 0, nw: 0, sec: 0 }
  if (!devs) return t
  for (const d of Object.values(devs)) {
    t.n += d.n
    t.ok += d.ok
    t.nw += d.nw
    t.sec += d.sec
  }
  return t
}

/** Construit le résumé. `known` = mots retenus maintenant (computeProgress). */
export function buildRecap(state: AppState, known: number, today: number): Recap {
  const days = new Map<number, { n: number; ok: number; nw: number; sec: number }>()
  for (const [k, devs] of Object.entries(state.daily)) {
    const dn = keyToDay(k)
    if (Number.isFinite(dn) && dn <= today) days.set(dn, sumDay(devs))
  }
  const active = [...days.entries()].filter(([, d]) => d.n > 0 || d.sec > 0).map(([dn]) => dn).sort((a, b) => a - b)
  const first = active[0] ?? today
  const nWeeks = Math.min(16, Math.max(1, Math.floor((today - first) / 7) + 1))

  // relevés « mots retenus » (kw:jour) et mots appris cumulés pour reconstituer le passé
  const kw = new Map<number, number>()
  for (const [k, v] of Object.entries(state.ach)) if (k.startsWith(KW_PREFIX)) kw.set(keyToDay(k.slice(KW_PREFIX.length)), v)
  const learnedUpTo = (end: number) => { let s = 0; for (const [dn, d] of days) if (dn <= end) s += d.nw; return s }
  const learnedNow = learnedUpTo(today)
  const ratio = learnedNow > 0 ? Math.min(1, known / learnedNow) : 0

  const span = (from: number, to: number) => {
    const t = { n: 0, ok: 0, nw: 0, sec: 0, active: 0 }
    for (let dn = from; dn <= to; dn++) {
      const d = days.get(dn)
      if (!d) continue
      t.n += d.n; t.ok += d.ok; t.nw += d.nw; t.sec += d.sec
      if (d.n > 0 || d.sec > 0) t.active++
    }
    return t
  }
  const pct = (t: { n: number; ok: number }) => (t.n >= 5 ? Math.round((t.ok / t.n) * 100) : null)

  const weeks: WeekPoint[] = []
  for (let i = nWeeks - 1; i >= 0; i--) {
    const end = today - 7 * i
    const w = span(end - 6, end)
    let snap: number | undefined
    for (let dn = end - 6; dn <= end; dn++) if (kw.has(dn)) snap = Math.max(snap ?? 0, kw.get(dn)!)
    const k = i === 0 ? known : snap ?? Math.round(learnedUpTo(end) * ratio)
    weeks.push({ end, acc: pct(w), known: k })
  }
  // la courbe des mots ne redescend pas (une reconstitution peut dépasser un relevé réel)
  for (let i = weeks.length - 2; i >= 0; i--) weeks[i].known = Math.min(weeks[i].known, weeks[i + 1].known)

  const firstW = span(first, first + 6)
  const nowW = span(today - 6, today)
  const last14 = span(today - 13, today)
  const pace = Math.round((last14.nw / 14) * 10) / 10
  const total = span(first, today)

  const next = MILESTONES.find((m) => m.id === 'n4ok' && known < m.at) ?? MILESTONES.find((m) => known < m.at && m.at > 0) ?? null
  const options: Recap['options'] = []
  if (next && pace > 0) {
    const rest = next.at - known
    const speeds = [pace, Math.max(Math.ceil(pace * 1.35), Math.ceil(pace) + 2), Math.max(Math.ceil(pace * 1.7), Math.ceil(pace) + 4)]
    speeds.forEach((p, i) => options.push({ perDay: Math.round(p * 10) / 10, day: today + Math.ceil(rest / p), mine: i === 0 }))
  }

  return {
    weeks,
    accNow: pct(nowW),
    accFirst: pct(firstW),
    minsPerDayFirst: firstW.active ? Math.round(firstW.sec / 60 / firstW.active) : 0,
    minsPerDayNow: nowW.active ? Math.round(nowW.sec / 60 / nowW.active) : 0,
    wordsWeekFirst: firstW.nw,
    wordsWeekNow: nowW.nw,
    totalHours: Math.round((total.sec / 3600) * 10) / 10,
    pace,
    known,
    target: next ? { label: next.label, at: next.at } : null,
    options,
  }
}

/** Date courte en français (« 12 févr. »). */
export function shortDate(day: number): string {
  return new Date(day * DAY_MS + 12 * 3600_000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
