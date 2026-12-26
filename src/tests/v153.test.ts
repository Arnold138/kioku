import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { GameWatch, OBJECTS, SPOTS } from '../lib/kaiwa/activities'
import { evalJob, evOf, toEvaluation } from '../lib/kaiwa/estimate'
import { toLogText } from '../lib/kaiwa/log'
import { sanitizeMemory } from '../lib/kaiwa/memory'
import { aidOf, copied, oral } from '../lib/kaiwa/oral'
import type { CheckResult } from '../lib/kaiwa/struggle'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, calls: [] as string[], hints: [] as unknown[],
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


const marks = (n: number) => ({ understand: n, japanese: n, correct: n, variety: n, autonomy: n, good: '', work: '' })
const HINT = { start: '次は…', full: '次はカレーを作りたいです。', kana: 'つぎはカレーをつくりたいです。', fr: '', words: [] }

describe('v1.53 — les points de l’oral', () => {
  it('ses vraies phrases du 26/12 sont recollées', () => {
    expect(oral('ジャガイモとニンジンとピーマン。を入れます。')).toBe('ジャガイモとニンジンとピーマンを入れます。')
    expect(oral('はい、フランス語のクロード。を話しました。')).toBe('はい、フランス語のクロードを話しました。')
    expect(oral('野菜。が好きです。')).toBe('野菜が好きです。')
    expect(oral('僕は、昨日。山へ行きました。')).toBe('僕は、昨日、山へ行きました。')
  })
  it('les vraies fins de phrase restent', () => {
    for (const t of ['はい、よく作ります。美味しいですから。野菜はいいです。', 'はい、よく食べます。でも最近はラーメンは食べません。', 'はい、分かった。そして野菜は体にいいです。', 'ラーメンが好き。とても美味しいです。', 'もう一度。お願いします。', 'はい。もう食べました。', 'Bonjour. Je suis là.']) expect(oral(t).split('。').length, t).toBeGreaterThanOrEqual(t === 'もう一度。お願いします。' ? 2 : t.split('。').length)
  })
})

describe('v1.53 — idées lues ou phrase à lui', () => {
  it('mot pour mot, avec ou sans « はい » et ponctuation : recopiée', () => {
    expect(copied('うん。野菜がたくさん入っているカレーを、作りたいです。', ['野菜がたくさん入っているカレーを作りたいです。'])).toBeGreaterThan(0.85)
    expect(copied('あとは、次はカレーを作りたいです。', [HINT.full])).toBe(1)
    expect(copied('魚が好きです。', ['魚が好きです。'])).toBe(1)
  })
  it('un mot changé : la moitié ; ses mots à lui : rien', () => {
    const half = copied('次はピザを作りたいです。', [HINT.full])
    expect(half).toBeLessThanOrEqual(0.5)
    expect(copied('イタリアの料理が好きです。', ['日本の映画が好きです。'])).toBe(0)
    expect(copied('ラーメンが好きです。', ['魚が好きです。'])).toBe(0)
    expect(copied('昨日、友達とテレビを見ました。', [HINT.full])).toBe(0)
    expect(copied(HINT.full, undefined)).toBe(0)
  })
  it('la note : 4 phrases lues sur 25 coûtent 2 points, tout lire donne une note faible', () => {
    const me = (n: number, ideas?: string[]) => Array.from({ length: n }, () => ({ who: 'me' as const, text: HINT.full, ideas }))
    const aid = aidOf([...me(21), ...me(4, [HINT.full])])
    expect(aid).toMatchObject({ t: 25, c: 4 })
    const raw = { ...marks(3), understand: 4, correct: 4, japanese: 4, autonomy: 3, variety: 2 }
    expect(toEvaluation(raw, 'N4')!.n).toBe(17)
    expect(toEvaluation(raw, 'N4', aid)).toMatchObject({ n: 15, aid: { t: 25, c: 4, lost: 2 } })
    expect(toEvaluation(marks(4), 'N4', aidOf(me(8, [HINT.full])))!.n).toBeLessThan(9)
    expect(toEvaluation(marks(4), 'N4', aidOf(me(8)))).not.toHaveProperty('aid')
  })
  it('ancienne note et ancienne mémoire : relues sans rien perdre', () => {
    const old = { d: 1, scene: 'libre', ev: { j: 'N5', s: [4, 4, 3, 3, 3], n: 17, good: '', work: '' } }
    const kept = sanitizeMemory({ v: 1, t: 1, sessions: [old, { ...old, d: 2, ev: { ...old.ev, aid: { t: 9, c: 1, lost: 1 } } }] })
    expect(evOf(kept.sessions[0])!.n).toBe(17)
    expect(evOf(kept.sessions[1])!.aid).toEqual({ t: 9, c: 1, lost: 1 })
  })
  it('en appel : comptée seulement si l’idée est à l’écran à ce moment-là', async () => {
    h.hints = [HINT]
    const s = await open()
    await s.hints()
    await talk('次はカレーを作りたいです。', { verdict: 'ok' }, 'いいですね。')
    await talk('次はカレーを作りたいです。', { verdict: 'ok' }, 'そうですか。')
    s.showIdeas(false)
    await s.hints()
    await talk('次はカレーを作りたいです。', { verdict: 'ok' }, 'はい。')
    expect(aidOf(snap.lines)).toMatchObject({ t: 3, c: 1 })
    const job = evalJob(snap, 1, 'Libre', [])
    expect((job.body.lines as Array<{ text: string }>).filter((l) => l.text.includes('(idée recopiée)')).length).toBe(1)
    await s.stop()
  })
})

