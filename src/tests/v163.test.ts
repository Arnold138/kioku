import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
const h = vi.hoisted(() => ({ online: true, playing: false, tokens: 0, checks: 0, heard: 'はい' as string, mic: null as null | ((pcm: ArrayBuffer, peak: number) => void) }))
vi.mock('../lib/kaiwa/api', () => {
  class KaiwaError extends Error { constructor(m: string, public kind = 'other') { super(m) } }
  return {
    KaiwaError, reportUsage: async () => ({}),
    call: async (action: string) => {
      if (action === 'check') { h.checks++; return { heard: h.heard, lang: h.heard ? 'ja' : 'none', verdict: 'ok' } }
      if (action !== 'token') return {}
      if (!h.online) throw new KaiwaError('Pas de réseau.', 'network')
      h.tokens++
      return { wsUrl: 'ws://x', setup: { setup: {} }, maxSec: 840 }
    },
  }
})
vi.mock('../lib/kaiwa/audio', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/audio')>()),
  newAudioContext: () => ({ state: 'running', resume: async () => {} }),
  openMic: async (cb: (pcm: ArrayBuffer, peak: number) => void) => { h.mic = cb; return { stop() {} } },
  Player: class { get playing() { return h.playing } unlock = async () => {}; push() { h.playing = true } flush() {} stop() { h.playing = false } close() {} level() { return 0 } },
}))
import { KaiwaSession, type SessionOpts, type Snapshot } from '../lib/kaiwa/session'
import { CarEar } from '../lib/kaiwa/carear'
import { carTalk } from '../lib/kaiwa/car'
import { toLogText } from '../lib/kaiwa/log'
import { hearAnswer, judge, tripNote, type Take } from '../lib/kaiwa/trip'
import { drillCards } from '../lib/kaiwa/cardrill'
import { tripText } from '../components/Kaiwa'

class FakeWs {
  static OPEN = 1
  static all: FakeWs[] = []
  readyState = 0
  bufferedAmount = 0
  sent: string[] = []
  onopen?: () => void
  onclose?: (e: { reason: string }) => void
  onmessage?: (e: { data: string }) => void
  constructor() { FakeWs.all.push(this); setTimeout(() => { this.readyState = 1; this.onopen?.(); this.say({ setupComplete: {} }) }, 5) }
  send(s: string) { this.sent.push(s) }
  close() { this.readyState = 3 }
  say(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }) }
  drop() { this.readyState = 3; this.onclose?.({ reason: '' }) }
}
const ws = () => FakeWs.all[FakeWs.all.length - 1]
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const says = (text: string) => ws().say({ serverContent: { outputTranscription: { text }, turnComplete: true } })
const all = () => FakeWs.all.flatMap((w) => w.sent).join('\n')

