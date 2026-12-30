// v1.63 — Trajet sans réseau : Arnold parle, Kioku garde sa voix sur le téléphone, et Sora corrige quand le réseau revient.
import { kv } from '../talks'
import { call, KaiwaError } from './api'
import { toBase64, toWav } from './audio'
import { CarEar } from './carear'
import type { DrillCard } from './car'
import { bare, broken, sameAsSaid, type CheckResult } from './struggle'

export interface Take extends DrillCard {
  id: string
  at: number
  /** sa voix (WAV), effacée dès que la phrase est corrigée */
  wav?: ArrayBuffer
  tries?: number
  /** absent = pas encore corrigée ; « rien » = on n'entend pas de japonais */
  verdict?: 'juste' | 'faute' | 'rien'
  heard?: string
  correct?: string
  explain?: string
  /** Sora lui en a déjà parlé pendant le trajet, ou il a vu la liste */
  told?: boolean
}

const KEY = 'trajet:'
/** une phrase ≈ 150 Ko : 60 au plus attendent (environ 10 Mo), et les 40 dernières corrigées restent à lire */
const MAX_WAIT = 60
const MAX_DONE = 40
const MAX_TRIES = 3

/** Rien ici n'est la progression : une base à part, et une erreur ne fait jamais tomber le trajet. */
export async function loadTakes(): Promise<Take[]> {
  try {
    const all = await kv<Take[]>('readonly', (s) => s.getAll(IDBKeyRange.bound(KEY, `${KEY}\uffff`)))
    return all.sort((a, b) => a.at - b.at)
  } catch { return [] }
}
const put = (t: Take) => kv('readwrite', (s) => s.put(t, KEY + t.id))
const drop = (t: Take) => kv('readwrite', (s) => s.delete(KEY + t.id))

export async function keepTake(card: DrillCard, chunks: ArrayBuffer[], at = Date.now()): Promise<boolean> {
  try {
    await put({ id: `${at}-${Math.random().toString(36).slice(2, 7)}`, at, jp: card.jp, kana: card.kana, fr: card.fr, wav: toWav(chunks) })
    const all = await loadTakes()
    const wait = all.filter((t) => !t.verdict)
    const done = all.filter((t) => t.verdict)
    for (const t of [...wait.slice(0, -MAX_WAIT), ...done.slice(0, -MAX_DONE)]) await drop(t)
    return true
  } catch { return false }
}

/** Ce que le correcteur a répondu, en trois cas. */
export function judge(c: CheckResult, card: DrillCard): Pick<Take, 'verdict' | 'heard' | 'correct' | 'explain'> {
  const heard = c.heard?.trim() ?? ''
  if (!heard || c.lang !== 'ja' || (c.verdict === 'big' && broken(c))) return { verdict: 'rien' }
  const good = c.verdict !== 'big' || !c.correct || sameAsSaid(c) || bare(heard) === bare(card.jp)
  return good ? { verdict: 'juste', heard } : { verdict: 'faute', heard, correct: c.correct, explain: c.explain }
}

export const askOf = (c: DrillCard) => `Dis en japonais : « ${c.fr} » (une bonne réponse, parmi d'autres : ${c.jp})`

let running: Promise<void> | null = null
/** Fait corriger ce qui attend, 2 phrases à la fois. S'arrête sans rien perdre si le réseau repart. */
export function correctTakes(jlpt: string, level: number): Promise<void> {
  running ??= run(jlpt, level).catch(() => {}).finally(() => { running = null })
  return running
}

async function run(jlpt: string, level: number) {
  const todo = (await loadTakes()).filter((t) => !t.verdict).reverse() // les dernières d'abord : il s'en souvient
  let stop = false
  const worker = async () => {
    while (!stop && todo.length) {
      const t = todo.shift()!
      if (!t.wav) { await drop(t); continue }
      try {
        const c = await call<CheckResult>('check', { audio: toBase64(t.wav), mime: 'audio/wav', heard: '', sora: askOf(t), level, jlpt })
        await put({ ...t, ...judge(c, t), wav: undefined })
      } catch (e) {
        // réseau reparti, limite de Google ou connexion au compte : tout reste en attente
        if (!(e instanceof KaiwaError) || e.kind !== 'other') { stop = true; return }
        const tries = (t.tries ?? 0) + 1
        await put(tries >= MAX_TRIES ? { ...t, wav: undefined, tries, verdict: 'rien' } : { ...t, tries })
      }
    }
  }
  await Promise.all([worker(), worker()])
}

export async function markTold(ts: Take[]) {
  for (const t of ts) await put({ ...t, told: true }).catch(() => {})
}

/** Ce que Sora dit au retour du réseau : 2 fautes au plus, le reste est dans la liste de l'écran Sora. */
export function tripNote(ts: Take[]): string {
  const heard = ts.filter((t) => t.verdict === 'juste' || t.verdict === 'faute')
  if (!heard.length) return ''
  const bad = heard.filter((t) => t.verdict === 'faute').slice(-2)
  const n = heard.length
  const head = `Pendant la coupure, Arnold s'est entraîné seul : ${n} phrase${n > 1 ? 's' : ''}, dont ${n - heard.filter((t) => t.verdict === 'faute').length} juste${n > 1 ? 's' : ''}. Dis-le-lui en français, en une phrase.`
  if (!bad.length) return head
  return `${head} Puis reprends en français, une par une et en peu de mots :\n${bad.map((t) => `- Il a dit 「${t.heard}」. Il faut dire 「${t.correct}」. ${t.explain ?? ''}`).join('\n')}\n`
}

export interface AnswerIo {
  /** branche ou débranche le micro */
  mic: (cb: ((pcm: ArrayBuffer) => void) | null) => void
  on: () => boolean
}

/** Sa réponse : on attend qu'il commence (`wait` ms au plus), puis qu'il ait fini. null = il n'a rien dit. */
export function hearAnswer(ear: CarEar, io: AnswerIo, wait: number): Promise<ArrayBuffer[] | null> {
  return new Promise((ok) => {
    let got: ArrayBuffer[] | null = null
    const t0 = Date.now()
    const end = (r: ArrayBuffer[] | null) => { clearInterval(timer); io.mic(null); ok(r) }
    const timer = setInterval(() => {
      // 25 s : le micro s'est arrêté au milieu d'une phrase (appel, GPS)
      if (!io.on() || (!got && Date.now() - t0 > wait) || Date.now() - t0 > 25_000) end(null)
    }, 200)
    ear.reset()
    io.mic((pcm) => {
      const e = ear.feed(pcm)
      if (!e) return
      if (e.type === 'start') { got = [...e.chunks]; return }
      if (!got) return
      got.push(pcm)
      if (e.type === 'end') end(got)
    })
  })
}
