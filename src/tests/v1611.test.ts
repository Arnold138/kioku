import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import kaiwaSrc from '../components/Kaiwa.tsx?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { isBye } from '../lib/kaiwa/mission'
import { toLogText } from '../lib/kaiwa/log'
import { buildPrompt, closeNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { ALL_SCENES } from '../lib/kaiwa/scenes'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, playing: false, online: true, maxSec: 840,
  tokens: [] as Array<Record<string, unknown>>, strict: [] as Array<Record<string, unknown>>,
}))
vi.mock('../lib/kaiwa/api', () => {
  class KaiwaError extends Error { constructor(m: string, public kind = 'other') { super(m) } }
  return {
    KaiwaError,
    reportUsage: async () => ({}),
    call: async (action: string, body: Record<string, unknown>) => {
      if (action === 'check') return h.check
      if (action === 'strict') return h.strict.shift() ?? { heard: '', reply: 'はい。', lang: 'ja', kana: 'はい。', level: 2 }
      if (action !== 'token') return {}
      h.tokens.push(body)
      if (!h.online) throw new KaiwaError('Pas de réseau.', 'network')
      return { wsUrl: 'ws://x', setup: {}, maxSec: h.maxSec }
    },
  }
})
vi.mock('../lib/kaiwa/audio', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/audio')>()),
  newAudioContext: () => ({ state: 'running', resume: async () => {} }),
  openMic: async (cb: (pcm: ArrayBuffer, peak: number) => void) => { h.mic = cb; return { stop() {} } },
  Player: class { speed = 1; get playing() { return h.playing } unlock = async () => {}; push() {} flush() {} stop() {} close() {} level() { return 0 } },
}))
import { toBase64 } from '../lib/kaiwa/audio'
import { IDLE_MSG, KaiwaSession, LOST_MSG, type Snapshot } from '../lib/kaiwa/session'

class FakeWs {
  static OPEN = 1
  static all: FakeWs[] = []
  readyState = 0
  bufferedAmount = 0
  sent: string[] = []
  onopen?: () => void
  onclose?: (e: { code: number; reason: string }) => void
  onmessage?: (e: { data: string }) => void
  constructor() {
    FakeWs.all.push(this)
    setTimeout(() => { this.readyState = 1; this.onopen?.(); this.say({ setupComplete: {} }) }, 300)
  }
  send(s: string) { this.sent.push(s) }
  close() { this.readyState = 3 }
  say(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }) }
  drop(reason = '', code = 1006) { this.readyState = 3; this.onclose?.({ code, reason }) }
}
const ws = () => FakeWs.all[FakeWs.all.length - 1]
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const content = (c: object) => ws().say({ serverContent: c })
const audio = { modelTurn: { parts: [{ inlineData: { data: 'AAAA', mimeType: 'audio/pcm;rate=24000' } }] } }
const sent = (t: string) => ws().sent.filter((x) => x.includes(t)).length
/** 100 ms de micro, reconnaissable à sa valeur */
const pcm = (v: number) => new Int16Array(1600).fill(v).buffer
const b64 = (v: number) => toBase64(pcm(v))

