import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CheckResult } from '../lib/kaiwa/struggle'
import { struggleNote } from '../lib/kaiwa/prompt'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, calls: [] as string[],
}))
vi.mock('../lib/kaiwa/api', () => ({
  KaiwaError: class extends Error { constructor(m: string, public kind = 'other') { super(m) } },
  reportUsage: async () => ({}),
  call: async (action: string) => {
    h.calls.push(action)
    if (action === 'token') return { wsUrl: 'ws://x', setup: {}, maxSec: 840 }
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
  Player: class { speed = 1; playing = false; unlock = async () => {}; push() {} flush() {} stop() {} close() {} level() { return 0 } },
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
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 2, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x }, ...p } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  content({ outputTranscription: { text: '山で何をしましたか？' }, turnComplete: true })
  return s
}
/** Il parle 1 s, se tait, puis Sora répond `reply`. */
async function talk(heard: string, check: Partial<CheckResult> | null, reply: string) {
  h.check = check && { lang: 'ja', heard, ...check }
  for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
  content({ inputTranscription: { text: heard } })
  for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
  content({ ...audio, outputTranscription: { text: reply } })
  await go(h.wait + 50)
  content({ turnComplete: true })
  await go(50)
}

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.calls = [] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** Sora note elle-même une faute à chaque réplique ; deux de suite doivent déclencher l'aide en français. */
async function twoMistakes(check: Partial<CheckResult>) {
  const s = await open()
  for (const t of ['犬を好きです。', '猫を好きです。']) {
    const p = talk(t, check, 'そうですか。')
    await go(1500)
    ws().say({ toolCall: { functionCalls: [{ id: t, name: 'log_error', args: { type: 'particule', point: 'が', said: t, correct: t.replace('を', 'が'), fr: 'x', explain: 'x' } }] } })
    await go(1500)
    await p
  }
  const helped = sent(struggleNote(2).slice(0, 30))
  await s.stop()
  return helped
}

describe('v1.53.1 — un correcteur qui n’a rien entendu n’a rien jugé', () => {
  it('réponse vide : les fautes notées par Sora comptent', async () => {
    expect(await twoMistakes({ heard: '', lang: 'none', verdict: 'ok', fr: '' })).toBe(1)
    expect(snap.deaf).toBe(2)
  })
  it('phrase entendue et jugée juste : c’est toujours lui qui décide', async () => {
    expect(await twoMistakes({ verdict: 'ok', fr: 'x' })).toBe(0)
    expect(snap.deaf).toBeUndefined()
  })
})
