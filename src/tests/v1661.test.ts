import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { doubtful, speaksFrench, type CheckResult } from '../lib/kaiwa/struggle'
import { buildPrompt, FRENCH, helpNote } from '../lib/kaiwa/prompt'
import { ALL_SCENES } from '../lib/kaiwa/scenes'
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
async function open(p: object = {}) {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 3, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x }, ...p } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  content({ outputTranscription: { text: '山で何をしましたか？' }, turnComplete: true })
  return s
}
const speak = async (heard?: string) => {
  for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
  if (heard) content({ inputTranscription: { text: heard } })
  for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
}
const HELP = 'question EN FRANÇAIS'
const FIX = 'MODE EXPLICATION. Arnold vient de faire'
const big = { lang: 'ja', verdict: 'big', type: 'particule', point: 'で', said: '山は', correct: '山で仕事をしました。' } as const

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.check = null; h.calls = [] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.66.1 — une question en français, une réponse en français', () => {
  it('transcription arrivée après le départ du correcteur : Sora reprend en français', async () => {
    h.wait = 3000
    const s = await open()
    await speak()
    content({ ...audio, outputTranscription: { text: '「経験」と言いますよ。' } })
    content({ inputTranscription: { text: 'Comment dit expérience de travail ?' } })
    await go(1000)
    expect(sent(HELP)).toBe(1)
    expect(sent('expérience de travail')).toBe(1)
    expect(snap.explaining).toBe(true)
    expect(toLogText({ id: 'a', at: 0, scene: 'libre', title: 'Libre', rep: 1, mode: 'fluide', version: '1.66.1' }, snap)).toContain('questions en français : 1 · reprises car Sora répondait en japonais : 1')
    await s.stop()
  })
  it('Sora a déjà fini sa réponse en japonais : elle la reprend aussi', async () => {
    h.wait = 5000
    const s = await open()
    await speak()
    content({ ...audio, outputTranscription: { text: '「経験」と言いますよ。' } })
    content({ inputTranscription: { text: 'Comment on dit expérience ?' } })
    content({ turnComplete: true })
    await go(800)
    expect(sent(HELP)).toBe(1)
    await go(6000)
    expect(sent(HELP)).toBe(1)
    await s.stop()
  })
  it('elle répond déjà en français : on la laisse finir', async () => {
    h.wait = 3000
    const s = await open()
    await speak()
    content({ ...audio, outputTranscription: { text: 'Pour dire ça, tu dis : 「経験」.' } })
    content({ inputTranscription: { text: 'Comment on dit expérience ?' } })
    await go(1000)
    expect(sent(HELP)).toBe(0)
    expect(snap.explaining).toBe(true)
    content({ turnComplete: true })
    await go(4000)
    expect(sent(HELP)).toBe(0)
    await s.stop()
  })
  it('question transcrite de travers, comprise par le correcteur', async () => {
    h.check = { lang: 'fr', verdict: 'ok', heard: 'Parce que je voulais dire autre chose', fr: '' }
    const s = await open()
    await speak('パスク、ジュブレ')
    await go(200)
    expect(sent(HELP)).toBe(1)
    expect(sent('autre chose')).toBe(1)
    await s.stop()
  })
  it('une réponse en japonais ne déclenche rien', async () => {
    h.check = { lang: 'ja', verdict: 'ok', heard: '山で仕事をしました。', fr: 'x' }
    const s = await open()
    await speak('山で仕事をしました。')
    content({ ...audio, outputTranscription: { text: 'そうですか。' } })
    content({ turnComplete: true })
    await go(2000)
    expect(sent(HELP) + sent(FIX)).toBe(0)
    await s.stop()
  })
})

