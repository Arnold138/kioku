import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { toLogText } from '../lib/kaiwa/log'
import { count, resetTally } from '../lib/kaiwa/tally'
import type { CheckResult } from '../lib/kaiwa/struggle'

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
const n = (a: string) => h.calls.filter((x) => x === a).length

describe('v1.52.2 — moins de demandes à Google', () => {
  it('il répond tout de suite : une seule demande, le correcteur, qui donne aussi le français', async () => {
    const s = await open()
    await talk('山で仕事をしました。', { verdict: 'ok', fr: 'J’ai travaillé à la montagne.' }, 'いいですね。')
    expect(n('check')).toBe(1)
    expect(n('hints')).toBe(0)
    expect(snap.lines.find((l) => l.who === 'me')?.fr).toBe('J’ai travaillé à la montagne.')
    await s.stop()
  })
  it('il se tait : idées demandées après 2 s, une fois, et affichées après 4 s', async () => {
    const s = await open()
    await go(1800)
    expect(n('hints')).toBe(0)
    await go(400)
    expect(n('hints')).toBe(1)
    expect(snap.stuck).toBeFalsy()
    await go(2000)
    expect(snap.stuck).toBe(true)
    await go(10_000)
    expect(n('hints')).toBe(1)
    await s.stop()
  })
  it('une faute ouvre toujours la pause', async () => {
    const s = await open()
    await talk('山は仕事しました', { verdict: 'big', type: 'particule', point: 'で', correct: '山で仕事をしました。', fr: 'J’ai travaillé à la montagne.', explain: 'で pour le lieu' }, 'いいですね。')
    expect(sent('MODE EXPLICATION')).toBe(1)
    expect(snap.pauses).toBe(1)
    await s.stop()
  })
})

import { segments, wordAt } from '../components/Kaiwa'
describe('v1.52.2 — toucher un mot, journal, version', () => {
  it('la phrase est découpée sur le téléphone, et le bon mot expliqué est retrouvé', () => {
    const t = '散歩いいですね！どこを 歩きましたか？'
    const g = segments(t)
    expect(g.join('')).toBe(t)
    expect(g.length).toBeGreaterThan(5)
    const words = ['散歩', 'いい', 'です', 'ね', '！', 'どこ', 'を', '歩きました', 'か', '？'].map((s) => ({ s, r: s }))
    const at = t.replace(/\s/g, '').indexOf('ました')
    expect(words[wordAt(words, at)].s).toBe('歩きました')
    expect(words[wordAt(words, 0)].s).toBe('散歩')
  })
  it('le journal compte les demandes', () => {
    resetTally()
    count('check', true); count('check', false); count('translate', true); count('token', true)
    const c = { title: 'Libre', rep: 1, mode: 'fluide', version: '1.52.2' } as unknown as Parameters<typeof toLogText>[0]
    expect(toLogText(c, { lines: [], errors: [], goals: [], level: 2, elapsed: 60 } as unknown as Snapshot)).toContain('demandes à Google : 3, dont 1 ratées (check 2, translate 1)')
    resetTally()
  })
  it('serveur : le correcteur donne toujours le français', () => {
    expect(server).toContain("required: ['heard', 'lang', 'verdict', 'fr', 'gravity']")
  })
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP522) ?? safeGet(LS_BACKUP521)')
  })
})
