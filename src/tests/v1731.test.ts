import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { deniesFault, saidRight } from '../lib/kaiwa/struggle'
import { errorOf } from '../lib/talks'
import { errorsToCards } from '../lib/kaiwa/result'
import { toLogText } from '../lib/kaiwa/log'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, calls: [] as string[], hints: [] as unknown[], played: 0, stopped: 0,
}))
vi.mock('../lib/kaiwa/api', () => ({
  KaiwaError: class extends Error { constructor(m: string, public kind = 'other') { super(m) } },
  reportUsage: async () => ({}),
  call: async (action: string) => {
    h.calls.push(action)
    if (action === 'token') return { wsUrl: 'ws://x', model: 'gemini-test', setup: {}, maxSec: 840 }
    if (action === 'hints') return { hints: h.hints }
    if (action !== 'check') return {}
    const r = h.check
    await new Promise((ok) => setTimeout(ok, h.wait))
    return r
  },
}))
vi.mock('../lib/kaiwa/audio', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/audio')>()),
  newAudioContext: () => ({ state: 'running', resume: async () => {} }),
  openMic: async (cb: (pcm: ArrayBuffer, peak: number) => void) => { h.mic = cb; return { stop() {} } },
  Player: class { speed = 1; playing = false; unlock = async () => {}; push() { h.played++ } flush() {} stop() { h.stopped++ } close() {} level() { return 0 } },
}))
import { KaiwaSession, type Snapshot } from '../lib/kaiwa/session'

class FakeWs {
  static OPEN = 1
  static last: FakeWs
  readyState = 0
  bufferedAmount = 0
  sent: string[] = []
  onopen?: () => void
  onmessage?: (e: { data: string }) => void
  constructor() {
    FakeWs.last = this
    setTimeout(() => { this.readyState = 1; this.onopen?.(); this.say({ setupComplete: {} }) }, 5)
  }
  send(s: string) { this.sent.push(s) }
  close() { this.readyState = 3 }
  say(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }) }
}
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const ws = () => FakeWs.last
const content = (c: object) => ws().say({ serverContent: c })
const audio = { modelTurn: { parts: [{ inlineData: { data: 'AAAA', mimeType: 'audio/pcm;rate=24000' } }] } }
const sent = (t: string) => ws().sent.filter((x) => x.includes(t)).length

