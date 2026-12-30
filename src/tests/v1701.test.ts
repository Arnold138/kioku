import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { askedAgain } from '../lib/kaiwa/mission'
import { DepthCoach } from '../lib/kaiwa/chat'
import { asksOther, sameAsk } from '../lib/kaiwa/subject'
import { splitPhrase } from '../lib/kaiwa/split'
import { explainNote } from '../lib/kaiwa/prompt'
import type { Line } from '../lib/kaiwa/session'
import { toLogText } from '../lib/kaiwa/log'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, calls: [] as string[], hints: [] as unknown[], played: 0, stopped: 0, playing: false,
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
  Player: class { speed = 1; get playing() { return h.playing } unlock = async () => {}; push() { h.played++ } flush() {} stop() { h.stopped++ } close() {} level() { return 0 } },
}))
import { CUT_NOTE, KaiwaSession, type Snapshot } from '../lib/kaiwa/session'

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
async function open(ask = '山で何をしましたか？', p: object = {}) {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 3, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x }, ...p } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  content({ outputTranscription: { text: ask }, turnComplete: true })
  return s
}
const speak = async (heard?: string) => {
  for (let i = 0; i < 10; i++) { h.mic!(new ArrayBuffer(3200), 0.3); await go(100) }
  if (heard) content({ inputTranscription: { text: heard } })
  for (let i = 0; i < 12; i++) { h.mic!(new ArrayBuffer(3200), 0); await go(100) }
}
const FIX = 'MODE EXPLICATION. Arnold vient de faire'
const big = { lang: 'ja', verdict: 'big', type: 'particule', point: 'に', heard: '東京とか場所が行きたいです', said: '場所が', correct: '大阪とか京都とか東京とか、たくさんの場所に行きたいです。' } as const
const lines = (...l: string[]): Line[] => l.map((x, i) => ({ id: i, who: x[0] === 'S' ? 'sora' : 'me', text: x.slice(2), done: true }))
/** ce que le micro a vraiment envoyé (le silence est fait de zéros) */
const loud = () => { const a = new Int16Array(1600); a.fill(9000); return a.buffer }
const voiceSent = () => ws().sent.filter((x) => x.includes('realtimeInput') && /[B-Zb-z1-9]{6}/.test(x.split('"data":"')[1]?.split('"')[0] ?? '')).length

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.check = null; h.calls = []; h.playing = false })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Sora n’insiste plus (vraies répliques des 29 et 30/12)', () => {
  it('la même question avec d’autres mots est reconnue', () => {
    const l = lines('S:なるほど。エレンの哲学はどうですか？', 'A:エレンは危ないと思います。', 'S:危ないですね！どうしてそう思いますか？', 'A:その考えは危ないです。')
    expect(askedAgain(l, 'なるほど、エレンは危ないですね。どうしてですか？', true)?.answer).toContain('その考えは危ないです')
    expect(askedAgain(lines('S:エレンのどんなところが好きですか？', 'A:哲学が好きです。'), 'エレンが一番なんですね！彼のどこが一番好き？', true)).not.toBeNull()
    // ailleurs que dans les discussions, rien ne change
    expect(askedAgain(l, 'なるほど、エレンは危ないですね。どうしてですか？')).toBeNull()
  })
  it('une vraie nouvelle question passe', () => {
    expect(askedAgain(lines('S:どうしてエレンが好きですか？', 'A:強いからです。'), '毎日ですか！どうして運動が好きですか？', true)).toBeNull()
    expect(askedAgain(lines('S:どうしてエレンが好きですか？'), 'どうして彼が好きですか？', true)).toBeNull() // pas encore répondu
    expect(sameAsk('映画はどうでしたか？', '寿司はどうでしたか？', true)).toBe(false)
    expect(sameAsk('へえ！どうでしたか？', 'そう！どうでしたか？', true)).toBe(false)
  })
  it('3 questions sur Eren, puis on le laisse respirer', () => {
    const c = new DepthCoach()
    const said = lines('A:エレンは危ない人です。')
    c.after(said, 'エレンのどこが一番好きですか？')
    const two = c.after(said, '彼はどんな人だと思いますか？')
    expect(two).toContain('Tu lui as déjà demandé : 「エレンのどこが一番好きですか？」')
    const n = c.after(said, '彼の行動について、どう思いますか？')
    expect(n).toContain('「エレン」')
    expect(n).toContain('ne pose plus de question là-dessus')
    // elle passe à autre chose : le compteur repart
    expect(c.after(lines('A:はい。'), '僕は走るのが苦手です。最近、運動しましたか？') ?? '').not.toContain('ne pose plus de question')
  })
  it('un sujet choisi d’avance n’est jamais quitté', () => {
    const c = new DepthCoach(true), said = lines('A:エレンは危ない人です。')
    for (let i = 0; i < 8; i++) expect(c.after(said, 'エレンをどう思いますか？') ?? '').not.toContain('passe à un autre sujet')
  })
  it('« parlons d’autre chose » ferme le sujet', () => {
    expect(asksOther('ほかのことを話しましょう。')).toBe(true)
    expect(asksOther('On peut parler d’autre chose ?'.replace('’', "'"))).toBe(true)
    expect(asksOther('Comment on dit Parlons d\'autre chose ?')).toBe(false)
    const c = new DepthCoach()
    c.after(lines('A:エレンが一番好きです。'), 'エレンは強いですね。どうして好きですか？')
    expect(c.after(lines('A:ほかのことを話しましょう。'), 'いいですね！最近はどんなことをしていますか？')).toContain('「エレン」 est terminé')
  })
  it('en direct : prévenue, sans qu’on lui dise en même temps de creuser', async () => {
    const s = await open('エレン、かっこいいですね！どうしてエレンが好きですか？', { chat: true })
    await speak('エレンは強いですから好きです。')
    content({ ...audio, outputTranscription: { text: 'そうですか！エレンが好きなんですね。どうして彼が好きですか？' } })
    content({ turnComplete: true })
    expect(snap.repeats).toBe(1)
    expect(sent('Tu as déjà posé cette question')).toBe(1)
    expect(sent('creuse ce même sujet')).toBe(0)
    await s.stop()
  })
})