let snap: Snapshot
async function open(o: Partial<SessionOpts> = {}) {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 1, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x }, car: true, start: 'OUVERTURE', ...o } as SessionOpts)
  void s.start()
  await go(30)
  return s
}
let phase = 0
/** 100 ms : la route (100 Hz) et la voix (1 kHz), chacune à son volume */
const sound = (road: number, voice: number) => {
  const at = phase
  phase += 1600
  return Int16Array.from({ length: 1600 }, (_, i) => Math.round(Math.max(-1, Math.min(1, Math.SQRT2 * (road * Math.sin(((at + i) * 2 * Math.PI * 100) / 16000) + voice * Math.sin(((at + i) * 2 * Math.PI) / 16)))) * 32767)).buffer
}
const mic = async (sec: number, road: number, voice = 0) => { for (let i = 0; i < Math.round(sec * 10); i++) { h.mic!(sound(road, voice), 0.1); await go(100) } }
const take = (p: Partial<Take>): Take => ({ id: '1', at: 1, jp: '二人です。', kana: 'ふたり です', fr: 'On est deux.', ...p })

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeWs)
  FakeWs.all = []
  phase = 0
  Object.assign(h, { online: true, playing: false, tokens: 0, checks: 0, heard: 'はい', mic: null })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.63 — la voix malgré la route', () => {
  it('un grondement deux fois plus fort que la voix ne la cache plus', () => {
    const ear = new CarEar()
    for (let i = 0; i < 40; i++) ear.learn(sound(0.1, 0.001))
    const types: string[] = []
    for (let i = 0; i < 12; i++) types.push(ear.feed(sound(0.1, 0.05))?.type ?? '')
    for (let i = 0; i < 16; i++) types.push(ear.feed(sound(0.1, 0.001))?.type ?? '')
    expect(types).toContain('start')
    expect(types).toContain('end')
  })
  it('la route seule, même qui varie, ne déclenche rien', () => {
    const ear = new CarEar()
    const types = Array.from({ length: 100 }, (_, i) => ear.feed(sound(0.06 + (i % 5) * 0.02, 0.002))?.type)
    expect(types.every((t) => t === undefined)).toBe(true)
  })
  it('il parle trop bas : Sora le dit, une seule fois de suite', async () => {
    const s = await open()
    says('こんにちは。 Bonjour.')
    await go(9000)
    says('元気ですか。 Tu vas bien ?')
    await mic(3, 0.03, 0.006)
    await mic(1.2, 0.03, 0.0115)
    await mic(1.6, 0.03, 0.006)
    expect(all()).toContain('pas bien entendu')
    expect(snap.unheard).toBe(1)
    says("Je ne t'ai pas bien entendu, redis-le un peu plus fort.")
    await mic(2, 0.03, 0.006)
    await mic(1.2, 0.03, 0.0115)
    await mic(1.6, 0.03, 0.006)
    expect(snap.unheard).toBe(1)
    await s.stop()
  })
  it('une phrase envoyée mais comprise par personne : Sora ne répond pas au hasard', async () => {
    h.heard = ''
    const s = await open()
    says('元気ですか。 Tu vas bien ?')
    await go(9000)
    await mic(2, 0.03, 0.002)
    await mic(1.5, 0.03, 0.1)
    await mic(2, 0.03, 0.002)
    expect(snap.unheard).toBe(1)
    await s.stop()
  })
})

describe('v1.63 — en voiture, le correcteur travaille', () => {
  it('réplique + traduction = la scène ; explication = du français', () => {
    expect(carTalk("冷たいお茶、どうですか？ Du thé froid, ça te dit ?")).toBe(true)
    expect(carTalk('On reprend ! 冷たいお茶、どうですか？')).toBe(true)
    expect(carTalk("Attends, petite pause. Il faut dire : 「暑かったです。」 Redis-la.")).toBe(false)
    expect(carTalk('Il faut dire : 暑かったです。 Redis-la.')).toBe(false)
    expect(carTalk("Pas de souci, on reste concentrés sur la route.")).toBe(false)
  })
  it('la traduction de Sora n’éteint plus le correcteur', async () => {
    const s = await open()
    await go(5000)
    says('元気ですか。 Tu vas bien ?')
    expect(snap.explaining).toBeFalsy()
    await go(5000)
    await mic(1.5, 0.03, 0.002)
    await mic(1.5, 0.03, 0.1)
    await mic(2, 0.03, 0.002)
    expect(h.checks).toBe(1)
    await s.stop()
  })
})