let snap: Snapshot
async function open(ask = '山で何をしましたか？') {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 3, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x } } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  content({ outputTranscription: { text: ask }, turnComplete: true })
  return s
}
const speak = async (heard?: string) => {
  for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
  if (heard) content({ inputTranscription: { text: heard } })
  for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
}
const EXPLAIN = "Attends, je t'arrête une seconde. Il faut dire : 「早い電車に乗りたいです。」."
const wrong = { lang: 'ja', verdict: 'big', type: 'vocabulaire', point: '電車', said: '運転', heard: '早い運転に乗りたいです', correct: '早い電車に乗りたいです。', correct_kana: 'はやいでんしゃにのりたいです。', fr: 'Je veux prendre un train rapide.' } as const
const ctx = { id: 'a', at: 0, scene: 'libre', title: 'Libre', rep: 1, mode: 'fluide', version: '1.73.1' } as const
/** Sora explique la faute en français, jusqu'au bout. */
const explains = async (text = EXPLAIN) => { content({ ...audio, outputTranscription: { text }, turnComplete: true }); await go(1500) }

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.check = null; h.calls = [] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.73.1 — « je n’ai pas dit ça »', () => {
  it('reconnaît qu’il conteste la faute, pas autre chose', () => {
    for (const t of ['Je n\'ai pas dit ça. J\'ai dit autre chose.', 'J\'ai pas utilisé ce mot. Je pense que tu m\'as mal entendu.', 'Non non, je n’ai pas dit ça.', 'Tu as mal entendu', 'Tu as dû mal entendre.', 'Je pense que ça a pas écouté correctement le micro.', 'そんなこと言ってないよ']) expect([t, deniesFault(t)]).toEqual([t, true])
    for (const t of ['Attends, j\'ai pas entendu ce que tu as dit.', 'Je voulais dire que je suis fatigué.', 'Ce n\'est pas ce que je voulais dire.', 'Comment on dit « je n\'ai pas dit ça » ?', 'Je n\'ai pas dit correctement la phrase ?', 'J\'ai pas compris.', 'J\'ai pas dit', 'Tu as entendu ?', 'もう一度言ってください。', '早い電車に乗りたいです。', '']) expect([t, deniesFault(t)]).toEqual([t, false])
  })
  it('la faute quitte le bilan et les cartes, et le journal garde une trace', async () => {
    h.check = wrong
    const s = await open('どの電車に乗りますか？')
    await speak('早い うんてんに')
    await go(300)
    expect(snap.errors).toHaveLength(1)
    expect(snap.card).toBeTruthy()
    await explains()
    h.check = null
    await speak('J\'ai pas utilisé ce mot, tu m\'as mal entendu.')
    expect(snap.errors).toHaveLength(0)
    expect(snap.card).toBeUndefined()
    expect(errorsToCards(snap.errors, {})).toHaveLength(0)
    await s.stop()
    const log = toLogText(ctx, snap)
    expect(log).toContain('faute retirée, il ne l’a pas dit : 早い運転に乗りたいです')
    expect(log.split('\n').map(errorOf).filter(Boolean)).toHaveLength(0)
  })
  it('sans contestation, la faute reste, même s’il redit ensuite la bonne phrase', async () => {
    h.check = wrong
    const s = await open('どの電車に乗りますか？')
    await speak('早い うんてんに 乗りたいです')
    await go(300)
    await explains()
    h.check = { lang: 'ja', verdict: 'ok', heard: '早い電車に乗りたいです' }
    await speak('早い電車に乗りたいです。')
    await go(500)
    await s.stop()
    expect(snap.errors).toHaveLength(1)
    expect(snap.undone).toBeUndefined()
  })
  it('contestée bien plus tard : elle reste', async () => {
    h.check = wrong
    const s = await open('どの電車に乗りますか？')
    await speak('早い うんてんに 乗りたいです')
    await go(300)
    await explains()
    s.done()
    h.check = { lang: 'ja', verdict: 'ok' }
    for (let i = 0; i < 5; i++) { await speak('はい、そうです。'); content({ ...audio, outputTranscription: { text: 'いいですね。' }, turnComplete: true }); await go(1500) }
    await go(60_000)
    await speak('Mon ami, je n\'ai pas dit ça hier.')
    expect(snap.errors).toHaveLength(1)
    await s.stop()
  })
})

describe('v1.73.1 — le tri de la fin', () => {
  it('la transcription finit d’arriver après la pause : il avait dit la bonne phrase', async () => {
    h.check = wrong
    const s = await open('どの電車に乗りますか？')
    await speak('早い ')
    await go(300)
    expect(sent('MODE EXPLICATION. Arnold vient de faire')).toBe(1) // Sora s'arrête comme avant
    content({ inputTranscription: { text: '電車 に 乗り たい です 。' } })
    await explains()
    expect(snap.errors).toHaveLength(1)
    await s.stop()
    expect(snap.errors).toHaveLength(0)
    expect(snap.undone?.[0]).toContain('mal entendu')
  })
  it('une vraie faute reste : reprise tout seul, question en français, deux nombres', () => {
    expect(saidRight(wrong, '早い電車に乗りたいです。')).toBe(true)
    expect(saidRight(wrong, '早い運転に、早い電車に乗りたいです。')).toBe(false)
    expect(saidRight(wrong, '早い運転に乗りたいです。Pourquoi c\'est pas bon ?')).toBe(false)
    expect(saidRight({ ...wrong, said: '10時で', correct: '10時に起きます。' }, '10時で起きます。11時に寝ます。')).toBe(false)
    expect(saidRight({ ...wrong, correct: '' }, '早い')).toBe(false)
  })
  it('une faute de prononciation ne part jamais au tri', async () => {
    h.check = { ...wrong, type: 'prononciation' }
    const s = await open('どの電車に乗りますか？')
    await speak('早い電車に乗りたいです。')
    await go(300)
    await s.stop()
    expect(snap.errors).toHaveLength(1)
  })
})

describe('v1.73.1 — la sauvegarde', () => {
  it('version, copie, ancienne sauvegarde et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP731)) safeSet(LS_BACKUP731, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP731\) \?\? safeGet\(LS_BACKUP73\)/)
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'pn:porte:1': 5 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['pn:porte:1']).toBe(5)
    expect(mergeStates(emptyState(), old).ach['pn:porte:1']).toBe(5)
  })
})
