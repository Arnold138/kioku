// @ts-expect-error module de Node, sans ses types dans ce projet
import { stripTypeScriptTypes } from 'node:module'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { glossLoaded } from '../lib/gloss'
import { toRomaji } from '../lib/romaji'
import { localReading } from '../lib/kaiwa/yomi'
import { bitsOf, hunks, withHeard } from '../lib/kaiwa/hear'
import { RoomEar } from '../lib/kaiwa/room'
import { WORKLET } from '../lib/kaiwa/audio'
import type { CheckResult } from '../lib/kaiwa/struggle'
import type { Page } from '../lib/kaiwa/carnet'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, pick: 0, langs: false, refuse: false,
  calls: [] as Array<{ a: string; b: Record<string, unknown> }>, logs: [] as unknown[],
}))
vi.mock('../lib/kaiwa/api', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/api')>()),
  reportUsage: async () => ({}),
  call: async (a: string, b: Record<string, unknown> = {}) => {
    h.calls.push({ a, b })
    if (a === 'token') return { wsUrl: 'ws://x', setup: {}, maxSec: 840, ...(h.langs && b.langs ? { langs: true } : {}) }
    if (a === 'check') return b.pair ? { pick: h.pick } : h.check
    return {}
  },
}))
vi.mock('../lib/kaiwa/audio', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/audio')>()),
  newAudioContext: () => ({ state: 'running', resume: async () => {} }),
  openMic: async (cb: (pcm: ArrayBuffer, peak: number) => void) => { h.mic = cb; return { stop() {} } },
  Player: class { speed = 1; playing = false; unlock = async () => {}; push() {} flush() {} stop() {} close() {} level() { return 0 } },
}))
vi.mock('../lib/sync', async (orig) => {
  const q: Record<string, unknown> = {}
  for (const k of ['select', 'gte', 'order']) q[k] = () => q
  q.limit = async () => ({ data: h.logs, error: null })
  return { ...(await orig<typeof import('../lib/sync')>()), supabaseClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) }, from: () => q }) }
})
import { KaiwaSession, type Line, type Snapshot } from '../lib/kaiwa/session'
import { KaiwaError } from '../lib/kaiwa/api'
import { catchNotes, flushEvals, jobFromLog, pendingEvals, queueEval, type EvalJob } from '../lib/kaiwa/estimate'
import { emptyMemory, type SessionLog } from '../lib/kaiwa/memory'
import { MeText, Notes, notesOf, SoraText } from '../components/Kaiwa'

const QUOTA = "Tu as atteint la limite gratuite de Google pour l'instant."

// ───────── Serveur ─────────
function boot(answer: (model: string) => { status: number; text?: string }, names = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemma-4-31b-it']) {
  const calls: string[] = []
  const fetch = async (url: string) => {
    if (url.includes('/models?')) return new Response(JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) }))
    const model = /models\/([^:]+):/.exec(url)![1]
    calls.push(model)
    const a = answer(model)
    return new Response(a.text ?? JSON.stringify({ candidates: [{ content: { parts: [...(model.startsWith('gemma') ? [{ text: 'je réfléchis', thought: true }] : []), { text: '{"heard":"x"}' }] } }] }), { status: a.status })
  }
  let handler!: (r: Request) => Promise<Response>
  const Deno = { env: { get: (k: string) => (k === 'GEMINI_API_KEY' ? 'x' : undefined) }, serve: (f: typeof handler) => { handler = f } }
  new Function('Deno', 'createClient', 'fetch', stripTypeScriptTypes(server.replace(/^import .*$/m, '')))(Deno, () => ({}), fetch)
  const jwt = `a.${btoa(JSON.stringify({ role: 'authenticated', sub: 'u' }))}.b`
  const post = (action: string) => handler(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ action, text: 'はい', heard: 'はい' }) }))
  return { calls, post }
}
const day = { status: 429, text: '{"error":{"message":"Quota exceeded, quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier. Please retry in 20.5s."}}' }

