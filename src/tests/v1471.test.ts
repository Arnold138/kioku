import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { PauseRule, type CheckResult } from '../lib/kaiwa/struggle'
import { VOYAGE } from '../lib/kaiwa/scenes'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0,
}))
vi.mock('../lib/kaiwa/api', () => ({
  KaiwaError: class extends Error { constructor(m: string, public kind = 'other') { super(m) } },
  reportUsage: async () => ({}),
  call: async (action: string) => {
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
const de = { verdict: 'big', grave: false, type: 'particule', point: 'で', said: '山は', correct: '山で仕事をしました。' } as const
const sens = { verdict: 'big', grave: true, type: 'vocabulaire', point: '借りる', said: 'かします', correct: '本を借ります。' } as const

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0 })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.47.1 — quand Sora s’arrête', () => {
  it('petite faute : pas de pause, la bonne forme est donnée à Sora, la faute va au bilan', async () => {
    const s = await open()
    await talk('山は仕事しました', de, 'あ、山で！大変でしたね。')
    expect(sent('MODE EXPLICATION')).toBe(0)
    expect(sent('Petite faute')).toBe(1)
    expect(ws().sent.find((x) => x.includes('Petite faute'))).toContain('"turnComplete":false')
    expect(snap.explaining).toBeFalsy()
    expect(snap.errors).toHaveLength(1)
    expect(snap.softs).toBe(1)
    await s.stop()
  })
  it('la même petite faute revient : une pause', async () => {
    const s = await open()
    await talk('山は仕事しました', de, '山で！')
    await talk('海は泳ぎました', { ...de, correct: '海で泳ぎました。' }, 'いいですね。')
    expect(sent('MODE EXPLICATION')).toBe(1)
    expect(snap.pauses).toBe(1)
    await s.stop()
  })
  it('grosse faute : une pause ; si Sora l’a déjà commencée, elle n’est pas relancée', async () => {
    let s = await open()
    await talk('本をかします', sens, 'いいですね。')
    expect(sent('MODE EXPLICATION')).toBe(1)
    await s.stop()
    h.wait = 400
    s = await open()
    await talk('本をかします', sens, 'Attends Arnold, petite pause. Là, ta phrase')
    expect(sent('MODE EXPLICATION')).toBe(0)
    expect(snap.explaining).toBe(true)
    expect(snap.pauses).toBe(1)
    await s.stop()
  })
  it('verdict arrivé après la réponse de Sora : la note part quand même, sans la faire parler', async () => {
    const s = await open()
    h.wait = 4000
    h.check = { lang: 'ja', heard: '山は仕事しました', ...de }
    for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
    for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
    content({ ...audio, outputTranscription: { text: 'はい。' } })
    content({ turnComplete: true })
    expect(sent('Petite faute')).toBe(0)
    await go(4000)
    expect(sent('Petite faute')).toBe(1)
    await s.stop()
  })
  it('correcteur muet : deux tours ratés notés par Sora déclenchent encore la pause', async () => {
    const s = await open()
    for (const correct of ['山で仕事をしました。', '海へ行きます。']) {
      ws().say({ toolCall: { functionCalls: [{ id: '1', name: 'log_error', args: { type: 'particule', point: 'で', correct } }] } })
      await talk('うみいきます', null, 'はい。')
    }
    expect(sent('deux fois de suite')).toBe(1)
    await s.stop()
  })
  it('la même faute notée par Sora et par le correcteur ne compte qu’une fois', async () => {
    const s = await open()
    ws().say({ toolCall: { functionCalls: [{ id: '1', name: 'log_error', args: { type: 'particule', point: 'particule で', correct: '山で仕事をしました' } }] } })
    await talk('山は仕事しました', de, '山で！')
    expect(snap.errors).toHaveLength(1)
    await s.stop()
  })
  it('en voiture, une seule aide et une seule relance tant qu’il se tait', async () => {
    const s = await open({ car: true, voiceHelp: true })
    for (let i = 0; i < 6; i++) { await go(50_000); content({ outputTranscription: { text: 'Tu peux dire : はい。' }, turnComplete: true }) }
    expect(sent('Arnold bloque') + sent('souffle')).toBeLessThanOrEqual(1)
    expect(ws().sent.filter((x) => x.includes('"turnComplete":true')).length).toBeLessThanOrEqual(3) // début, aide, relance
    await s.stop()
  })
})

describe('v1.47.1 — règles et textes', () => {
  it('serveur plus ancien (sans « grave ») : une particule ne coupe pas, un mauvais mot si', () => {
    const r = new PauseRule()
    expect(r.judge({ ...de, lang: 'ja', grave: undefined })).toBe('soft')
    expect(r.judge({ ...sens, lang: 'ja', grave: undefined })).toBe('pause')
    expect(r.judge({ lang: 'ja', verdict: 'small', correct: 'x' })).toBeNull()
    expect(r.judge(null)).toBeNull()
  })
  it('après la pause, il faut deux nouvelles fautes pareilles pour s’arrêter encore', () => {
    const r = new PauseRule()
    const c = { ...de, lang: 'ja' as const }
    expect([1, 2, 3, 4].map(() => r.judge(c))).toEqual(['soft', 'pause', 'soft', 'pause'])
  })
  it('consignes : en Direct, c’est l’app qui décide des pauses', () => {
    const ctx = (mode: 'fluide' | 'strict'): PromptCtx => ({ scene: VOYAGE[0], rep: 1, level: 2, nbWords: 790, known: ['水'], targets: [], errors: [], facts: [], mode, now: Date.UTC(2026, 11, 25) })
    expect(buildPrompt(ctx('fluide'))).toContain("C'est elle qui décide des pauses")
    expect(buildPrompt(ctx('strict'))).not.toContain("C'est elle qui décide des pauses")
    expect(buildPrompt(ctx('fluide'))).not.toContain('Toute phrase fausse, elle, déclenche la pause')
    expect(server).toContain('grave: { type: \'BOOLEAN\'')
  })
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP471) ?? safeGet(LS_BACKUP47)')
  })
})
