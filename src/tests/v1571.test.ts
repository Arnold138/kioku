import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import home from '../components/Home.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { BARGE, ECHO_TAIL, EchoGuard, isEcho } from '../lib/kaiwa/echo'
import { toLogText } from '../lib/kaiwa/log'
import { emptyState, mergeStates, sanitize } from '../lib/state'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, calls: [] as string[], hints: [] as unknown[], playing: false,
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
  Player: class { speed = 1; get playing() { return h.playing } unlock = async () => {}; push() {} flush() {} stop() { h.playing = false } close() {} level() { return 0 } },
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

const Q = '毎朝の運転は大変ですか?'
const pcm = (v: number) => new Int16Array(1600).fill(v).buffer
/** les morceaux d'audio partis vers Google : vrai son, ou silence */
const sounds = (from = 0) => ws().sent.slice(from).filter((x) => x.includes('"audio":{')).map((x) => !/"data":"A+=*"/.test(x))
async function open() {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 3, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x } } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  // Google envoie la réplique d'un coup : son tour est « fini » alors que la voix de Sora joue encore
  h.playing = true
  content({ ...audio, outputTranscription: { text: Q } })
  content({ turnComplete: true })
  return s
}
const mic = async (n: number, peak: number, v = 900) => { for (let i = 0; i < n; i++) { h.mic!(pcm(v), peak); await go(100) } }

describe('v1.57.1 — Sora ne se répond plus à lui-même', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.playing = false; h.calls = [] })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('la voix de Sora reprise par le micro ne part pas chez Google, et n’est pas jugée', async () => {
    const s = await open()
    const from = ws().sent.length
    await mic(20, 0.1)
    h.playing = false
    await mic(3, 0.1) // la fin du son dans la pièce
    await mic(20, 0.01, 0)
    expect(sounds(from)).toHaveLength(43) // le flux ne s'arrête jamais : du silence à la place
    expect(sounds(from).some(Boolean)).toBe(false)
    expect(h.calls).not.toContain('check')
    await s.stop()
  })
  it('après Sora, il parle : tout part, comme avant', async () => {
    const s = await open()
    h.playing = false
    await mic(5, 0.01, 0)
    const from = ws().sent.length
    await mic(8, 0.3)
    expect(sounds(from).every(Boolean)).toBe(true)
    await s.stop()
  })
  it('il répond très vite : le début de sa phrase n’est pas perdu', async () => {
    const s = await open()
    h.playing = false
    const from = ws().sent.length
    await mic(8, 0.3)
    expect(sounds(from).filter(Boolean).length).toBeGreaterThanOrEqual(8)
    await s.stop()
  })
  it('il peut toujours couper la parole à Sora', async () => {
    const s = await open()
    const from = ws().sent.length
    await mic(8, 0.45)
    expect(sounds(from).filter(Boolean).length).toBeGreaterThanOrEqual(8)
    await s.stop()
  })
  it('un écho très fort passe quand même : la réplique est retirée, Sora ne se répond pas', async () => {
    const s = await open()
    await mic(6, 0.45)
    content({ interrupted: true })
    content({ inputTranscription: { text: '毎朝の運転は' } })
    content({ inputTranscription: { text: '大変ですか?' } })
    content({ ...audio, outputTranscription: { text: 'はい、毎朝大変です。' } })
    content({ turnComplete: true })
    await go(50)
    expect(snap.lines.filter((l) => l.who === 'me')).toEqual([])
    expect(snap.lines.map((l) => l.text).join()).not.toContain('はい、毎朝大変です')
    expect(snap.echoes).toBe(1)
    expect(sent('ta propre voix')).toBe(1)
    await s.stop()
  })
  it('il répète exprès la question de Sora, une fois Sora silencieux : sa phrase reste', async () => {
    const s = await open()
    h.playing = false
    await mic(5, 0.01, 0)
    await mic(8, 0.3)
    content({ inputTranscription: { text: Q } })
    content({ ...audio, outputTranscription: { text: 'はい、大変です。' } })
    content({ turnComplete: true })
    expect(snap.lines.some((l) => l.who === 'me' && l.text === Q)).toBe(true)
    expect(snap.echoes ?? 0).toBe(0)
    await s.stop()
  })
})

describe('v1.57.1 — le garde-écho', () => {
  it('un écho reconnu relève la barre : le même son ne passe plus', () => {
    const g = new EchoGuard()
    const feed = (n: number, peak: number, t0: number) => Array.from({ length: n }, (_, i) => g.feed(pcm(1), peak, true, t0 + i * 100)).some(Boolean)
    expect(feed(6, BARGE + 0.05, 0)).toBe(true)
    g.wasEcho()
    expect(feed(6, BARGE + 0.05, 2000)).toBe(false)
    expect(feed(6, 0.6, 4000)).toBe(true)
  })
  it('un bruit bref ne coupe pas Sora', () => {
    const g = new EchoGuard()
    expect([0.5, 0.5, 0.01, 0.01, 0.01, 0.01].map((p, i) => g.feed(pcm(1), p, true, i * 100)).some(Boolean)).toBe(false)
  })
  it('micro ouvert peu après la fin de la voix', () => {
    const g = new EchoGuard()
    g.feed(pcm(1), 0.05, true, 0)
    expect(g.feed(pcm(1), 0.05, false, ECHO_TAIL - 50)).toBeNull()
    expect(g.feed(pcm(1), 0.01, false, ECHO_TAIL + 50)).toHaveLength(1)
  })
  it('un « はい » très court, juste après Sora, n’est pas perdu', () => {
    const g = new EchoGuard()
    g.feed(pcm(1), 0.05, true, 0)
    for (const t of [100, 200, 300]) g.feed(pcm(1), 0.3, false, t)
    expect(g.feed(pcm(1), 0.01, false, 400)).toHaveLength(4)
  })
  it('reconnaître la phrase de Sora', () => {
    expect(isEcho('毎朝の運転は大変ですか?', Q)).toBe(true)
    expect(isEcho('運転は大変ですか', Q)).toBe(true)
    expect(isEcho('はい', 'はい、そうです。')).toBe(false)
    expect(isEcho('はい、毎朝の運転は楽しいです。', Q)).toBe(false)
  })
  it('compté dans le journal', () => {
    expect(toLogText({ id: 'a', at: 0, scene: 'libre', title: 'x', rep: 1, mode: 'fluide', version: '1' } as never, { lines: [], errors: [], goals: [], elapsed: 1, level: 2, model: 'm', echoes: 2 } as never)).toContain('échos de Sora écartés : 2')
  })
})

describe('v1.57.1 — accueil et données', () => {
  it('plus de bonjour au milieu, deux boutons de la même forme', () => {
    expect(home).not.toMatch(/bay-hello|bayHello/)
    expect(home).toMatch(/className="bay-rev"[^>]*><span>/)
  })
  it('version, copie de sécurité, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP571)) safeSet(LS_BACKUP571, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP571\) \?\? safeGet\(LS_BACKUP57\)/)
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'm:test': 42 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['m:test']).toBe(42)
    expect(mergeStates(emptyState(), old).ach['m:test']).toBe(42)
  })
})