describe('v1.74 — la réserve gratuite de Google', () => {
  it('la note a son propre modèle, que les traductions ne touchent jamais une fois la réserve du jour vide', async () => {
    const s = boot((m) => (/lite/.test(m) ? day : { status: 200 }))
    const tr = await s.post('translate')
    expect(await tr.json()).toEqual({ fr: '{"heard":"x"}' }) // la réflexion de Gemma n'est pas montrée
    await s.post('hints')
    await s.post('check')
    expect(s.calls).not.toContain('gemini-3.5-flash')
    s.calls.length = 0
    expect((await s.post('evaluate')).status).toBe(200)
    expect(s.calls).toEqual(['gemini-3.5-flash'])
  })
  it('limite du jour : le modèle n’est plus redemandé à chaque phrase', async () => {
    const s = boot((m) => (m === 'gemini-3.1-flash-lite' ? day : { status: 200 }))
    await s.post('translate')
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 120_000)
    await s.post('translate')
    clock.mockRestore()
    expect(s.calls.filter((c) => c === 'gemini-3.1-flash-lite')).toHaveLength(1)
  })
  it('sur le téléphone : après un refus, les aides se taisent une minute, le correcteur continue', async () => {
    const real = await vi.importActual<typeof import('../lib/kaiwa/api')>('../lib/kaiwa/api')
    const invoke = vi.fn(async () => ({ data: null, error: Object.assign(new Error('x'), { context: new Response(JSON.stringify({ error: QUOTA })) }) }))
    const sync = await import('../lib/sync')
    const sb = { auth: { getSession: async () => ({ data: { session: {} } }) }, functions: { invoke } }
    const spy = vi.spyOn(sync, 'supabaseClient').mockReturnValue(sb as never)
    await expect(real.toFr('山です。')).rejects.toThrow('limite gratuite')
    for (let i = 0; i < 20; i++) await expect(real.toFr(`山${i}です。`)).rejects.toThrow('en pause')
    expect(invoke).toHaveBeenCalledTimes(1)
    await expect(real.call('check')).rejects.toThrow()
    expect(invoke).toHaveBeenCalledTimes(2)
    real.wakeAides()
    spy.mockRestore()
  })
})

// ───────── Lecture sur le téléphone ─────────
describe('v1.74 — かな et rōmaji tout de suite', () => {
  beforeAll(() => glossLoaded)
  const ro = (t: string) => toRomaji(localReading(t).words.map((w) => w.r).join(' '))
  it('mots séparés, particules bien lues', () => {
    expect(ro('昨日は友達と山へ行きました。')).toBe('kinou wa tomodachi to yama e ikimashita')
    expect(ro('何を食べましたか？')).toMatch(/^nani o tabemashita ka/)
    expect(ro('ご飯は食べられません。')).toBe('gohan wa taberaremasen')
    expect(localReading('昨日は友達と山へ行きました。').sure).toBe(true)
  })
  it('un kanji inconnu reste tel quel, et la lecture n’est pas dite sûre', () => {
    const r = localReading('薔薇を見ました。')
    expect(r.sure).toBe(false)
    expect(r.words.map((w) => w.s).join('')).toBe('薔薇を見ました。')
  })
  it('à l’écran : Sora et lui changent dès le premier affichage, sans rien demander', () => {
    h.calls = []
    const l = { id: 1, who: 'sora', text: '山へ行きました。', done: false } as Line
    const out = renderToStaticMarkup(createElement(SoraText, { line: l, display: 'romaji' })).replace(/<[^>]+>/g, '')
    expect(out).toContain('yama e ikimashita')
    expect(renderToStaticMarkup(createElement(MeText, { line: { ...l, who: 'me' }, display: 'kana' }))).toContain('やまへいきました')
    expect(h.calls).toHaveLength(0)
  })
})

