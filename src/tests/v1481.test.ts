import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { askedAgain, GoalTracker } from '../lib/kaiwa/mission'
import { doneGoals } from '../lib/kaiwa/goals'
import { countsAsRep, hintToCard } from '../lib/kaiwa/result'
import { buildPrompt, resumeNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { goalsFor, sceneById } from '../lib/kaiwa/scenes'
import { toRomaji } from '../lib/romaji'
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
import { hintKana, KaiwaSession, type Snapshot } from '../lib/kaiwa/session'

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
const ok = (goals: Array<{ n: number; k?: number }> = []) => ({ verdict: 'ok' as const, goals })
const faute = { verdict: 'big', type: 'vocabulaire', point: 'ひとつも', said: '一つも', correct: '窓の席は空いていますか？', explain: 'x' } as const
const gare = goalsFor(sceneById('gare-shinkansen')!, 1, 'N5')

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0 })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('v1.48.1 — la faute affichée', () => {
  it('elle part dès la phrase suivante, et reste au bilan', async () => {
    const s = await open()
    await talk('これは一つも窓の席はいいですか？', faute, '窓の席ですね。')
    expect(snap.card?.point).toBe('ひとつも')
    s.done() // v1.50.1 : toute vraie faute ouvre la pause ; « c'est bon » la ferme
    await talk('次の電車を待ちたいです。', ok(), 'わかりました。')
    expect(snap.card).toBeUndefined()
    expect(snap.errors).toHaveLength(1)
    await s.stop()
  })
  it('pendant la pause elle reste pour qu’il redise la phrase, puis elle part', async () => {
    const s = await open()
    await talk('これは一つも窓の席はいいですか？', faute, '窓の席ですね。')
    expect(snap.explaining).toBe(true)
    content({ inputTranscription: { text: '窓の席は空いていますか？' } })
    expect(snap.card).toBeDefined()
    s.done()
    expect(snap.card).toBeUndefined()
    await s.stop()
  })
  it('verdict arrivé quand il dit déjà la phrase suivante : rien à l’écran', async () => {
    const s = await open()
    h.wait = 4000
    h.check = { lang: 'ja', heard: 'x', ...faute }
    for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
    content({ inputTranscription: { text: '一つもいいですか' } })
    for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
    content({ ...audio, outputTranscription: { text: 'はい。' } })
    content({ turnComplete: true })
    content({ inputTranscription: { text: '次の電車' } })
    await go(4000)
    expect(snap.errors).toHaveLength(1)
    expect(snap.card).toBeUndefined()
    await s.stop()
  })
})

describe('v1.48.1 — Sora ne tourne plus en rond', () => {
  it('question déjà répondue (conversation du 25/12) : Sora reçoit la réponse, sans parler', async () => {
    const s = await open()
    content({ outputTranscription: { text: 'どこへ 行きますか？' }, turnComplete: true })
    await talk('大阪まで。', ok(), '大阪ですね！')
    await talk('日曜日です。', ok(), '日曜日ですね。どこへ行きますか？')
    expect(sent('Tu as déjà posé')).toBe(1)
    expect(ws().sent.find((x) => x.includes('Tu as déjà posé'))).toMatch(/大阪まで.*"turnComplete":false/)
    expect(snap.repeats).toBe(1)
    await s.stop()
  })
  it('ce qui n’est pas une répétition', () => {
    const l = (who: 'me' | 'sora', text: string) => ({ who, text })
    expect(askedAgain([l('sora', 'どこへ行きますか？')], 'どこへ行きますか？')).toBeNull() // pas encore répondu
    expect(askedAgain([l('sora', 'それから？'), l('me', '寝ました。')], 'それから？')).toBeNull()
    expect(askedAgain([l('sora', 'どこへ行きますか？'), l('me', '大阪')], '何時に行きますか？')).toBeNull()
  })
  it('il demande de répéter : aucune note', async () => {
    const s = await open()
    await talk('もう一回お願いします', ok(), '山で何をしましたか？')
    expect(sent('Tu as déjà posé')).toBe(0)
    await s.stop()
  })
  it('il se tait longtemps : une seule relance', async () => {
    const s = await open()
    for (let i = 0; i < 5; i++) { await go(45_000); content({ outputTranscription: { text: '山ですか？' }, turnComplete: true }) }
    expect(sent('se tait depuis')).toBe(1)
    await s.stop()
  })
  it('après une pause, la phrase redite compte comme réponse', () => {
    expect(resumeNote(2)).toContain('sans reposer la question')
  })
})

