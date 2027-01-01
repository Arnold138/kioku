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
  mode: 'fluide' | 'strict'
  /** v1.47 : niveau choisi, et note de la conversation (estimate.ts). Rangés ici parce qu'une ancienne version garde les séances telles quelles. */
  j?: string
  ev?: { j: string; s: number[]; n: number; good: string; work: string; up?: string; aid?: { t: number; c: number; lost: number } }
  /** v1.47.2 : objectifs revérifiés à la fin (goals.ts) : ceux qui sont réussis, et le nombre de phrases dites pour chacun */
  gl?: { ok: number[]; n: number[] }
  /** v1.51 : discussion libre, quelques phrases qu'il a dites, pour que Sora demande la suite */
  tk?: string[]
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

const JP_RUN = /[\u3041-\u309f\u30a1-\u30ff\u3005\u4e00-\u9fff]+/g
const runs = (t = '') => t.match(JP_RUN) ?? []

/**
 * v1.45.6 : le mot ou la particule précis derrière une faute. « Particule が » et « particule が » → « が » ;
 * « vocabulaire » → le mot japonais cité dans l'explication ; vide si on ne sait vraiment pas de quel mot il s'agit.
 */
export function precisePoint(e: { type?: string; point?: string; correct?: string; correct_kana?: string; explain?: string }): string {
  const p = (e.point ?? '').trim()
  const jp = runs(p)
  if (jp.length) return [...new Set(jp)].join('/')
  if (/poli/i.test(p)) return 'です/ます'
  if (/verbe [êe]tre/i.test(p)) return 'です'
  const good = `${e.correct ?? ''} ${e.correct_kana ?? ''}`
  // v1.78 : l'astuce cite d'autres mots que celui de la faute
  return runs((e.explain ?? '').split('Astuce :')[0]).filter((w) => w.length <= 8 && good.includes(w)).pop() ?? ''
}

/** « に/で » et « で/に » sont le même point. */
const pointId = (p: string) => p.split('/').sort().join('/')
const samePoint = (e: ErrStat, p: string) => { const q = precisePoint({ point: e.point }); return !!q && pointId(q) === pointId(p) }

/**
 * Les points faibles du moment : les plus fréquents des 21 derniers jours, pas encore réussis 3 fois de suite.
 * v1.45.6 : les doublons sont regroupés et les vieilles fautes sans mot précis sont ignorées (elles restent dans la mémoire).
 */
export function frequentErrors(m: KaiwaMemory, now: number, max = 3): ErrStat[] {
  const by = new Map<string, ErrStat>()
  for (const e of Object.values(m.errs)) {
    if (e.type === 'naturel') continue
    const point = precisePoint({ point: e.point })
    if (!point) continue
    const id = pointId(point)
    const cur = by.get(id)
    const last = !cur || e.last > cur.last ? e : cur
    by.set(id, cur ? { ...last, point: cur.point, n: cur.n + e.n } : { ...e, point })
  }
  return [...by.values()]
    .filter((e) => e.ok < 3 && now - e.last < 21 * 86400_000)
    .sort((a, b) => b.n - a.n || b.last - a.last)
    .slice(0, max)
}

export function addError(m: KaiwaMemory, e: { type: string; point: string; correct?: string; correct_kana?: string; explain?: string }, now: number): KaiwaMemory {
  const point = precisePoint(e)
  if (!point) return m
  const found = Object.entries(m.errs).find(([, x]) => x.type === e.type && samePoint(x, point))
  const k = found?.[0] ?? errKey(e.type, point)
  const cur = found?.[1]
  const next: ErrStat = cur
    ? { ...cur, n: cur.n + 1, ok: 0, last: now, ex: e.correct || cur.ex }
    : { type: e.type, point, n: 1, ok: 0, last: now, ex: e.correct }
  return { ...m, errs: { ...m.errs, [k]: next } }
}

/** Il a réussi un point : toutes les fautes sur ce point avancent (même point, n'importe quel type). */
export function addSuccess(m: KaiwaMemory, point: string, now: number): KaiwaMemory {
  const p = precisePoint({ point })
  if (!p) return m
  const all = Object.entries(m.errs)
  let hits = all.filter(([, e]) => samePoint(e, p))
  // à défaut, un point proche (jamais pour une particule seule : « が » n'est pas « が見えます »)
  if (!hits.length) hits = all.filter(([, e]) => { const q = precisePoint({ point: e.point }); return q.length > 1 && p.length > 1 && (q.includes(p) || p.includes(q)) }).slice(0, 1)
  if (!hits.length) return m
  const errs = { ...m.errs }
  for (const [k, e] of hits) errs[k] = { ...e, ok: e.ok + 1, last: Math.max(e.last, now - 1) }
  return { ...m, errs }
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