// ───────── Ce qu'il a vraiment dit ─────────
describe('v1.74 — les particules entendues', () => {
  it('une particule de trop, changée ou manquante est repérée', () => {
    expect(hunks('この店は高いです。', 'この店は高いをです')).toMatchObject([{ del: '', ins: 'を' }])
    expect(withHeard('この店は高いです。', hunks('この店は高いです。', 'この店は高いをです'))).toBe('この店は高いをです。')
    expect(bitsOf('私はあの人が好きです。', '私はあの人を好きです')).toEqual([{ t: '私はあの人' }, { t: 'が', d: '-' }, { t: 'を', d: '+' }, { t: '好きです。' }])
  })
  it('kanji ou kana, hésitation, autre phrase : aucune différence montrée', () => {
    expect(hunks('山へ行きます。', '山へいきます')).toEqual([])
    expect(hunks('山へ行きます。', 'えっと、山へ行きます')).toEqual([])
    expect(hunks('山へ行きます。', '今日はピザを食べたいです')).toEqual([])
    expect(bitsOf('山へ行きます。')).toEqual([{ t: '山へ行きます。' }])
  })
})

class FakeWs {
  static OPEN = 1
  static last: FakeWs
  static n = 0
  readyState = 0
  sent: string[] = []
  onopen?: () => void
  onclose?: (e: { reason: string; code: number }) => void
  onmessage?: (e: { data: string }) => void
  constructor() {
    FakeWs.last = this
    const first = ++FakeWs.n === 1
    setTimeout(() => {
      if (h.refuse && first) { this.readyState = 3; this.onclose?.({ reason: 'Unknown name "languageCodes"', code: 1007 }); return }
      this.readyState = 1; this.onopen?.(); this.say({ setupComplete: {} })
    }, 5)
  }
  send(s: string) { this.sent.push(s) }
  close() { this.readyState = 3 }
  say(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }) }
}
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const content = (c: object) => FakeWs.last.say({ serverContent: c })
const audio = { modelTurn: { parts: [{ inlineData: { data: 'AAAA', mimeType: 'audio/pcm;rate=24000' } }] } }
let snap: Snapshot
async function open() {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 2, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x } } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(40)
  content({ outputTranscription: { text: 'この店はどうですか？' }, turnComplete: true })
  return s
}
async function talk(heard: string, check: Partial<CheckResult>) {
  h.check = { lang: 'ja', ...check }
  for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
  content({ inputTranscription: { text: heard } })
  for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
  content({ ...audio, outputTranscription: { text: 'そうですか。' } })
  await go(50)
  content({ turnComplete: true })
  await go(50)
}
const fault = { heard: 'この店は高いをです', verdict: 'big' as const, type: 'particule', point: 'を', said: '高いをです', correct: 'この店は高いです。', fr: 'Ce magasin est cher.', explain: 'pas de を' }

describe('v1.74 — pendant l’appel', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); Object.assign(h, { calls: [], pick: 0, langs: false, refuse: false }); FakeWs.n = 0 })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  it('« を » de trop, que Google n’a pas écrit : réécouté, confirmé, repris, et gardé au bilan', async () => {
    h.pick = 1
    const s = await open()
    await talk('この店は高いです。', fault)
    const v = h.calls.filter((c) => c.b.pair)
    expect(v).toHaveLength(1)
    expect(v[0].b.pair).toEqual(['この店は高いをです', 'この店は高いです'])
    expect(snap.pauses).toBe(1)
    expect(snap.lines.find((l) => l.who === 'me')?.heard).toBe('この店は高いをです')
    await s.stop()
    expect(snap.errors.map((e) => e.correct)).toEqual(['この店は高いです。'])
    expect(snap.settled).toEqual({ n: 1, ok: 1 })
  })
  it('la réécoute donne raison à Google : Sora n’est pas interrompue, rien n’est montré', async () => {
    h.pick = 2
    const s = await open()
    await talk('この店は高いです。', fault)
    expect(snap.pauses).toBeUndefined()
    expect(snap.lines.find((l) => l.who === 'me')?.heard).toBeUndefined()
    await s.stop()
    expect(snap.errors).toEqual([])
  })
  it('Google refuse l’indication des langues : la même séance s’ouvre sans elle', async () => {
    h.langs = h.refuse = true
    const s = await open()
    expect(h.calls.filter((c) => c.a === 'token').map((c) => c.b.langs)).toEqual([true, false])
    expect(snap.status).toBe('listening')
    await s.stop()
  })
})