const replies = () => ws().sent.map((x) => JSON.parse(x)).filter((x) => x.toolResponse).flatMap((x) => x.toolResponse.functionResponses)
const tool = () => ws().say({ toolCall: { functionCalls: [{ id: 'a', name: 'remember', args: { fact: 'x' } }] } })
describe('v1.53 — ni réplique en double, ni blanc', () => {
  it('Sora a parlé : la réponse d’outil part à la fin, en silence', async () => {
    const s = await open()
    content(audio); tool()
    await go(2000)
    expect(replies()).toHaveLength(0)
    content({ turnComplete: true })
    expect(replies()).toEqual([expect.objectContaining({ id: 'a', scheduling: 'SILENT' })])
    await s.stop()
  })
  it('Sora n’a fait qu’appeler l’outil : elle doit encore répondre', async () => {
    const s = await open()
    tool()
    content({ turnComplete: true })
    expect(replies()[0].scheduling).toBe('WHEN_IDLE')
    tool()
    await go(1300) // modèle qui attend la réponse avant de parler
    expect(replies()).toHaveLength(2)
    await s.stop()
  })
  it('tour vide : la phrase est redonnée une seule fois', async () => {
    const s = await open()
    content({ inputTranscription: { text: '山へ行きました。' } })
    content({ turnComplete: true })
    expect(sent("Tu n'as pas répondu")).toBe(1)
    content({ turnComplete: true })
    expect(sent("Tu n'as pas répondu")).toBe(1)
    expect(snap.status).toBe('listening')
    expect(snap.empties).toBe(1)
    expect(toLogText({ title: 'x', rep: 1, mode: 'fluide', version: '1' } as Parameters<typeof toLogText>[0], snap)).toContain('modèle : gemini-test')
    await s.stop()
  })
  it('il coupe la parole à Sora : pas de relance', async () => {
    const s = await open()
    content({ interrupted: true })
    content({ inputTranscription: { text: '山へ' } })
    content({ turnComplete: true })
    expect(sent("Tu n'as pas répondu")).toBe(0)
    await s.stop()
  })
  it('le point au milieu disparaît de l’écran et n’ouvre pas de pause', async () => {
    const s = await open()
    await talk('ピーマン。を入れます。', { verdict: 'big', correct: 'ピーマンを入れます。' }, 'いいですね。')
    expect(snap.pauses ?? 0).toBe(0)
    expect(snap.lines.find((l) => l.who === 'me')!.text).toBe('ピーマンを入れます。')
    await s.stop()
  })
})

describe('v1.53 — le jeu garde sa manche', () => {
  it('le déroulé du 26/12 : à la 3ᵉ manche, c’est Sora qui devine', () => {
    const g = new GameWatch({ object: OBJECTS[15], spot: SPOTS[7] })
    g.after('はい、そうです！'); expect(g.stage).toBe(1)
    expect(g.after('せいかい！おにぎりです。つぎは、ばしょです！')).toContain('Manche 2')
    expect(g.after('いいえ、ちがいます。')).toBeNull()
    expect(g.after('ひとが おおいです。')).toContain('Manche 2')
    const n = g.after('しぶやです！つぎはアーノルドさん！')
    expect(n).toContain('TOI qui devines')
    g.after('せいかい！'); expect(g.stage).toBe(3)
  })
})

describe('v1.53 — serveur, version', () => {
  it('correcteur et note jugent de l’oral ; outils allégés seulement si l’app le demande', () => {
    expect(server).toContain('ピーマン。を入れます')
    expect(server).toContain('(idée recopiée)')
    expect(server).toContain('o.lean ? LEAN_TOOLS : TOOLS')
  })
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP53) ?? safeGet(LS_BACKUP522)')
  })
})
