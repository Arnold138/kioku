import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import kaiwaSrc from '../components/Kaiwa.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { ANGLES, angleOf, asksDeeper, chatStart, DepthCoach, keepTold, lastTold, newsOf, toldFrom } from '../lib/kaiwa/chat'
import { buildPrompt, seedOf, tooHardNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { applyToMemory } from '../lib/kaiwa/result'
import { emptyMemory, sanitizeMemory } from '../lib/kaiwa/memory'
import { sceneById } from '../lib/kaiwa/scenes'
import { checkReply, questionCount } from '../lib/kaiwa/vocab'
import type { CheckResult } from '../lib/kaiwa/struggle'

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

const ok = { verdict: 'ok', goals: [] } as Partial<CheckResult>
const prompt = (id: string, p: Partial<PromptCtx> = {}) =>
  buildPrompt({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: 1_798_238_000_000, jlpt: 'N5', ...p } as PromptCtx)
const me = (text: string) => ({ who: 'me', text })

it('v1.51 — version et copie de sécurité', () => {
  expect(APP_VERSION).toBe(pkg.version)
  expect(storeSrc).toContain("'kioku:backup:avant-v1.51'")
  expect(storeSrc).toContain('safeGet(LS_BACKUP51) ?? safeGet(LS_BACKUP502)')
})

describe('v1.51 — les consignes de la discussion libre', () => {
  it('plus de thé ni de boisson nulle part, à tous les niveaux et dans les deux modes', () => {
    for (const jlpt of ['N5', 'N4', 'N3'] as const) for (const mode of ['fluide', 'strict'] as const) {
      const p = prompt('libre', { jlpt, mode })
      expect(p).not.toMatch(/おちゃ|お茶|のみますか|飲みますか|undefined|\$\{/)
      expect(p).toContain('2 ou 3 questions, pas plus')
      for (const a of ANGLES) expect(p).toContain(a.forms)
    }
  })
  it('comparer et demander pourquoi sont permis en N5 ; la correction à chaque faute reste', () => {
    const p = prompt('libre')
    expect(p).toContain('Le N5 permet déjà de comparer')
    expect(p).toContain("c'est la pause en français (§4 bis)")
    expect(p).toContain('dès qu\'il y a une erreur')
    expect(p.split('### 10.')[1]).toContain('creuse CE sujet')
  })
  it('les autres séances gardent leurs consignes', () => {
    for (const id of ['jeux', 'debat', 'resto-kyoto']) {
      expect(prompt(id)).not.toContain('2 ou 3 questions, pas plus')
      expect(prompt(id)).toContain('comme Praktika')
    }
  })
  it('la nouvelle du jour est la même dans le prompt et dans l’ouverture ; les ouvertures varient', () => {
    const told = [{ d: 1_798_151_600_000, tk: ['明日アニメを見ます。', '京都へ行きたいです。'] }]
    const starts = new Set<string>()
    for (let k = 0; k < 60; k++) {
      const now = 1_798_238_000_000 + k * 7000, seed = seedOf(now)
      expect(prompt('libre', { now })).toContain(newsOf(seed))
      const s = chatStart({ now, seed, facts: ['Il fait du powerlifting'], told })
      expect(s).toContain('Salue Arnold comme un ami')
      if (s.includes('ce qui t\'est arrivé')) expect(s).toContain(newsOf(seed))
      starts.add(s)
    }
    expect(starts.size).toBeGreaterThan(6)
    expect([...starts].join()).toContain('明日アニメを見ます')
    expect(chatStart({ now: 0, seed: 3, facts: [] })).not.toMatch(/undefined/)
    expect(kaiwaSrc).toContain('start: chatStart(')
  })
  it('longueur : une réaction et une question passent en discussion libre, pas ailleurs', () => {
    const r = 'ぼくは さんキロで つかれます。なんキロ はしりましたか？'
    expect(checkReply(r, 2, new Set(), [], true).ok).toBe(true)
    expect(checkReply(r, 2, new Set()).tooLong).toBe(true)
    expect(tooHardNote([], true, 0, 2, false, true)).toContain('30 caractères')
    expect(questionCount('えっ、ほんと？だれと いきましたか？')).toBe(1)
    expect(questionCount('どこで？だれと いきましたか？')).toBe(2)
  })
})

describe('v1.51 — creuser', () => {
  it('reconnaît l’angle de ses questions (vraies répliques du 25/12)', () => {
    expect(angleOf('へえ、いいですね！だれと 散歩しましたか？')).toBe('detail')
    expect(angleOf('なるほど！運動はいいですね。毎日運動しますか？')).toBe('habitude')
    expect(angleOf('いぬと ねこ、どちらが すきですか？')).toBe('comparer')
    expect(angleOf('映画は どうでしたか？')).toBe('ressenti')
    expect(angleOf('そうですか。京都、すてき ですね。')).toBeNull()
  })
  it('souffle les 6 angles à tour de rôle, sur ce qu’il a raconté', () => {
    // sur un sujet choisi d'avance ; en discussion libre, 3 questions au plus par sujet (v1.70.1)
    const c = new DepthCoach(true), lines = [me('今日は運動しました。'), me('はい。')]
    const got = new Set<string>()
    for (let i = 0; i < 24; i++) {
      const n = c.after(lines, got.size ? `${[...got].pop()}` : 'だれと しましたか？')
      const a = ANGLES.find((x) => n?.includes(x.what))
      if (a) { expect(n).toContain('今日は運動しました'); got.add({ detail: 'だれと しましたか？', ressenti: 'どうでしたか？', comparer: 'どちらが すきですか？', raison: 'どうして すきですか？', habitude: 'いつから しますか？', suite: 'つぎは なにを したいですか？' }[a.id]) }
    }
    expect(got.size).toBe(6)
  })
  it('réplique sans question, ou retour de pause : tout de suite', () => {
    const lines = [me('彼女と散歩しました。')]
    expect(new DepthCoach().after(lines, 'すてきですね！')).toContain('ne lui demandait rien')
    const c = new DepthCoach()
    expect(c.after(lines, null)).toBeNull()
    expect(c.after(lines, 'どこを 歩きましたか？')).toContain('彼女と散歩しました')
    expect(new DepthCoach().after([me('はい。')], 'いいですね。')).toBeNull()
    expect(lastTold([me('今日は 6 時 に 起き まし た。'), me('あなたはどうですか？')])).toBe('今日は6時に起きました。')
  })
  it('« plus loin dans la discussion » n’est pas « plus difficile »', () => {
    expect(asksDeeper("J'aimerais juste qu'on aille un peu plus loin dans certaines discussions.")).toBe(true)
    expect(asksDeeper('pose-moi plus de questions')).toBe(true)
    expect(asksDeeper('on va un peu plus loin')).toBe(false)
  })
})

describe('v1.51 — Sora se souvient', () => {
  const lines = [me('明日アニメを見ます。'), me('僕の彼女は散歩しました。'), me('何が好きですか？'), me('明日アニメを見ます。')].map((l, i) => ({ ...l, id: i, done: true }))
  const s = { lines, errors: [{ type: 'particule', point: 'と', said: '僕の彼女は', correct: '僕の彼女と散歩しました。', fr: '', explain: '' }], successes: [], facts: [], goals: [], level: 2, jlpt: 'N5', elapsed: 60, sceneEnded: false } as unknown as Snapshot
  it('garde ses phrases justes, une fois, en discussion libre seulement', () => {
    expect(keepTold(lines, s.errors)).toEqual(['明日アニメを見ます。'])
    const m = applyToMemory(emptyMemory(), s, 'libre', 'fluide', 5)
    expect(m.sessions[0].tk).toEqual(['明日アニメを見ます。'])
    expect(applyToMemory(emptyMemory(), s, 'jeux', 'fluide', 5).sessions[0]).not.toHaveProperty('tk')
    // un ancien appareil relit et réécrit la mémoire sans rien perdre ; les anciennes séances n'ont pas ce champ
    expect(toldFrom(sanitizeMemory(JSON.parse(JSON.stringify(m))).sessions)).toEqual([{ d: 5, tk: ['明日アニメを見ます。'] }])
    expect(toldFrom([{ d: 1 }, { d: 2, tk: 'x' }])).toEqual([])
    expect(prompt('libre', { told: toldFrom(m.sessions) })).toContain('「明日アニメを見ます。」')
    expect(prompt('jeux', { told: toldFrom(m.sessions) })).not.toContain('明日アニメを見ます')
  })
})

describe('v1.51 — pendant l’appel', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0 })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  it('la relance part sans faire parler Sora, et seulement en discussion libre', async () => {
    const s = await open({ chat: true })
    await talk('彼女と散歩しました。', ok, 'すてきですね！')
    expect(sent("Arnold t'a raconté")).toBe(1)
    expect(ws().sent.find((x) => x.includes("Arnold t'a raconté"))).toContain('"turnComplete":false')
    expect(snap.status).toBe('listening')
    await s.stop()
    const g = await open({})
    await talk('彼女と散歩しました。', ok, 'すてきですね！')
    expect(sent("Arnold t'a raconté")).toBe(0)
    await g.stop()
  })
  it('une faute ouvre toujours la pause, sans relance par-dessus', async () => {
    const s = await open({ chat: true })
    await talk('僕の彼女は散歩しました。', { verdict: 'big', type: 'particule', point: 'と', said: '彼女は', correct: '僕の彼女と散歩しました。', explain: 'x' }, 'いいですね。')
    expect(snap.explaining).toBe(true)
    expect(sent('MODE EXPLICATION')).toBe(1)
    expect(sent("Arnold t'a raconté")).toBe(0)
    s.done()
    expect(sent("n'ouvre pas un autre sujet")).toBe(1)
    await s.stop()
  })
  it('« plus loin… dans la discussion », même transcrit en deux morceaux : le niveau ne monte pas', async () => {
    const s = await open({ chat: true })
    content({ inputTranscription: { text: "J'aimerais qu'on aille un peu plus loin" } })
    await go(200)
    content({ inputTranscription: { text: ' dans la discussion.' } })
    await go(1000)
    expect(snap.level).toBe(2)
    expect(sent('pas un japonais plus difficile')).toBe(1)
    await s.stop()
    const t = await open({ chat: true })
    content({ inputTranscription: { text: 'On va un peu plus loin' } })
    await go(1000)
    expect(snap.level).toBe(3)
    await t.stop()
  })
})