// ───────── Micro ─────────
const RATE = 16000
const chunk = (rms: number, f = 900, n = 0) => { const a = new Int16Array(1600); for (let i = 0; i < 1600; i++) a[i] = Math.round(Math.sin((2 * Math.PI * f * (i + n * 1600)) / RATE) * rms * Math.SQRT2 * 32767); return a.buffer }
describe('v1.74 — le micro', () => {
  it('le bruit régulier de la route n’est plus pris pour sa voix, sa voix par-dessus oui', () => {
    const ear = new RoomEar()
    for (let i = 0; i < 20; i++) ear.hear(chunk(0.05, 900, i), 0.07)
    expect(ear.hear(chunk(0.05), 0.07)).toBe(false)
    ear.hear(chunk(0.16), 0.23)
    expect(ear.hear(chunk(0.16), 0.23)).toBe(true)
  })
  it('un choc isolé ne compte pas, une voix basse dans le calme oui, et elle part plus forte sans saturer', () => {
    const ear = new RoomEar()
    for (let i = 0; i < 20; i++) ear.hear(chunk(0.001), 0.002)
    expect(ear.hear(chunk(0.2), 0.3)).toBe(false)
    for (let i = 0; i < 8; i++) ear.hear(chunk(0.001), 0.002)
    let got = false
    for (let i = 0; i < 15; i++) got = ear.hear(chunk(0.02), 0.03)
    expect(got).toBe(true)
    expect(ear.gain).toBeGreaterThan(2)
    expect(ear.gain).toBeLessThanOrEqual(4)
    ear.boost(chunk(0.02))
    const loud = new Int16Array(ear.boost(chunk(0.5)))
    expect(Math.max(...loud)).toBeLessThanOrEqual(32767)
    expect(Math.min(...loud)).toBeLessThan(-20000)
  })
  it('le filtre garde la voix et retire ce qui se replierait dessus (48 et 44,1 kHz)', () => {
    for (const sr of [48000, 44100]) {
      const level = (f: number) => {
        let Cap!: new () => { port: unknown; process(i: Float32Array[][]): boolean }
        const got: number[] = []
        class P { port = { postMessage: (m: { pcm: ArrayBuffer }) => got.push(...new Int16Array(m.pcm)) } }
        new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', WORKLET)(P, (_: string, c: typeof Cap) => { Cap = c }, sr)
        const c = new Cap()
        for (let b = 0; b < 200; b++) c.process([[Float32Array.from({ length: 128 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * (b * 128 + i)) / sr))]])
        expect(Math.abs(got.length - Math.floor((200 * 128 * 16000) / sr))).toBeLessThan(1700)
        return Math.sqrt(got.slice(400).reduce((a, x) => a + (x / 32768) ** 2, 0) / (got.length - 400)) / (0.5 / Math.SQRT2)
      }
      expect(level(1000)).toBeGreaterThan(0.97)
      expect(level(5000)).toBeGreaterThan(0.9)
      expect(level(12000)).toBeLessThan(0.01)
    }
  })
})

// ───────── La note ─────────
const good = { understand: 3, japanese: 3, correct: 2, variety: 2, autonomy: 3, good: 'Bien', work: 'は et が' }
const job = (d: number): EvalJob => ({ d, j: 'N4', tries: 0, noted: true, body: {} })
const log = (d: number, p: Partial<SessionLog> = {}): SessionLog => ({ d, scene: 'libre', sec: 600, turns: 9, errors: 0, goals: 0, level: 2, mode: 'fluide', j: 'N4', ...p })
const keepPage = async (_: Page) => {}
const txt = ['# Libre', 'phrases reprises des idées : 2 sur 8', ...Array.from({ length: 8 }, (_, i) => `S: 質問${i}\nA: 山が${i}好きです。`), '! particule を : 山を好き → 山が好き (が avec 好き)', 'idées montrées : a / b / c'].join('\n')

