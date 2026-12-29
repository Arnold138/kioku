import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { cutAloud } from '../lib/kaiwa/aloud'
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
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 2, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x }, ...p } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  content({ outputTranscription: { text: '山で何をしましたか？' }, turnComplete: true })
  return s
}

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.calls = []; h.played = 0; h.stopped = 0; h.check = {} })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const THINK = '"). I already responded to this in the previous turn. Since the user repeated it, I should move on.'
const text = (t: string) => ({ outputTranscription: { text: t } })
const sora = () => snap.lines.filter((l) => l.who === 'sora').map((l) => l.text)

describe('v1.64.1 — reconnaître une réflexion en anglais', () => {
  it('coupe à la fin du japonais', () => {
    expect(cutAloud('海が好きです！夏ですか？' + THINK)).toBe('海が好きです！夏ですか？')
    expect(cutAloud('The user said 「海」. I should answer in Japanese.')).toBe('')
  })
  it('laisse le japonais, le français, le rōmaji et un titre en anglais', () => {
    for (const t of [
      '海が好きですか？', 'Ici, on dit 「海へ」 : la particule へ montre la direction. Tu as compris ? On reprend !',
      'Watashi mo umi ga suki desu. Doko ni ikimasu ka?', '「The Lord of the Rings」を見ましたか？', 'Let it be が好きです。',
      'Tu peux dire « on and off » ou « check in » à l’hôtel.', 'OK! Nice! いいですね。',
    ]) expect(cutAloud(t)).toBeNull()
  })
})

describe('v1.64.1 — Sora ne pense plus tout haut', () => {
  it('le japonais reste, la réflexion ne s’affiche pas et ne s’entend plus', async () => {
    const s = await open()
    content({ inputTranscription: { text: '海が好きです。' } })
    content({ ...audio, ...text('海が好きです！夏ですか？') })
    await go(3000)
    for (const w of THINK.split(/(?<= )/)) content(text(w))
    const n = h.played
    content({ ...audio, ...text(' Do you like hiking?') })
    expect(h.played).toBe(n)
    content({ turnComplete: true })
    expect(sora().slice(-1)[0]).toBe('海が好きです！夏ですか？')
    expect(snap.lines.slice(-1)[0]).toMatchObject({ done: true, lang: 'ja' })
    expect(snap.aloud).toBe(1)
    expect(sent('réflexion')).toBe(0)
    expect(snap.explaining).toBeFalsy()
    // le tour suivant est normal
    content({ ...audio, ...text('いいですね。') })
    content({ turnComplete: true })
    expect(h.played).toBe(n + 1)
    expect(sora().join('')).toContain('いいですね。')
    expect(toLogText({ title: 'x', rep: 1, mode: 'fluide', version: '1' } as Parameters<typeof toLogText>[0], snap)).toContain('réflexions à voix haute coupées : 1')
    await s.stop()
  })
  it('que de la réflexion : rien à l’écran, et Sora répond pour de vrai, demandé une seule fois', async () => {
    const s = await open()
    const before = sora()
    for (let k = 0; k < 2; k++) {
      if (!k) content({ inputTranscription: { text: '海が好きです。' } })
      content({ ...audio, ...text('The user said they like the sea. I should ask a question.') })
      expect(sora()).toEqual(before)
      expect(h.stopped).toBeGreaterThan(0)
      content({ turnComplete: true })
      expect(sent('réflexion')).toBe(1)
    }
    expect(snap.status).toBe('listening')
    await s.stop()
  })
  it('il coupe la parole pendant la réflexion : la réponse suivante s’entend', async () => {
    const s = await open()
    content({ ...audio, ...text('The user said they like the sea. I should ask.') })
    content({ interrupted: true })
    const n = h.played
    content({ ...audio, ...text('はい、どうぞ。') })
    expect(h.played).toBe(n + 1)
    content({ turnComplete: true })
    expect(sora().slice(-1)[0]).toBe('はい、どうぞ。')
    await s.stop()
  })
})

describe('v1.64.1 — sauvegarde', () => {
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP641)) safeSet(LS_BACKUP641, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP641\) \?\? safeGet\(LS_BACKUP64\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    const phone = { ...old, ach: { 'vp:toku:7': 102 } }, pc = { ...old, ach: { 'vp:n:8': 101 } }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) expect(m.ach).toMatchObject({ 'vp:toku:7': 102, 'vp:n:8': 101 })
  })
})