describe('v1.66.1 — les corrections à côté', () => {
  it('une vraie faute est toujours reprise', async () => {
    h.check = { ...big, heard: '山は仕事しました' }
    const s = await open()
    await speak('山は仕事しました')
    await go(200)
    expect(sent(FIX)).toBe(1)
    await s.stop()
  })
  it('la transcription arrive juste après le verdict : reprise quand même', async () => {
    h.check = { ...big, heard: '山は仕事しました' }
    const s = await open()
    await speak()
    content({ inputTranscription: { text: '山は仕事しました' } })
    await go(1200)
    expect(sent(FIX)).toBe(1)
    await s.stop()
  })
  it('aucune parole transcrite : Sora ne corrige pas une phrase inventée', async () => {
    h.check = { ...big, heard: 'なにこします' }
    const s = await open()
    await speak()
    await go(3000)
    expect(sent(FIX)).toBe(0)
    expect(snap.errors).toHaveLength(0)
    await s.stop()
  })
  it('correction en retard pendant sa question en français : elle ne coupe pas la réponse', async () => {
    h.wait = 6000
    h.check = { ...big, heard: '山は仕事しました' }
    const s = await open()
    await speak('山は仕事しました')
    content({ ...audio, outputTranscription: { text: 'そうですか。' } })
    content({ turnComplete: true })
    content({ inputTranscription: { text: 'Comment on dit valise ?' } })
    await go(7000)
    expect(sent(FIX)).toBe(0)
    expect(snap.errors).toHaveLength(1)
    await s.stop()
  })
  it('doubtful : ce qui a été mal entendu', () => {
    const c = (type: string, correct: string): CheckResult => ({ lang: 'ja', verdict: 'big', type, correct })
    expect(doubtful(c('conjugaison', '疲れます。はい。'), 'はい、疲れます。')).toBe(true)
    expect(doubtful(c('vocabulaire', '10時に起きます。'), '11時に起きます。')).toBe(true)
    expect(doubtful(c('prononciation', '１０時に起きます。'), '11時に起きます。')).toBe(true)
    expect(doubtful(c('particule', '毎日日本語を勉強します。'), '日本語を毎日勉強します。')).toBe(true)
    expect(doubtful(c('particule', '読むのが大変です。'), 'Comment on dit lire ?')).toBe(true)
    expect(doubtful(c('particule', '読むのが大変です。'), '読むが大変です。')).toBe(false)
    expect(doubtful(c('conjugaison', '行きました。'), '行きます。')).toBe(false)
    expect(doubtful(c('prononciation', 'おばあさんです。'), 'おばあさんです。')).toBe(false)
  })
  it('speaksFrench ignore les exemples entre guillemets', () => {
    expect(speaksFrench('Tu peux dire : 「経験」. Répète.')).toBe(true)
    expect(speaksFrench('「経験」と言いますよ。')).toBe(false)
    expect(speaksFrench('「経験')).toBe(false)
  })
})

describe('v1.66.1 — le prompt', () => {
  it('la règle ouvre et ferme le prompt, dans toutes les séances', () => {
    for (const scene of ALL_SCENES) {
      const p = buildPrompt({ scene, rep: 1, level: 3, jlpt: 'N4', nbWords: 10, known: ['山'], targets: [], errors: [], facts: [], mode: 'fluide', now: Date.UTC(2026, 11, 29) })
      expect(p.split(FRENCH)).toHaveLength(3)
      expect(p).not.toContain("tu l'expliques en japonais")
    }
  })
  it('la réponse à une question sait donner la phrase par morceaux', () => {
    expect(helpNote(undefined, { question: 'par morceaux' })).toContain('un seul morceau à la fois')
  })
})

describe('v1.66.1 — la sauvegarde', () => {
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.66.1'")
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP661\) \?\? safeGet\(LS_BACKUP66\)/)
  })
  it('ancienne sauvegarde et fusion entre appareils : rien ne change', () => {
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'an:1': 5 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['an:1']).toBe(5)
    expect(mergeStates(emptyState(), old).ach['an:1']).toBe(5)
  })
})