describe('v1.74 — une note à chaque conversation', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } })
  })
  afterEach(() => vi.unstubAllGlobals())
  it('réserve vide 5 fois de suite : la note attend toujours, puis arrive', async () => {
    for (let i = 1; i <= 5; i++) queueEval(job(i))
    const ask = vi.fn(async () => { throw new KaiwaError(QUOTA) })
    for (let i = 0; i < 5; i++) await flushEvals(ask, keepPage)
    expect(ask).toHaveBeenCalledTimes(5) // une seule demande par essai, pas une par note
    expect(pendingEvals()).toEqual([1, 2, 3, 4, 5])
    store['kioku:kaiwa:mem'] = JSON.stringify({ ...emptyMemory(), sessions: [1, 2, 3, 4, 5].map((d) => log(d)) })
    const m = await flushEvals(async () => good, keepPage)
    expect(m?.sessions.every((s) => s.ev?.n === 13)).toBe(true)
    expect(pendingEvals()).toEqual([])
  })
  it('une vraie mauvaise réponse n’est pas redemandée sans fin', async () => {
    queueEval(job(1))
    for (let i = 0; i < 3; i++) await flushEvals(async () => ({}), keepPage)
    expect(pendingEvals()).toEqual([])
  })
  it('une conversation perdue est retrouvée dans son texte, une seule fois', async () => {
    const now = 1_798_701_300_000
    const d = now - 3600_000
    h.logs = [{ started_at: new Date(d - 600_000).toISOString(), scene: 'libre', sec: 598, txt }]
    const m = { ...emptyMemory(), sessions: [log(d), log(d - 9 * 86400_000), log(d + 1000, { turns: 2 })] }
    expect(await catchNotes(m, now)).toBe(1)
    expect(pendingEvals()).toEqual([d])
    store['kioku:kaiwa:evals'] = '[]'
    expect(await catchNotes(m, now)).toBe(0)
  })
  it('la demande refaite garde les fautes et la part des idées lues', () => {
    const j = jobFromLog(log(1), txt)!
    expect(j.aid).toMatchObject({ t: 8, c: 2 })
    expect(j.body.errors).toEqual([{ said: '山を好き', correct: '山が好き' }])
    expect(j.body.hints).toBe(1)
    expect(jobFromLog(log(1), 'A: はい')).toBeNull()
    expect(jobFromLog(log(1), `${txt}\ncoupures réseau : 10 s : x / 20 s : y`)).toBeNull()
  })
  it('l’écran « Tes notes » montre la note, et celles qui attendent', () => {
    const list = notesOf([log(1), log(2, { ev: { j: 'N4', s: [3, 3, 2, 2, 3], n: 13, good: 'Bien', work: 'は' } }), log(3)], [3])
    expect(list.map((x) => x.l.d)).toEqual([3, 2])
    const out = renderToStaticMarkup(createElement(Notes, { list }))
    expect(out).toContain('13/20')
    expect(out).toContain('en attente')
  })
})

describe('v1.74 — version et sauvegarde', () => {
  it('version, copie, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP74)) safeSet(LS_BACKUP74, raw)')
    expect(storeSrc).toContain('safeGet(LS_BACKUP74) ?? safeGet(LS_BACKUP731)')
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    const phone = { ...old, custom: { c1: { id: 'c1', t: 5, jp: '駅', kana: 'えき', fr: 'gare' } } }
    expect(old.v).toBe(1)
    expect(mergeStates(old, phone).custom.c1.jp).toBe('駅')
    expect(mergeStates(phone, old).custom.c1.jp).toBe('駅')
  })
})
