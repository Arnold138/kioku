// @ts-expect-error module de Node, sans ses types dans ce projet
import { stripTypeScriptTypes } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { buildPrompt, explainNote, FRENCH, slipNote, struggleNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { explainOf, isLight, isSlip, slipTip, trickOf, type CheckResult } from '../lib/kaiwa/struggle'
import { accuracy } from '../lib/kaiwa/result'
import { precisePoint } from '../lib/kaiwa/memory'
import { fixOf } from '../lib/kaiwa/messages'
import { sceneById } from '../lib/kaiwa/scenes'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, playing: false, strict: [] as Array<Record<string, unknown>>, said: [] as string[], reply: {} as unknown,
}))
vi.mock('../lib/kaiwa/api', () => ({
  KaiwaError: class extends Error { constructor(m: string, public kind = 'other') { super(m) } },
  reportUsage: async () => ({}),
  call: async (action: string, b: Record<string, unknown> = {}) => {
    if (action === 'token') return { wsUrl: 'ws://x', setup: {}, maxSec: 840 }
    if (action === 'strict') { h.strict.push(b); return h.reply }
    if (action === 'tts') { h.said.push(String(b.text)); return { audio: '', mime: 'x' } }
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
  Player: class { speed = 1; get playing() { return h.playing } unlock = async () => {}; push() {} flush() {} stop() {} close() {} level() { return 0 } },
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

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.playing = false; h.strict = []; h.said = [] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** Google coupe la réplique en cours, finit ce tour, puis Sora dit sa nouvelle réplique. */
async function redo(text: string) {
  content({ interrupted: true })
  content({ turnComplete: true })
  await go(400)
  content({ ...audio, outputTranscription: { text } })
  content({ turnComplete: true })
  await go(50)
}
async function speak(heard: string, check: object) {
  h.check = { lang: 'ja', heard, ...check }
  for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
  content({ inputTranscription: { text: heard } })
  for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
}

const as = (c: object): CheckResult => ({ lang: 'ja', ...c })
const TRICK = "Ce qui précise passe d'abord, puis の : 「京都の野菜」, les légumes de Kyoto."
/** on comprend autre chose, mais la phrase est courte */
const short = {
  verdict: 'big', gravity: 'heavy', type: 'ordre', point: 'の', said: '野菜の京都', correct: '京都の野菜を教えてください。', fr: 'Parle-moi des légumes de Kyoto.',
  explain: 'Tu as dit « le Kyoto des légumes ».', tip: '「野菜の京都」, ça veut dire « le Kyoto des légumes ». On dit 「京都の野菜」.', trick: TRICK,
} as const
const SHORT = '野菜の京都を教えてください'
const big = { ...short, correct: '来週友達と一緒に京都の有名な野菜を食べに行きたいです。', fr: 'Je veux aller manger…' } as const
const BIG = '来週友達一緒野菜の有名京都を食べる行きたいです'

describe('v1.78 — version et sauvegarde', () => {
  it('même version partout, copie de sécurité avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.78'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP78) ?? safeGet(LS_BACKUP77)')
    expect(storeSrc).toContain('!safeGet(LS_BACKUP78)) safeSet(LS_BACKUP78, raw)')
  })
  it('une ancienne sauvegarde passe telle quelle, et la fusion entre deux appareils ne perd rien', () => {
    const a = sanitize({ ...emptyState(), cards: { a: { s: 'review', t: 5 } } })
    const b = sanitize({ ...emptyState(), cards: { b: { s: 'review', t: 9 } } })
    expect(Object.keys(a).sort()).toEqual(Object.keys(emptyState()).sort())
    expect(Object.keys(mergeStates(a, b).cards).sort()).toEqual(Object.keys({ ...a.cards, ...b.cards }).sort())
    expect(mergeStates(a, b).v).toBe(1)
  })
})

describe('v1.78 — expliquer sans faire répéter', () => {
  it('vraie faute dans une phrase courte : expliquée en passant, sans pause, mais comptée entière', async () => {
    const s = await open()
    await speak(SHORT, short)
    expect(sent('MODE EXPLICATION')).toBe(0)
    expect(sent('FAUTE EN PASSANT')).toBe(1)
    expect(sent('le Kyoto des légumes')).toBe(1)
    expect(sent('Ce qui précise passe d')).toBe(1)
    await redo(`${short.tip} ${TRICK} 京都の野菜は美味しいですよ。`)
    expect(snap.explaining).toBeFalsy()
    expect(snap.lines.slice(-2).map((l) => l.lang)).toEqual(['fr', 'ja'])
    expect(snap.lines.slice(-1)[0].text).toBe('京都の野菜は美味しいですよ。')
    expect(snap.errors).toHaveLength(1)
    expect(snap.errors[0].light).toBeUndefined()
    expect(snap.errors[0].explain).toBe(`${short.explain} Astuce : ${TRICK}`)
    await s.stop()
  })
  it('la même astuce n’est dite qu’une fois par conversation', async () => {
    const s = await open()
    for (const n of ['一', '二']) { await speak(SHORT, { ...short, correct: `京都の野菜を${n}つください。` }); await redo('On dit 「京都の野菜」. どうぞ。はい。') }
    expect(sent('FAUTE EN PASSANT')).toBe(2)
    expect(sent('Ce qui précise passe d')).toBe(1)
    await s.stop()
  })
  it('grosse faute dans une longue phrase : il la redit une fois, et la scène reprend sans « c’est bon »', async () => {
    const s = await open()
    await speak(BIG, big)
    expect(sent('MODE EXPLICATION')).toBe(1)
    expect(sent('UN SEUL ESSAI')).toBe(1)
    await redo('Attends, petite pause. On dit 「京都の有名な野菜」. Répète.')
    expect(snap.explaining).toBe(true)
    await go(5000)
    await talk('京都の有名な野菜', null, 'Voilà ! いいですね。だれと行きますか？')
    expect(snap.explaining).toBe(false)
    expect(snap.lines.slice(-1)[0]).toMatchObject({ lang: 'ja', text: 'いいですね。だれと行きますか？' })
    await s.stop()
  })
  it('vraies fautes courtes jugées tard, plusieurs fois de suite : dites une fois, jamais en plus « il galère »', async () => {
    const s = await open()
    h.wait = 4500
    for (let i = 0; i < 4; i++) {
      await speak(SHORT, { ...short, correct: `京都の野菜を${i}つください。` })
      content({ outputTranscription: { text: 'へえ、いいですね。' } })
      content({ turnComplete: true })
      await go(4600)
    }
    expect(snap.errors).toHaveLength(4)
    expect(sent('il galère')).toBe(0)
    await s.stop()
  })
  it('verdict arrivé quand Sora a déjà fini : l’écran ne reste pas sur « parle », et sa phrase suivante est vérifiée', async () => {
    const s = await open()
    h.wait = 1500
    await speak('山に行きました', { verdict: 'ok' })
    content({ ...audio, outputTranscription: { text: 'へえ、いいですね。' } })
    content({ turnComplete: true })
    await go(1600)
    expect(snap.status).toBe('listening')
    h.wait = 0
    await speak(SHORT, short)
    expect(sent('FAUTE EN PASSANT')).toBe(1)
    await s.stop()
  })
})

describe('v1.78 — la pause et la remarque vont au bout', () => {
  const pause = async (first: string) => {
    const s = await open()
    await speak(BIG, big)
    await redo(first)
    await go(5000)
    return s
  }
  it('« Tu peux la redire ? » suivi de la phrase : la pause reste ouverte', async () => {
    const s = await pause('Ah, pas tout à fait ! Ça veut dire autre chose. Tu peux la dire ? 来週友達と一緒に。')
    expect(snap.explaining).toBe(true)
    await s.stop()
  })
  it('la deuxième partie ne referme pas la pause, la reprise de la scène si', async () => {
    const s = await pause('Attends, petite pause. 「来週友達と一緒に」. Répète.')
    await talk('来週友達と一緒に', null, 'Très bien ! Ensuite, ça veut dire aller manger. 京都の有名な野菜を食べに行きたいです。')
    expect(snap.explaining).toBe(true)
    await go(5000)
    await talk('京都の有名な野菜を食べに行きたいです', null, 'Voilà ! いいですね。だれと？')
    expect(snap.explaining).toBe(false)
    await s.stop()
  })
  const voiceSent = () => ws().sent.filter((x) => x.includes('realtimeInput') && !/"data":"A+=*"/.test(x)).length
  const loud = () => new Int16Array(1600).fill(9000).buffer
  const noise = async () => { const n = voiceSent(); for (let i = 0; i < 8; i++) { h.mic!(loud(), 0.6); await go(100) } return voiceSent() - n }
  it('un bruit ne coupe pas la remarque en français ; pendant la réponse en japonais, il peut reprendre la parole', async () => {
    const s = await open()
    await speak(SHORT, short)
    content({ interrupted: true }); content({ turnComplete: true })
    await go(400)
    h.playing = true
    content({ ...audio, outputTranscription: { text: '「野菜の京都」, ça veut dire' } })
    expect(await noise()).toBe(0)
    await go(14000)
    expect(await noise()).toBeGreaterThan(0)
    await s.stop()
  })
  it('remarque coupée quand même : Sora la reprend, une seule fois', async () => {
    const s = await open()
    await speak(SHORT, short)
    content({ interrupted: true }); content({ turnComplete: true })
    await go(1600)
    for (let i = 0; i < 2; i++) {
      content({ ...audio, outputTranscription: { text: '「野菜の京都」, ça veut dire' } })
      await go(500)
      content({ interrupted: true })
      if (!i) content({ inputTranscription: { text: 'おはよう。' } })
      content({ turnComplete: true })
      expect(sent('au milieu de ta remarque')).toBe(1)
      await go(1600)
    }
    expect(snap.lines.some((l) => l.text.includes('おはよう'))).toBe(false)
    await s.stop()
  })
  it('aide à voix haute : une réplique suivie de sa traduction n’éteint plus le correcteur', async () => {
    const s = await open({ voiceHelp: true })
    await go(5000)
    await talk('山に行きました', { verdict: 'ok' }, 'いいですね。だれと行きましたか？ C’est bien. Avec qui ?')
    expect(snap.explaining).toBeFalsy()
    await s.stop()
  })
  it('en voiture ou avec l’aide à voix haute, la pause se ferme aussi après la redite', async () => {
    const s = await open({ voiceHelp: true })
    await speak(BIG, big)
    await redo('Attends, petite pause. 「京都の有名な野菜」. Répète.')
    await go(5000)
    expect(snap.explaining).toBe(true)
    await talk('京都の有名な野菜', null, 'いいですね。だれと行きますか？ C’est bien. Avec qui tu y vas ?')
    expect(snap.explaining).toBe(false)
    await s.stop()
  })
  it('après une remarque coupée, si Google ne dit plus rien, ses phrases s’affichent encore', async () => {
    const s = await open()
    await speak(SHORT, short)
    content({ interrupted: true }); content({ turnComplete: true })
    await go(1600)
    content({ ...audio, outputTranscription: { text: '「野菜の京都」, ça veut dire' } })
    await go(500)
    content({ interrupted: true }); content({ turnComplete: true })
    expect(sent('au milieu de ta remarque')).toBe(1)
    await go(8500)
    content({ turnComplete: true })
    await go(100)
    await talk('山に行きました', { verdict: 'ok' }, 'いいですね。')
    expect(snap.lines.some((l) => l.who === 'me' && l.text === '山に行きました')).toBe(true)
    await s.stop()
  })
  it('l’astuce ne change pas le point faible retenu', () => {
    const e = { point: 'particule', correct: '公園で友達に会いました', explain: 'Il faut で.' }
    expect(precisePoint({ ...e, explain: `${e.explain} Astuce : Tu fais quelque chose : で. Tu y vas : に.` })).toBe(precisePoint(e))
  })
})

describe('v1.78 — consignes', () => {
  it('courte ou longue, petite ou vraie', () => {
    expect(isSlip(as({ ...short, heard: SHORT }))).toBe(true)
    expect(isLight(as(short))).toBe(false)
    expect(isSlip(as({ ...big, heard: BIG }))).toBe(false)
    expect(isSlip(as({ ...short, gravity: undefined }))).toBe(false) // serveur d'avant : la pause
    // trois phrases, une courte fausse : c'est la partie fausse qui compte
    expect(isSlip(as({ ...short, heard: `山に行きました。とても楽しかったです。${SHORT}`, correct: `山に行きました。とても楽しかったです。${short.correct}` }))).toBe(true)
  })
  it('la remarque dit pourquoi, même si le correcteur l’a oubliée ; l’astuce abîmée est ignorée', () => {
    expect(slipTip(as({ ...short, tip: '' }))).toBe('Tu as dit « le Kyoto des légumes ». On dit : 「京都の野菜を教えてください」.')
    expect(slipTip(as({ ...short, tip: 'x'.repeat(300), explain: '' }))).toBe('On dit : 「京都の野菜を教えてください」.')
    expect(trickOf(as({ ...short, trick: 'a_b' }))).toBe('')
    expect(explainOf(as({ ...short, trick: undefined }))).toBe(short.explain)
    const n = slipNote(as(short), false, TRICK)
    expect(n).toContain('Ne lui fais RIEN redire')
    expect(n).toContain(TRICK)
    expect(n).not.toContain('on comprend très bien')
  })
  it('une explication qu’il demande ne le fait pas redire non plus', () => {
    expect(explainNote(as(big), true)).toContain("Ne lui fais pas redire, sauf s'il le demande")
    expect(explainNote(as(big), true)).not.toContain('UN SEUL ESSAI')
    expect(struggleNote(2)).toContain('Ne la lui fais pas redire')
    expect(FRENCH).not.toContain('Répète : 「…」')
    for (const mode of ['fluide', 'strict'] as const) {
      const p = buildPrompt({ scene: sceneById('libre')!, rep: 1, level: 2, nbWords: 3, known: [], targets: [], errors: [], facts: [], mode, now: 0 } as PromptCtx)
      expect(p).not.toContain('Deux essais')
      expect(p).not.toContain("\\'")
      expect(p).toContain('**il ne redit rien**')
    }
  })
  it('en mode Messages, l’astuce est sous la bulle', () => {
    expect(fixOf(as(short), SHORT, '', true)?.explain).toContain('Astuce : ')
    expect(fixOf(as(short), SHORT, '', true)).not.toHaveProperty('light')
  })
})

describe('v1.78 — Pas à pas', () => {
  const turn = async (s: KaiwaSession, heard: string, reply: object, check: object | null) => {
    h.reply = { heard, kana: '', level: 2, errors: [], objectives_done: [], scene_end: false, lang: 'ja', ...reply }
    h.check = check && { lang: 'ja', heard, ...check }
    void (s as unknown as { strictTurn(t: object): Promise<void> }).strictTurn({ wav: new ArrayBuffer(100), sec: 2 })
    await go(500)
  }
  const start = async () => {
    const s = new KaiwaSession({ mode: 'strict', ptt: true, system: 's', level: 2, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x } } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
    h.reply = { heard: '', reply: 'こんにちは', lang: 'ja', kana: '', level: 2, errors: [], objectives_done: [], scene_end: false }
    void s.start(); await go(100)
    return s
  }
  it('phrase courte : la remarque et l’astuce, puis la réponse ; la faute compte entière', async () => {
    const s = await start()
    h.said = []
    await turn(s, SHORT, { reply: 'いいですよ。' }, short)
    expect(h.said).toEqual([`${short.tip} ${TRICK}`, 'いいですよ。'])
    expect(snap.explaining).toBeFalsy()
    expect(accuracy(snap.lines, snap.errors)).toBe(0)
    await s.stop()
  })
  it('longue phrase : la pause finit dès que Sora reprend en japonais', async () => {
    const s = await start()
    await turn(s, BIG, { reply: 'いいですね。' }, big)
    expect(h.strict.filter((b) => String(b.text).includes('UN SEUL ESSAI'))).toHaveLength(1)
    expect(snap.explaining).toBe(true)
    await turn(s, big.correct, { reply: 'いいですね。だれと？' }, null)
    expect(String(h.strict[h.strict.length - 1].text)).toContain('PAUSE en cours')
    expect(snap.explaining).toBe(false)
    await s.stop()
  })
})

describe('v1.78 — le correcteur (serveur)', () => {
  const run = (r: object) => {
    const a = server.indexOf('const TRICKS'), b = server.indexOf('// v1.44.1 : correcteur à part')
    return new Function(`${stripTypeScriptTypes(server.slice(a, b))}; return { TRICKS, out: withTrick(${JSON.stringify(r)}) }`)() as { TRICKS: Array<{ if: RegExp; when: string; say: string }>; out: Record<string, unknown> }
  }
  const { TRICKS } = run({})
  const n = TRICKS.findIndex((t) => t.say === TRICK) + 1
  it('une astuce vient toujours de la liste, et seulement si elle colle à la phrase', () => {
    expect(n).toBeGreaterThan(0)
    expect(run({ ...short, trick: n }).out.trick).toBe(TRICK)
    expect(run({ ...short, correct: '食べます。', trick: n }).out).not.toHaveProperty('trick')
    for (const t of [0, 99, 'inventée', undefined]) expect(run({ ...short, trick: t }).out).not.toHaveProperty('trick')
    expect(run({ verdict: 'ok', correct: short.correct, trick: n }).out).not.toHaveProperty('trick')
  })
  it('le garde-fou laisse passer les bons cas', () => {
    const fits = (when: string, correct: string) => TRICKS.find((t) => t.when.includes(when))!.if.test(correct)
    for (const [w, c] of [['pour le passé', '寿司を食べた。'], ['pour le passé', '海で泳いだ。'], ['知る', 'しりません。'], ['une heure ou une date', '明日行きます。'], ['confondus pour un lieu', '椅子に座ります。'], ['貸す', '本をかす。']]) expect([w, c, fits(w, c)]).toEqual([w, c, true])
    expect(fits('pour le passé', '友達に会いたいです。')).toBe(false)
    expect(fits('en cours ou qui dure', '学生です。')).toBe(false)
  })
  it('chaque astuce est courte et peut être dite par l’app', () => {
    for (const t of TRICKS) expect(trickOf(as({ ...short, trick: t.say }))).toBe(t.say)
  })
  it('il relit mot par mot, et explique toute faute', () => {
    for (const x of ['relis sa phrase mot par mot', '知てらない', 'remplis toujours explain et tip']) expect(server).toContain(x)
  })
})
