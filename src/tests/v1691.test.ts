import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { broken, doubtful, repeatsModel, type CheckResult } from '../lib/kaiwa/struggle'
import { judge } from '../lib/kaiwa/trip'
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
const FIX = 'MODE EXPLICATION. Arnold vient de faire'
const TAUGHT = 'なるほど！「元気から」ではなくて、正しくは「元気になるからです」。言ってみてください。「元気になるからです」。'
const big = { lang: 'ja', verdict: 'big', type: 'conjugaison', point: 'から', said: 'から' } as const

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.check = null; h.calls = [] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.69.1 — la phrase que Sora vient de donner', () => {
  it('répétée telle quelle : elle n’est pas recorrigée', async () => {
    h.wait = 1500
    h.check = { ...big, heard: '元気になるからです', correct: '元気になりますからです。' }
    const s = await open(TAUGHT)
    await speak('元気になるからです。')
    content({ ...audio, outputTranscription: { text: 'バッチリです！' }, turnComplete: true })
    await go(3000)
    expect(sent(FIX)).toBe(0)
    expect(snap.errors).toHaveLength(0)
    expect(toLogText({ id: 'a', at: 0, scene: 'libre', title: 'Libre', rep: 1, mode: 'fluide', version: '1.69.1' }, snap)).toContain('corrections écartées (mal entendues ou trop tard) : 1')
    await s.stop()
  })
  it('répétée avec une faute : elle est reprise', async () => {
    h.check = { ...big, heard: '元気になるです', correct: '元気になるからです。' }
    const s = await open(TAUGHT)
    await speak('元気になるです。')
    await go(300)
    expect(sent(FIX)).toBe(1)
    await s.stop()
  })
  it('repeatsModel : seulement la dernière phrase entre guillemets, entière', () => {
    expect(repeatsModel('元気になるからです。', TAUGHT)).toBe(true)
    expect(repeatsModel('元気から', TAUGHT)).toBe(false)
    expect(repeatsModel('はい', '「はい」')).toBe(false)
    expect(repeatsModel('山に行きます', '山に行きますか？')).toBe(false)
    expect(repeatsModel('', TAUGHT)).toBe(false)
  })
  it('une prononciation ratée reste corrigée, même si Google a écrit le bon mot', () => {
    const c: CheckResult = { lang: 'ja', verdict: 'big', type: 'prononciation', heard: 'おばさんです', correct: 'おばあさんですよ。' }
    expect(doubtful(c, 'おばあさんです', '「おばあさんです」')).toBe(false)
  })
})

describe('v1.69.1 — une correction abîmée', () => {
  const junk = '元気asuperior_error_correction_skip'
  it('Sora ne la lit pas, et elle ne va pas au bilan', async () => {
    h.check = { ...big, heard: '元気から', correct: junk }
    const s = await open()
    await speak('元気から。')
    await go(300)
    expect(sent(FIX)).toBe(0)
    expect(snap.errors).toHaveLength(0)
    await s.stop()
  })
  it('même pour une simple remarque (« naturel »)', async () => {
    h.check = { ...big, verdict: 'small', heard: '元気から', correct: junk }
    const s = await open()
    await speak('元気から。')
    await go(300)
    expect(snap.errors).toHaveLength(0)
    await s.stop()
  })
  it('broken : du code ou aucun japonais, jamais un vrai nom', () => {
    const c = (correct: string): CheckResult => ({ lang: 'ja', verdict: 'big', correct })
    expect(broken(c(junk))).toBe(true)
    expect(broken(c('mondai desu'))).toBe(true)
    expect(broken(c('元気です"}'))).toBe(true)
    for (const ok of ['SuicaでPASMOをチャージします。', 'Netflixで見ました。', 'Wi-Fiはありますか？', 'Tシャツを3枚ください。', '元気になるからです。']) expect(broken(c(ok))).toBe(false)
    // une question en français, ou une phrase juste : rien à jeter
    expect(broken({ lang: 'fr', verdict: 'ok', correct: 'Comment on dit gare ?' })).toBe(false)
    expect(broken({ lang: 'ja', verdict: 'ok', correct: 'OK' })).toBe(false)
  })
  it('en voiture, sans réseau : pas de fausse phrase dans la liste', () => {
    const card = { jp: '元気です。', kana: 'げんきです。', fr: 'Je vais bien.' } as Parameters<typeof judge>[1]
    expect(judge({ ...big, heard: '元気から', correct: junk }, card).verdict).toBe('rien')
    expect(judge({ ...big, heard: '元気から', correct: '元気だからです。' }, card).verdict).toBe('faute')
  })
})

describe('v1.69.1 — la sauvegarde', () => {
  it('version, copie, ancienne sauvegarde et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP691)) safeSet(LS_BACKUP691, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP691\) \?\? safeGet\(LS_BACKUP69\)/)
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'pn:porte:1': 5 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['pn:porte:1']).toBe(5)
    expect(mergeStates(emptyState(), old).ach['pn:porte:1']).toBe(5)
  })
})
