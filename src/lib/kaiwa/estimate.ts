// v1.47 — Kioku 会話 : le niveau oral estimé. Après une conversation, un seul appel en arrière-plan relit le texte
// et la note sur 20. La note est rangée avec la séance (memory.sessions), et la barre se recalcule à partir de là.
import { call } from './api'
import { savePage, toPage, type Page } from './carnet'
import { countGoals, doneGoals, numberLines } from './goals'
import { JLPTS, asJlpt, type Jlpt } from './level'
import { loadLocal, saveMemory, type KaiwaMemory, type SessionLog } from './memory'
import { aidOf, type Aid } from './oral'
import type { Snapshot } from './session'
import { isFrench, sameAsSaid } from './struggle'

/** Note d'une conversation : 5 points de 0 à 4 (comprendre, rester en japonais, justesse, tournures, autonomie). */
export interface Evaluation {
  j: Jlpt; s: number[]; n: number; good: string; work: string
  /** v1.53 : phrases lues dans les idées affichées (c sur t), et les points qu'elles ont coûté */
  aid?: { t: number; c: number; lost: number }
}

export const CRITERIA = ['Tu comprends Sora', 'Tu restes en japonais', 'Tes phrases sont justes', 'Tes tournures sont variées', 'Tu te débrouilles sans aide']

/** Il faut assez de phrases pour juger. */
export const MIN_TURNS = 6
/** Une bonne conversation, et ce qu'il en faut pour réussir un niveau. */
export const GOOD = 15
export const NEED_GOOD = 5
export const NEED_SCENES = 3

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
const said = (s: Snapshot) => s.lines.filter((l) => l.who === 'me' && l.text.trim())

/** Compte-t-on cette conversation ? Assez de phrases en japonais, et pas hachée par le réseau. */
export const isCounted = (s: Snapshot) => said(s).filter((l) => JP.test(l.text)).length >= MIN_TURNS && (s.cuts?.length ?? 0) < 2

export interface EvalJob {
  d: number
  j: Jlpt
  body: Record<string, unknown>
  tries: number
  /** v1.47.2 : false = conversation trop courte pour une note, on ne vérifie que les objectifs */
  noted?: boolean
  /** v1.53 : la part de ses phrases qui vient vraiment de lui */
  aid?: Aid
  /** v1.47.2 : de quoi compter les phrases de chaque objectif au retour */
  goals?: { list: string[]; live: number[]; mine: string[]; sure?: boolean }
  /** v1.55 : la page du carnet à remplir avec la même relecture (discussions seulement) */
  page?: { id: string; scene: string }
}

/** Y a-t-il quelque chose à relire ? Une phrase en japonais suffit pour vérifier les objectifs. */
export const isJudged = (s: Snapshot) => said(s).some((l) => JP.test(l.text))

export function evalJob(s: Snapshot, d: number, title: string, goals: string[], page?: { id: string; scene: string; day: string; known: string[] }): EvalJob {
  const errors = s.errors.filter((e) => e.type !== 'naturel' && !sameAsSaid(e)).slice(0, 12).map((e) => ({ said: e.said, correct: e.correct }))
  const { lines, mine } = numberLines(s.lines, page ? 240 : 90)
  return {
    d,
    j: s.jlpt,
    tries: 0,
    noted: isCounted(s),
    aid: aidOf(s.lines),
    goals: { list: goals, live: s.goals, mine, ...(s.goalsSure ? { sure: true } : {}) },
    ...(page ? { page: { id: page.id, scene: page.scene } } : {}),
    body: {
      jlpt: s.jlpt,
      scene: title,
      goals,
      judgeGoals: true,
      lines,
      errors,
      hints: s.allHints?.length ? Math.ceil(s.allHints.length / 3) : 0,
      eased: s.eased ?? 0,
      ...(page ? { carnet: { day: page.day, known: page.known } } : {}),
    },
  }
}

const text = (x: unknown) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 220) : '')
const mark = (x: unknown) => Math.max(0, Math.min(4, Math.round(Number(x) || 0)))

/** La réponse du serveur, vérifiée. null si elle est inutilisable. */
export function toEvaluation(raw: unknown, j: Jlpt, aid?: Aid): Evaluation | null {
  const r = raw as Record<string, unknown> | null
  if (!r || typeof r !== 'object') return null
  const keys = ['understand', 'japanese', 'correct', 'variety', 'autonomy']
  if (!keys.every((k) => Number.isFinite(Number(r[k])) && r[k] !== null && r[k] !== undefined)) return null
  const s = keys.map((k) => mark(r[k]))
  // v1.53 : comprendre Sora compte en entier ; les 16 points de ses phrases suivent la part qui vient de lui
  const speak = s.slice(1).reduce((a, b) => a + b, 0)
  const kept = Math.round(speak * (aid?.own ?? 1))
  return { j, s, n: s[0] + kept, good: text(r.good), work: text(r.work), ...(aid?.c ? { aid: { t: aid.t, c: aid.c, lost: speak - kept } } : {}) }
}

export const evOf = (l: SessionLog): Evaluation | null => {
  const e = l.ev as Evaluation | undefined
  return e && asJlpt(e.j) && typeof e.n === 'number' ? e : null
}

export interface Bar { pct: number; good: number; count: number; ready: boolean }

/** La barre d'un niveau. Elle ne recule jamais : une mauvaise conversation n'ajoute rien, elle n'enlève rien. */
export function barOf(sessions: SessionLog[], j: Jlpt): Bar {
  const evs = sessions.map((l) => ({ l, e: evOf(l) })).filter((x) => x.e?.j === j)
  const good = evs.filter((x) => x.e!.n >= GOOD)
  const mid = evs.filter((x) => x.e!.n >= 10 && x.e!.n < GOOD)
  const ready = good.length >= NEED_GOOD && new Set(good.map((x) => x.l.scene)).size >= NEED_SCENES
  const pct = ready ? 100 : Math.min(95, good.length * 18 + mid.length * 6)
  return { pct, good: good.length, count: evs.length, ready }
}

