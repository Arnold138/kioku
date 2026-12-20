// v1.36 — Kioku 会話 : la mémoire du tuteur (table Supabase « kaiwa_memory », à part de ta progression).
// Une copie locale est gardée sur le téléphone pour démarrer vite ; la plus récente gagne.
import { supabaseClient } from '../sync'

export interface ErrStat {
  type: string
  point: string
  /** nombre d'erreurs */
  n: number
  /** réussites d'affilée depuis la dernière erreur (3 → maîtrisé) */
  ok: number
  /** dernière fois (ms) */
  last: number
  /** un exemple de phrase correcte */
  ex?: string
}

export interface SessionLog {
  d: number
  scene: string
  sec: number
  turns: number
  errors: number
  goals: number
  level: number
  mode: 'fluide' | 'strict' | 'ecrit'
}

export interface KaiwaMemory {
  v: 1
  t: number
  level?: number
  reps: Record<string, number>
  errs: Record<string, ErrStat>
  facts: string[]
  sessions: SessionLog[]
}

export const emptyMemory = (): KaiwaMemory => ({ v: 1, t: 0, reps: {}, errs: {}, facts: [], sessions: [] })

const LS = 'kioku:kaiwa:mem'

export function sanitizeMemory(x: unknown): KaiwaMemory {
  const m = emptyMemory()
  if (!x || typeof x !== 'object') return m
  const o = x as Partial<KaiwaMemory>
  m.t = typeof o.t === 'number' ? o.t : 0
  if (typeof o.level === 'number') m.level = o.level
  if (o.reps && typeof o.reps === 'object') for (const [k, v] of Object.entries(o.reps)) if (typeof v === 'number') m.reps[k] = v
  if (o.errs && typeof o.errs === 'object') for (const [k, v] of Object.entries(o.errs)) if (v && typeof v === 'object' && typeof (v as ErrStat).n === 'number') m.errs[k] = v as ErrStat
  if (Array.isArray(o.facts)) m.facts = o.facts.filter((f) => typeof f === 'string').slice(-40)
  if (Array.isArray(o.sessions)) m.sessions = o.sessions.filter((s) => s && typeof s === 'object').slice(-80)
  return m
}

export const errKey = (type: string, point: string) => `${type.trim().toLowerCase()}:${point.trim()}`

/** Les points faibles du moment : les plus fréquents des 21 derniers jours, pas encore réussis 3 fois de suite. */
export function frequentErrors(m: KaiwaMemory, now: number, max = 3): ErrStat[] {
  return Object.values(m.errs)
    .filter((e) => e.type !== 'naturel' && e.ok < 3 && now - e.last < 21 * 86400_000)
    .sort((a, b) => b.n - a.n || b.last - a.last)
    .slice(0, max)
}

export function addError(m: KaiwaMemory, e: { type: string; point: string; correct?: string }, now: number): KaiwaMemory {
  const k = errKey(e.type, e.point)
  const cur = m.errs[k]
  const next: ErrStat = cur
    ? { ...cur, n: cur.n + 1, ok: 0, last: now, ex: e.correct || cur.ex }
    : { type: e.type, point: e.point, n: 1, ok: 0, last: now, ex: e.correct }
  return { ...m, errs: { ...m.errs, [k]: next } }
}

/** Il a réussi un point : on cherche l'erreur correspondante (même point, n'importe quel type). */
export function addSuccess(m: KaiwaMemory, point: string, now: number): KaiwaMemory {
  const p = point.trim()
  const hit = Object.entries(m.errs).find(([, e]) => e.point === p || e.point.includes(p) || p.includes(e.point))
  if (!hit) return m
  const [k, e] = hit
  return { ...m, errs: { ...m.errs, [k]: { ...e, ok: e.ok + 1, last: Math.max(e.last, now - 1) } } }
}

export function addFact(m: KaiwaMemory, fact: string): KaiwaMemory {
  const f = fact.trim()
  if (!f || m.facts.some((x) => x.toLowerCase() === f.toLowerCase())) return m
  return { ...m, facts: [...m.facts, f].slice(-40) }
}

export function endSession(m: KaiwaMemory, log: SessionLog, countRep: boolean): KaiwaMemory {
  const reps = countRep ? { ...m.reps, [log.scene]: (m.reps[log.scene] ?? 0) + 1 } : m.reps
  return { ...m, reps, level: log.level, sessions: [...m.sessions, log].slice(-80), t: log.d }
}

// ───────── Lecture / écriture ─────────
export function loadLocal(): KaiwaMemory {
  try {
    return sanitizeMemory(JSON.parse(localStorage.getItem(LS) ?? 'null'))
  } catch {
    return emptyMemory()
  }
}

function saveLocal(m: KaiwaMemory) {
  try { localStorage.setItem(LS, JSON.stringify(m)) } catch { /* navigation privée */ }
}

export async function loadMemory(): Promise<KaiwaMemory> {
  const local = loadLocal()
  const sb = supabaseClient()
  if (!sb) return local
  try {
    const { data: s } = await sb.auth.getSession()
    const uid = s.session?.user.id
    if (!uid) return local
    const { data } = await sb.from('kaiwa_memory').select('data').eq('user_id', uid).maybeSingle()
    const remote = sanitizeMemory(data?.data)
    const best = remote.t > local.t ? remote : local
    saveLocal(best)
    return best
  } catch {
    return local
  }
}

export async function saveMemory(m: KaiwaMemory): Promise<void> {
  const next = { ...m, t: Math.max(m.t, Date.now()) }
  saveLocal(next)
  const sb = supabaseClient()
  if (!sb) return
  try {
    const { data: s } = await sb.auth.getSession()
    const uid = s.session?.user.id
    if (!uid) return
    await sb.from('kaiwa_memory').upsert({ user_id: uid, data: next, updated_at: new Date().toISOString() })
  } catch {
    /* hors ligne : la copie locale suffit, elle repartira la prochaine fois */
  }
}