describe('Ses explications ne sont plus coupées', () => {
  const explain = async () => {
    h.check = big
    const s = await open('どこに行きたいですか？')
    await speak('東京とか場所が行きたいです')
    await go(200)
    expect(sent(FIX)).toBe(1)
    return s
  }
  it('micro fermé dès la correction et pendant toute sa voix, puis rouvert', async () => {
    const s = await explain()
    const n = voiceSent()
    const talk = async (k: number) => { for (let i = 0; i < k; i++) { h.mic!(loud(), 0.6); await go(100) } }
    await talk(10) // il parle avant qu’elle commence
    h.playing = true
    content({ ...audio, outputTranscription: { text: 'Attends Arnold, petite pause.' } })
    await talk(15)
    content({ turnComplete: true })
    await talk(15) // sa voix joue encore
    expect(voiceSent()).toBe(n)
    h.playing = false
    await go(500)
    await talk(5)
    expect(voiceSent()).toBeGreaterThan(n)
    await s.stop()
  })
  it('Sora ne dit rien : le micro ne reste pas fermé', async () => {
    const s = await explain()
    await go(8500)
    const n = voiceSent()
    for (let i = 0; i < 8; i++) { h.mic!(loud(), 0.6); await go(100) }
    expect(voiceSent()).toBeGreaterThan(n)
    await s.stop()
  })
  it('coupée quand même : elle reprend son explication, une seule fois', async () => {
    const s = await explain()
    const cut = CUT_NOTE.slice(0, 50)
    content({ interrupted: true }) // c’est notre consigne qui coupe la réplique d’avant
    expect(sent(cut)).toBe(0)
    await go(1500)
    content({ ...audio, outputTranscription: { text: 'Attends, je t’arrête une seconde. Tu as dit' } })
    content({ interrupted: true })
    content({ inputTranscription: { text: 'おはよう。' } })
    content({ turnComplete: true })
    expect(sent(cut)).toBe(1)
    expect(snap.explaining).toBe(true)
    expect(snap.lines.some((l) => l.text.includes('おはよう'))).toBe(false)
    await go(1500)
    content({ ...audio, outputTranscription: { text: 'Je reprends : il faut dire' } })
    content({ interrupted: true })
    expect(sent(cut)).toBe(1)
    expect(toLogText({ id: 'a', at: 0, scene: 'libre', title: 'x', rep: 1, mode: 'fluide', version: '1' } as never, snap)).toContain('explications coupées puis reprises : 1')
    await s.stop()
  })
  it('« C’est bon » coupe toujours', async () => {
    const s = await explain()
    await go(1500)
    content({ ...audio, outputTranscription: { text: 'Attends Arnold' } })
    s.done()
    content({ interrupted: true })
    expect(snap.explaining).toBe(false)
    expect(sent(CUT_NOTE.slice(0, 50))).toBe(0)
    await s.stop()
  })
  it('hors explication, il peut toujours couper Sora', async () => {
    const s = await open()
    h.playing = true
    const n = voiceSent()
    for (let i = 0; i < 8; i++) { h.mic!(loud(), 0.6); await go(100) }
    expect(voiceSent()).toBeGreaterThan(n)
    await s.stop()
  })
})

describe('Phrases longues en deux parties', () => {
  it('coupées à un endroit naturel (phrases des journaux)', () => {
    expect(splitPhrase('大阪とか京都とか東京とか、たくさんの場所に行きたいです。')).toEqual(['大阪とか京都とか東京とか、', 'たくさんの場所に行きたいです。'])
    expect(splitPhrase('彼は危ないです。彼は怖いです。')).toEqual(['彼は危ないです。', '彼は怖いです。'])
    expect(splitPhrase('お寿司とかラーメンとか焼き鳥とかがたくさんあります')).toEqual(['お寿司とかラーメンとか', '焼き鳥とかがたくさんあります'])
  })
  it('courte, ou sans endroit sûr : pas coupée ; rien n’est perdu', () => {
    expect(splitPhrase('山で仕事をしました。')).toBeNull()
    expect(splitPhrase('運動したら、元気になります。')).toBeNull() // redite d’un coup, sans peine, le 30/12
    expect(splitPhrase('ありがとうございましたね')).toBeNull()
    for (const t of ['カルボナーラが一番好きです。あなたはどうですか？', '明日友達と新宿でラーメンを食べに行きます']) expect(splitPhrase(t)!.join('')).toBe(t)
  })
  it('la consigne donne les deux parties, l’une après l’autre', () => {
    const n = explainNote(big)
    expect(n).toContain('EN DEUX PARTIES')
    expect(n.indexOf('「大阪とか京都とか東京とか、」')).toBeLessThan(n.indexOf('「たくさんの場所に行きたいです。」'))
    expect(explainNote({ correct: '山で仕事をしました。' })).not.toContain('DEUX PARTIES')
  })
})

describe('Version et données', () => {
  it('version, copie de sécurité, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP701)) safeSet(LS_BACKUP701, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP701\) \?\? safeGet\(LS_BACKUP70\)/)
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'm:test': 42 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['m:test']).toBe(42)
    expect(mergeStates(emptyState(), old).ach['m:test']).toBe(42)
  })
})