export type Trend = 'first' | 'up' | 'same' | 'down'
/** Cette conversation comparée à la moyenne des 3 précédentes du même niveau. */
export function trendOf(sessions: SessionLog[], d: number): Trend {
  const cur = sessions.find((l) => l.d === d)
  const e = cur && evOf(cur)
  if (!e) return 'first'
  const before = sessions.filter((l) => l.d < d).map(evOf).filter((x): x is Evaluation => x?.j === e.j).slice(-3)
  if (!before.length) return 'first'
  const diff = e.n - before.reduce((n, x) => n + x.n, 0) / before.length
  return diff >= 1.5 ? 'up' : diff <= -1.5 ? 'down' : 'same'
}

/** L'avis, franc : ce qu'il a demandé (« ça c'est bien, ça c'est nul »). */
export const verdict = (n: number) =>
  n >= 18 ? 'Excellent' : n >= GOOD ? 'Très bien' : n >= 12 ? 'Pas mal' : n >= 9 ? 'Moyen' : n >= 6 ? 'Faible' : 'Raté, on recommence'

const TREND_TEXT: Record<Trend, string> = {
  first: 'Ta première note à ce niveau.',
  up: 'Tu t\'améliores.',
  same: 'Comme d\'habitude, ça ne bouge pas encore.',
  down: 'Moins bien que les dernières fois.',
}
/** Rester à une bonne note n'est pas stagner. */
export const trendText = (t: Trend, n: number) => (t === 'same' && n >= 15 ? 'Toujours aussi bon.' : TREND_TEXT[t])

/** Ce que Sora doit savoir des dernières conversations. */
export const notesFor = (sessions: SessionLog[]) =>
  sessions.map(evOf).filter((e): e is Evaluation => !!e).slice(-3).map((e) => ({ good: e.good, work: e.work }))

/** Le niveau de départ sur un appareil qui n'en a pas encore : celui de la dernière conversation, sinon N5. */
export const lastJlpt = (m: KaiwaMemory): Jlpt => [...m.sessions].reverse().map((l) => asJlpt(l.j)).find(Boolean) ?? 'N5'

/** Les trophées gagnés avec Sora, d'après la conversation et les notes. */
export function soraTrophies(sessions: SessionLog[], s?: Snapshot, scene?: string): string[] {
  const out: string[] = []
  if (s && isCounted(s) && !said(s).some((l) => isFrench(l.text))) out.push('soJa')
  if (s && scene === 'jeux' && s.goals.includes(2)) out.push('soGame')
  else if (sessions.some((l) => l.scene === 'jeux' && l.gl?.ok?.includes(2))) out.push('soGame')
  if (JLPTS.some((j) => barOf(sessions, j).count >= 10)) out.push('so10')
  for (const j of JLPTS) if (barOf(sessions, j).ready) out.push(`so${j}`)
  return out
}

// ───────── La file : une note demandée hors ligne, ou app fermée trop tôt, repart la prochaine fois ─────────
const LS = 'kioku:kaiwa:evals'
const read = (): EvalJob[] => { try { const x = JSON.parse(localStorage.getItem(LS) ?? '[]'); return Array.isArray(x) ? x : [] } catch { return [] } }
const write = (q: EvalJob[]) => { try { localStorage.setItem(LS, JSON.stringify(q.slice(-3))) } catch { /* navigation privée */ } }

/** Les discussions dont la page du carnet arrive avec une note en attente. */
export const pendingPages = () => read().flatMap((q) => (q.page ? [q.page.id] : []))

export const queueEval = (job: EvalJob) => write([...read().filter((q) => q.d !== job.d), job])

let running: Promise<KaiwaMemory | null> | null = null
/** Envoie les notes en attente, l'une après l'autre. Rend la mémoire à jour si au moins une note est arrivée. */
export function flushEvals(ask: (b: Record<string, unknown>) => Promise<unknown> = (b) => call('evaluate', b), keep: (p: Page) => Promise<unknown> = savePage): Promise<KaiwaMemory | null> {
  // une séance finie pendant qu'une note plus ancienne arrive : on enchaîne
  running = (running ?? Promise.resolve(null)).then(async () => {
    let out: KaiwaMemory | null = null
    for (const job of read()) {
      let ev: Evaluation | null = null
      let gl: SessionLog['gl']
      try {
        const raw = await ask(job.body)
        const page = job.page && toPage(raw, job.page.id, job.d, job.page.scene)
        if (page) await keep(page).catch(() => {})
        ev = toEvaluation(raw, job.j, job.aid)
        const n = job.goals && countGoals(raw, job.goals.list, job.goals.mine)
        if (n) gl = { ok: doneGoals(job.goals!.list, job.goals!.live, n, job.goals!.sure), n }
      } catch { /* pas de réseau, limite atteinte… */ }
      const rest = read().filter((q) => q.d !== job.d)
      if (!ev) { write(job.tries >= 2 ? rest : [...rest, { ...job, tries: job.tries + 1 }]); continue }
      write(rest)
      const m = loadLocal()
      if (!m.sessions.some((l) => l.d === job.d)) continue
      out = { ...m, sessions: m.sessions.map((l) => (l.d === job.d ? { ...l, ...(job.noted === false ? {} : { ev: ev! }), ...(gl ? { gl, goals: gl.ok.length } : {}) } : l)) }
      await saveMemory(out)
    }
    return out
  })
  return running
}