let snap: Snapshot
async function open(p: object = {}) {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 2, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x }, ...p } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(400)
  content({ outputTranscription: { text: '山で何をしましたか？' }, turnComplete: true })
  ws().say({ sessionResumptionUpdate: { resumable: true, newHandle: 'H1' } })
  return s
}
async function voice(n: number, v = 7) { for (let i = 0; i < n; i++) { h.mic!(pcm(v), 0.3); await go(100) } }
async function hush(n: number) { for (let i = 0; i < n; i++) { h.mic!(pcm(0), 0); await go(100) } }
async function talk(heard: string, reply: string, goals: Array<{ n: number }> = []) {
  h.check = { lang: 'ja', heard, verdict: 'ok', goals }
  await voice(10)
  content({ inputTranscription: { text: heard } })
  await hush(12)
  content({ ...audio, outputTranscription: { text: reply } })
  await go(50)
  content({ turnComplete: true })
  await go(50)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeWs)
  FakeWs.all = []
  Object.assign(h, { mic: null, check: null, playing: false, online: true, maxSec: 840, tokens: [], strict: [] })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.61.1 — Google change de connexion toutes les 10 min', () => {
  it('il est en train de parler : rien ne se termine, sa phrase arrive entière à Sora', async () => {
    const s = await open()
    ws().say({ goAway: { timeLeft: '50s' } })
    await go(500)
    // il n'avait rien dit : le changement se fait tout de suite
    expect(FakeWs.all).toHaveLength(2)
    expect(h.tokens[1]).toMatchObject({ resume: true, handle: 'H1' })
    expect(snap.status).toBe('listening')
    // cette fois il parle, et Google ferme avant la fin de sa phrase
    await voice(5, 11)
    content({ inputTranscription: { text: '昨日は' } })
    ws().drop('', 1001)
    await voice(6, 12)
    expect(snap.status).toBe('listening')
    expect(FakeWs.all).toHaveLength(3)
    expect(sent(b64(11))).toBe(5) // le début, déjà dit avant la coupure
    expect(sent(b64(12))).toBeGreaterThanOrEqual(5)
    expect(sent('On reprend')).toBe(0)
    content({ inputTranscription: { text: '昨日は山へ行きました。' } })
    expect(snap.lines.filter((l) => l.who === 'me').map((l) => l.text)).toEqual(['昨日は山へ行きました。'])
    expect(snap.swaps).toHaveLength(2)
    expect(snap.cuts).toBeUndefined() // rien d'entendu : la note de la séance reste valable
    await s.stop()
  })
  it('prévenu pendant sa phrase : on attend la réponse de Sora avant de changer', async () => {
    const s = await open()
    await voice(5)
    ws().say({ goAway: { timeLeft: '50s' } })
    await go(1000)
    expect(FakeWs.all).toHaveLength(1)
    await talk('山へ行きました。', 'いいですね。')
    await go(500)
    expect(FakeWs.all).toHaveLength(2)
    expect(snap.lines.map((l) => l.text)).toEqual(['山で何をしましたか？', '山へ行きました。', 'いいですね。'])
    expect(ws().sent.some((x) => x.includes(b64(7)))).toBe(false) // déjà répondu : pas renvoyé
    await s.stop()
  })
  it('Sora coupée au milieu de sa réplique : elle reprend', async () => {
    const s = await open()
    content({ ...audio, outputTranscription: { text: '僕は' } })
    ws().drop()
    await go(500)
    expect(sent('On reprend')).toBe(1)
    await s.stop()
  })
  it('mode Appuyer : le bouton tenu pendant le changement ne casse rien', async () => {
    const s = await open({ ptt: true })
    s.pressStart()
    await voice(3)
    ws().drop()
    await voice(2)
    s.pressEnd()
    await go(500)
    const x = ws().sent.join('|')
    expect(x.indexOf('activityStart')).toBeGreaterThan(-1)
    expect(x.indexOf('activityEnd')).toBeGreaterThan(x.lastIndexOf(b64(7)))
    await s.stop()
  })
  it('25 minutes de suite, sans fin toute seule ; puis la limite attend la fin de sa phrase', async () => {
    const s = await open()
    for (let i = 0; i < 25; i++) { if (i % 9 === 8) ws().say({ goAway: { timeLeft: '50s' } }); await talk('はい、山が好きです。', 'へえ。'); await go(57_000) }
    expect(snap.elapsed).toBeGreaterThan(1400)
    expect(snap.status).toBe('listening')
    await s.stop()
    h.maxSec = 60 // il ne reste qu'une minute ce mois-ci
    const t = await open()
    await go(57_000)
    await voice(60)
    expect(snap.status).toBe('listening')
    await talk('終わりです。', 'はい。')
    await go(1500)
    expect(snap).toMatchObject({ status: 'ended', why: 'temps' })
    await t.stop()
  })
  it('réseau vraiment perdu : Kioku réessaie, revient, ou le dit clairement', async () => {
    const s = await open()
    h.online = false
    ws().drop()
    await go(3000)
    expect(snap.offline).toBe(true)
    h.online = true
    await go(5000)
    expect(snap.offline).toBe(false)
    expect(sent('On reprend')).toBe(1)
    expect(snap.cuts).toHaveLength(1)
    h.online = false
    ws().drop()
    await go(60_000)
    expect(snap).toMatchObject({ status: 'error', dropped: true, error: LOST_MSG })
    await s.stop()
  })
  it('Google raccroche en boucle : pas de reconnexion sans fin', async () => {
    await open()
    for (let i = 0; i < 6; i++) { ws().drop('x', 1008); await go(500) }
    expect(FakeWs.all.length).toBeLessThanOrEqual(4)
    expect(snap.error).toBe(LOST_MSG)
  })
  it('téléphone oublié : pause au bout de 5 minutes', async () => {
    await open()
    await go(4 * 60_000)
    expect(snap.status).toBe('listening')
    await go(70_000)
    expect(snap.error).toBe(IDLE_MSG)
  })
})