describe('v1.48.1 — la mission', () => {
  it('objectifs comptés en direct : le suivant est annoncé à Sora, puis elle conclut', async () => {
    const s = await open({ goals: gare, closing: true })
    await talk('大阪まで。', ok([{ n: 1, k: 1 }]), '大阪ですね。')
    expect(snap.goals).toEqual([1])
    expect(ws().sent.find((x) => x.includes('Objectif 1 atteint'))).toContain('côté fenêtre')
    await talk('窓の席がいいです。', ok([{ n: 2, k: 1 }]), 'はい。')
    expect(snap.mission).toBeFalsy()
    await talk('何番線ですか？', ok([{ n: 3, k: 1 }]), '十四番です。')
    expect(snap.mission).toBe(true)
    expect(sent('Mission réussie')).toBe(1)
    await go(60_000)
    expect(sent('se tait depuis')).toBe(0)
    await s.stop()
  })
  it('discussion libre : mission réussie, mais Sora ne coupe pas la conversation', async () => {
    const s = await open({ goals: ['Dire ce qu\'il aime'], closing: false })
    await talk('山が好きです。海が好きです。犬が好きです。', ok([{ n: 1, k: 3 }]), 'いいですね。')
    expect(snap.mission).toBe(true)
    expect(sent('Mission réussie')).toBe(0)
    await s.stop()
  })
  it('v1.49.1 : en discussion libre, Sora appelle en ami et aucun objectif ne lui est soufflé', async () => {
    const goals = ['Dire ce qu\'il aime', 'Dire ce qu\'il a fait aujourd\'hui']
    const three = ok([{ n: 1, k: 3 }])
    const s = await open({ goals, closing: false, chat: true })
    expect(sent('Salue Arnold comme un ami')).toBe(1)
    expect(sent('en jouant ton rôle')).toBe(0)
    await talk('山が好きです。海が好きです。犬が好きです。', three, 'いいですね。')
    expect(snap.goals).toEqual([1]) // toujours compté pour le bilan
    expect(sent('Objectif 1 atteint')).toBe(0)
    await s.stop()
    const scene = await open({ goals, closing: true })
    expect(sent('en jouant ton rôle')).toBe(1)
    await talk('山が好きです。海が好きです。犬が好きです。', three, 'いいですね。')
    expect(sent('Objectif 1 atteint')).toBe(1)
    await scene.stop()
  })
  it('compte : Sora ne coche pas seule un objectif à 3 phrases, une phrase redite compte une fois', async () => {
    const s = await open({ goals: ['Dire ce qu\'il aime'] })
    ws().say({ toolCall: { functionCalls: [{ id: '1', name: 'objective_done', args: { n: 1 } }] } })
    expect(snap.goals).toEqual([])
    await s.stop()
    const t = new GoalTracker(['Dire ce qu\'il aime'])
    const one = [{ n: 1, k: 1 }]
    expect(t.add(1, '山が好きです。', one)).toEqual([])
    expect(t.add(2, '山が好きです', one)).toEqual([])
    expect(t.add(3, '海が好きです', [{ n: 1, k: 9 }])).toEqual([]) // une phrase ne vaut pas 9
    expect(t.add(4, '犬が好きです', one)).toEqual([1])
    expect(t.add(5, 'x', undefined)).toEqual([1]) // ancien serveur : rien ne casse
  })
  it('le bilan ne contredit pas l’appel, et une mission courte compte comme jouée', () => {
    const g = ['Dire ce qu\'il aime']
    expect(doneGoals(g, [1], [2], true)).toEqual([1])
    expect(doneGoals(g, [1], [2])).toEqual([])
    expect(countsAsRep({ elapsed: 90, sceneEnded: false, mission: true })).toBe(true)
    expect(countsAsRep({ elapsed: 90, sceneEnded: false })).toBe(false)
  })
  it('consignes : rester dans le thème, finir quand c’est fini', () => {
    const p = (id: string) => buildPrompt({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: 0, jlpt: 'N5' } as PromptCtx)
    for (const id of ['gare-shinkansen', 'jeux', 'libre']) expect(p(id)).not.toContain('20 répliques')
    expect(p('gare-shinkansen')).toContain('Tu restes dans cette scène du début à la fin')
    expect(p('libre')).toContain("tant qu'il a envie de parler")
    expect(server).toContain('goals ? CHECK_GOALS_RULE')
  })
})

describe('v1.48.1 — idées en rōmaji', () => {
  const hint = { start: '箱根の…', full: '箱根の温泉はいいです。', kana: 'はこねのおんせんはいいです。', fr: 'x' }
  it('un espace entre chaque mot ; la carte ne change pas', () => {
    const w = { ...hint, words: ['はこね', 'の', 'おんせん', 'は', 'いい', 'です'] }
    expect(toRomaji(hintKana(w))).toBe('hakone no onsen wa ii desu')
    expect(hintToCard(w, {})!.kana).toBe(hint.kana)
  })
  it('découpage absent ou faux : la lecture d’origine', () => {
    expect(hintKana(hint)).toBe(hint.kana)
    expect(hintKana({ ...hint, words: ['はこね', 'です'] })).toBe(hint.kana)
  })
})

it('v1.48.1 — version et copie de sécurité', () => {
  expect(APP_VERSION).toBe(pkg.version)
  expect(storeSrc).toContain('safeGet(LS_BACKUP481) ?? safeGet(LS_BACKUP48)')
})