describe('v1.63 — trajet sans réseau', () => {
  it('départ en zone blanche : la révision commence, puis Sora ouvre la conversation au retour', async () => {
    h.online = false
    const s = await open()
    await go(3000)
    expect(snap.status).toBe('connecting')
    expect(snap.offline).toBe(true)
    let n = 0
    s.offlineMic = () => { n++ }
    await mic(1, 0.03, 0.05)
    expect(n).toBe(10)
    h.online = true
    s.network(true)
    await go(12_000)
    expect(snap.offline).toBe(false)
    expect(ws().sent.join()).toContain('OUVERTURE')
    expect(ws().sent.join()).not.toContain('Le réseau avait coupé')
    await s.stop()
  })
  it('hors voiture, un départ sans réseau reste une erreur claire', async () => {
    h.online = false
    const s = await open({ car: undefined })
    expect(snap.status).toBe('error')
    expect(snap.errorKind).toBe('network')
    await s.stop()
  })
  it('retour du réseau : Sora relit ses phrases, micro fermé, puis reprend la conversation', async () => {
    const done = take({ verdict: 'faute', heard: '二人ます', correct: '二人です。', explain: 'ます ne va pas ici.' })
    const told = vi.fn(async () => {})
    const s = await open({ trip: { waiting: async () => 1, correct: () => new Promise((ok) => setTimeout(() => ok([done]), 3000)), told } })
    says('こんにちは。 Bonjour.')
    ws().drop()
    await go(1000)
    expect(all()).toContain('Je regarde tes phrases')
    says('Je suis là. Je regarde tes phrases.')
    await mic(2, 0.03, 0.05)
    expect(snap.hearing).toBe(false)
    await go(2000)
    const last = ws().sent[ws().sent.length - 1]
    expect(last).toContain('二人ます')
    expect(last).toContain('On reprend')
    expect(told).toHaveBeenCalledWith([done])
    expect(snap.explaining).toBeFalsy()
    await s.stop()
  })
  it('le réseau repart pendant la relecture : rien n’est marqué comme dit', async () => {
    const told = vi.fn(async () => {})
    const s = await open({ trip: { waiting: async () => 1, correct: () => new Promise((ok) => setTimeout(() => ok([take({ verdict: 'juste', heard: 'x' })]), 3000)), told } })
    ws().drop()
    await go(1000)
    h.online = false
    ws().drop()
    await go(6000)
    expect(told).not.toHaveBeenCalled()
    h.online = true
    s.network(true)
    await go(1000)
    says('Je suis là. Je regarde tes phrases.')
    await go(12_000)
    expect(told).toHaveBeenCalledTimes(1)
    await s.stop()
  })
  it('le correcteur ne répond pas : la conversation reprend quand même', async () => {
    const s = await open({ trip: { waiting: async () => 1, correct: () => new Promise(() => {}), told: async () => {} } })
    ws().drop()
    await go(500)
    says('Je suis là. Je regarde tes phrases.')
    await go(17_000)
    expect(ws().sent.join()).toContain('On reprend')
    await s.stop()
  })
  it('sa réponse : début, fin, et silence', async () => {
    let cb = null as ((p: ArrayBuffer) => void) | null
    const ear = new CarEar()
    for (let i = 0; i < 30; i++) ear.learn(sound(0.03, 0.002))
    const io = { mic: (f: typeof cb) => { cb = f }, on: () => true }
    const p = hearAnswer(ear, io, 5000)
    for (let i = 0; i < 35; i++) { cb?.(sound(0.03, i > 5 && i < 18 ? 0.1 : 0.002)); await go(100) }
    expect((await p)!.length).toBeGreaterThan(12)
    expect(cb).toBeNull()
    const q = hearAnswer(ear, io, 5000)
    await go(5300)
    expect(await q).toBeNull()
  })
  it('verdicts, texte de la liste et note pour Sora', () => {
    const c = take({})
    expect(judge({ heard: '', lang: 'none' }, c).verdict).toBe('rien')
    expect(judge({ heard: 'je sais pas', lang: 'fr' }, c).verdict).toBe('rien')
    expect(judge({ heard: '二人です', lang: 'ja', verdict: 'big', correct: '二人でございます' }, c).verdict).toBe('juste')
    expect(judge({ heard: '二人ます', lang: 'ja', verdict: 'big', correct: '二人です' }, c)).toMatchObject({ verdict: 'faute', correct: '二人です' })
    expect(tripText([take({}), take({})])).toContain('2 phrases à corriger')
    expect(tripText([take({ verdict: 'juste' }), take({ verdict: 'faute' }), take({ verdict: 'rien' })])).toBe('1 juste sur 2')
    expect(tripNote([take({ verdict: 'rien' })])).toBe('')
    expect(tripNote([1, 2, 3].map((i) => take({ verdict: 'faute', heard: `faute${i}`, correct: 'x' })))).not.toContain('faute1')
  })
  it('au volant, les phrases courtes d’abord', () => {
    const n = drillCards('libre').slice(0, 15).map((c) => c.kana.replace(/\s/g, '').length)
    expect(Math.max(...n)).toBeLessThanOrEqual(14)
  })
  it('le journal dit que c’était en voiture', async () => {
    const s = await open()
    s.noteTake()
    expect(toLogText({ id: 'a', at: 1, scene: 'libre', title: 'Libre', rep: 1, mode: 'fluide', version: '1.63.0', car: true }, s.snapshot)).toContain('phrases dites sans réseau : 1')
    await s.stop()
  })
})

describe('v1.63 — version et sauvegarde', () => {
  it('version, copie de sécurité, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP63) ?? safeGet(LS_BACKUP62)')
    const old = sanitize({ ...emptyState(), ach: { 'x:1': 5 } })
    expect(old.v).toBe(1)
    for (const m of [mergeStates(old, emptyState()), mergeStates(emptyState(), old)]) expect(m.ach['x:1']).toBe(5)
  })
})