describe('v1.61.1 — les objectifs remplis ne finissent plus la conversation', () => {
  const goals = ['Demander un plat', 'Demander le prix', 'Payer']
  it('Direct : un seul objectif, puis les trois, et Sora qui appelle end_scene : on continue', async () => {
    const s = await open({ goals, closing: true })
    await talk('ラーメンをください。', 'はい。', [{ n: 1 }])
    await go(20_000)
    expect(snap).toMatchObject({ status: 'listening', goals: [1] })
    await talk('いくらですか、これ。', '八百円です。', [{ n: 2 }, { n: 3 }])
    expect(snap.mission).toBe(true)
    ws().say({ toolCall: { functionCalls: [{ id: '1', name: 'end_scene', args: { summary: 'x' } }] } })
    await go(60_000)
    await talk('おいしいです。', 'よかった！')
    expect(snap.status).toBe('listening')
    await s.stop()
    expect(snap.why).toBe('bouton')
  })
  it('Pas à pas : « scène finie » dans la réponse de Sora ne raccroche plus ; son au revoir, si', async () => {
    const r = (heard: string, reply: string, end: boolean) => ({ heard, reply, lang: 'ja', kana: reply, level: 2, scene_end: end })
    h.strict = [r('', 'いらっしゃいませ。', false), r('ラーメンをください。', 'はい。', true), r('さようなら。', 'さようなら。', true)]
    const s = new KaiwaSession({ mode: 'strict', ptt: false, system: 's', level: 2, runs: new Set<string>(), jlpt: 'N5', onUpdate: (x: Snapshot) => { snap = x } } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
    void s.start()
    await go(100)
    await voice(5); await hush(25)
    expect(snap.sceneEnded).toBe(true)
    await go(10_000)
    expect(snap.status).toBe('listening')
    await voice(5); await hush(25)
    expect(snap.bye).toBe(true)
    await go(5000)
    expect(snap).toMatchObject({ status: 'ended', why: 'au revoir' })
  })
  it('consignes : aucune scène ne demande à Sora de conclure', () => {
    for (const mode of ['fluide', 'strict'] as const) for (const scene of ALL_SCENES) {
      const p = buildPrompt({ scene, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode, now: 0, jlpt: 'N5' } as PromptCtx)
      expect(p, scene.id).not.toMatch(/[Dd]ès que les objectifs sont atteints/)
      expect(p, scene.id).toContain('dit au revoir')
    }
    expect(closeNote()).toContain('Ne conclus pas')
  })
  it('à l’écran : un message, et le bouton du bilan à part', () => {
    expect(kaiwaSrc).toContain('<b>Objectifs remplis</b>Continue, ou dis au revoir pour partir.')
    expect(kaiwaSrc).not.toContain('className="kw-done" onClick')
  })
})

describe('v1.61.1 — c’est lui qui dit au revoir', () => {
  it('Sora répond, finit de parler, puis la conversation se ferme', async () => {
    await open()
    await talk('ありがとうございます。またね！', 'またね！')
    expect(snap).toMatchObject({ status: 'listening', bye: true })
    h.playing = true // sa voix joue encore
    await go(8000)
    expect(snap.status).toBe('listening')
    h.playing = false
    await go(4500)
    expect(snap).toMatchObject({ status: 'ended', why: 'au revoir' })
  })
  it('il reparle, ou touche « Continuer » : on reste', async () => {
    const s = await open()
    await talk('じゃあね。', 'またね！')
    await go(1000)
    await voice(3)
    content({ inputTranscription: { text: 'あ、ちょっと' } })
    expect(snap.bye).toBeUndefined()
    await go(10_000)
    expect(snap.status).toBe('listening')
    await talk('さようなら。', 'またね！')
    expect(snap.bye).toBe(true)
    s.keepTalking()
    await go(10_000)
    expect(snap.status).toBe('listening')
    await s.stop()
  })
  it('vrais et faux au revoir', () => {
    for (const t of ['さようなら', 'じゃあ、またね！', 'また明日。', 'では、また。', 'またね、ソラ。ありがとう！', 'おやすみなさい', 'Au revoir, merci !', 'Merci Sora, à bientôt', 'バイバイ〜', 'また話しましょう。']) expect(isBye(t), t).toBe(true)
    for (const t of ['', 'ありがとうございます。', 'また明日行きます。', '映画はまた今度', '明日はお休みです', 'comment on dit au revoir', 'さようならって何ですか', '「さようなら」と言いました', 'またね？', '山が好きです', 'もう一日頑張りましょう。ありがとうございます。']) expect(isBye(t), t).toBe(false)
  })
})

describe('v1.61.1 — journal, version et sauvegarde', () => {
  it('le journal dit pourquoi ça s’est fini', async () => {
    const s = await open()
    ws().drop('bye', 1011)
    await go(500)
    await s.stop()
    const t = toLogText({ id: 'x', at: 0, scene: 'libre', title: 'L', rep: 1, mode: 'fluide', version: APP_VERSION }, snap)
    expect(t).toMatch(/connexions reprises : \d+ s : fermée \(1011 bye\)/)
    expect(t).toContain('fin : bouton')
  })
  it('version, copie de sécurité, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP611) ?? safeGet(LS_BACKUP61)')
    const old = sanitize({ ...emptyState(), ach: { 'x:1': 5 } })
    expect(old.v).toBe(1)
    for (const m of [mergeStates(old, emptyState()), mergeStates(emptyState(), old)]) expect(m.ach['x:1']).toBe(5)
  })
})
