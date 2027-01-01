import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { buildPrompt, explainNote, slipNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { graveErrors, isSlip, needsPause, slipTip, splitSlip, wrongPart, type CheckResult } from '../lib/kaiwa/struggle'
import { accuracy } from '../lib/kaiwa/result'
import { beforeOf, evalJob, toEvaluation } from '../lib/kaiwa/estimate'
import { emptyMemory, sanitizeMemory, type SessionLog } from '../lib/kaiwa/memory'
import { fixOf } from '../lib/kaiwa/messages'
import { toLogText } from '../lib/kaiwa/log'
import { detail } from '../lib/talks'
import { sceneById } from '../lib/kaiwa/scenes'

const h = vi.hoisted(() => ({
  mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), check: null as unknown, wait: 0, strict: [] as Array<Record<string, unknown>>, said: [] as string[], reply: {} as unknown,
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

const LONG = '昨日友達と寿司食べました。とても美味しかったです。また行きたいです。'
const RIGHT = '昨日友達と寿司を食べました。とても美味しかったです。また行きたいです。'
const slip = { verdict: 'big', gravity: 'light', type: 'particule', point: 'を', said: '寿司食べました', correct: RIGHT, fr: 'Hier…', explain: 'Il manque を.', tip: "N'oublie pas la particule を : 「寿司を食べました」." } as const
const grave = { verdict: 'big', gravity: 'heavy', type: 'vocabulaire', point: '借りる', said: 'かします', correct: '日曜日に駅の近くの図書館で新しい本を借ります。', fr: "J'emprunte un nouveau livre.", explain: 'かします = prêter.' } as const
const as = (c: object): CheckResult => ({ lang: 'ja', ...c })

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0; h.strict = []; h.said = [] })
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

describe('v1.77 — version et sauvegarde', () => {
  it('même version partout, copie de sécurité avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.77'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP77) ?? safeGet(LS_BACKUP76)')
    expect(storeSrc).toContain('!safeGet(LS_BACKUP77)) safeSet(LS_BACKUP77, raw)')
  })
  it('une ancienne sauvegarde passe telle quelle, et la fusion entre deux appareils ne perd rien', () => {
    const a = sanitize({ ...emptyState(), cards: { a: { s: 'review', t: 5 } } })
    const b = sanitize({ ...emptyState(), cards: { b: { s: 'review', t: 9 } } })
    expect(Object.keys(a).sort()).toEqual(Object.keys(emptyState()).sort())
    expect(Object.keys(mergeStates(a, b).cards).sort()).toEqual(Object.keys({ ...a.cards, ...b.cards }).sort())
    expect(mergeStates(a, b).v).toBe(1)
  })
  it('la mémoire de Sora garde les anciennes notes et le nouveau progrès', () => {
    const ev = { j: 'N5', s: [4, 4, 3, 3, 3], n: 17, good: 'a', work: 'b' }
    const m = { ...emptyMemory(), sessions: [{ d: 1, ev }, { d: 2, ev: { ...ev, up: 'mieux' } }] }
    expect(sanitizeMemory(JSON.parse(JSON.stringify(m))).sessions).toEqual(m.sessions)
  })
})

describe('v1.77 — petite faute à voix haute', () => {
  it('trois longues phrases, une particule oubliée : une remarque, la réponse, aucune pause', async () => {
    const s = await open()
    await speak(LONG, slip)
    expect(sent('MODE EXPLICATION')).toBe(0)
    expect(sent('PETITE FAUTE')).toBe(1)
    await redo("N'oublie pas la particule を : 「寿司を食べました」. いいですね！どこで食べましたか？")
    expect(snap.explaining).toBeFalsy()
    expect(snap.slips).toBe(1)
    expect(snap.pauses).toBeUndefined()
    expect(snap.errors).toMatchObject([{ point: 'を', light: true }])
    const sora = snap.lines.filter((l) => l.who === 'sora').slice(-2)
    expect(sora.map((l) => [l.lang, l.done])).toEqual([['fr', true], ['ja', true]])
    expect(sora[1].text).toBe('いいですね！どこで食べましたか？')
    await s.stop()
  })
  it('sa réponse déjà prête, mais pas entendue, est refaite après la remarque et quitte l’écran', async () => {
    const s = await open()
    h.wait = 1500
    await speak(LONG, slip)
    content({ ...audio, outputTranscription: { text: 'へえ、いいですね。' } })
    await go(1600)
    expect(sent('PETITE FAUTE')).toBe(1)
    expect(snap.lines.some((l) => l.text.includes('へえ'))).toBe(false)
    await redo("Petit détail : 「寿司を」. どこで食べましたか？")
    expect(snap.explaining).toBeFalsy()
    await s.stop()
  })
  it('réponse finie mais retenue jusqu’au verdict : elle est refaite aussi, rien ne reste bloqué', async () => {
    const s = await open()
    h.wait = 1500
    await speak(LONG, slip)
    content({ ...audio, outputTranscription: { text: 'へえ、いいですね。' } })
    content({ turnComplete: true })
    await go(1600)
    expect(sent('PETITE FAUTE. Arnold')).toBe(1)
    expect(snap.lines.some((l) => l.text.includes('へえ'))).toBe(false)
    await s.stop()
  })
  it('il entend déjà la réponse : elle n’est pas coupée, la remarque ouvre la réplique suivante', async () => {
    const s = await open()
    h.wait = 4500
    await speak(LONG, slip)
    content({ ...audio, outputTranscription: { text: 'へえ、いいですね。' } })
    await go(4600)
    expect(sent('PETITE FAUTE')).toBe(0)
    content({ turnComplete: true })
    await go(50)
    expect(sent("PETITE FAUTE dans ce qu'Arnold a dit juste avant")).toBe(1)
    const note = ws().sent.find((x) => x.includes('PETITE FAUTE'))!
    expect(JSON.parse(note).clientContent.turnComplete).toBe(false)
    expect(snap.lines.some((l) => l.text.includes('へえ'))).toBe(true)
    await s.stop()
  })
  it('deux petites fautes de suite : toujours pas de pause', async () => {
    const s = await open()
    for (let i = 0; i < 2; i++) { await speak(LONG, { ...slip, correct: RIGHT + i }); await redo('Petit détail : 「寿司を」. どこで食べましたか？') }
    expect(sent('PETITE FAUTE')).toBe(2)
    expect(sent('§4 bis')).toBe(0)
    expect(snap.explaining).toBeFalsy()
    await s.stop()
  })
  it('petites fautes jugées tard, trois fois de suite : jamais la pause « il galère »', async () => {
    const s = await open()
    h.wait = 4500
    for (let i = 0; i < 4; i++) {
      await speak(LONG, { ...slip, correct: RIGHT + i })
      content({ outputTranscription: { text: 'へえ、いいですね。' } })
      content({ turnComplete: true })
      await go(4600)
    }
    expect(snap.errors).toHaveLength(4)
    expect(sent('il galère')).toBe(0)
    await s.stop()
  })
  it('Sora fait la remarque d’elle-même : ce n’est pas une explication ; une vraie pause en reste une', async () => {
    const s = await open()
    await speak(LONG, { verdict: 'ok' })
    content({ ...audio, outputTranscription: { text: "N'oublie pas la particule を : 「寿司を」. いいですね！どこで食べましたか？" } })
    await go(50)
    content({ turnComplete: true })
    await go(50)
    expect(snap.explaining).toBeFalsy()
    expect(snap.lines.slice(-1)[0]).toMatchObject({ lang: 'ja', text: 'いいですね！どこで食べましたか？' })
    await speak(LONG, { verdict: 'ok' })
    content({ ...audio, outputTranscription: { text: 'Attends, petite pause. Redis-la. 寿司を食べました。' } })
    await go(50)
    content({ turnComplete: true })
    await go(50)
    expect(snap.explaining).toBe(true)
    await s.stop()
  })
  it('l’ancienne réponse arrive encore après la consigne : la remarque reste reconnue', async () => {
    const s = await open()
    await speak(LONG, slip)
    await go(400)
    content({ ...audio, outputTranscription: { text: 'へえ、いいですね。' } })
    await redo("N'oublie pas la particule を. どこで食べましたか？")
    expect(snap.explaining).toBeFalsy()
    expect(snap.lines.some((l) => l.text.includes('へえ'))).toBe(false)
    expect(snap.lines.slice(-1)[0].text).toBe('どこで食べましたか？')
    await s.stop()
  })
  it('vraie faute dans une longue phrase : Sora s’arrête comme avant', async () => {
    const s = await open()
    await speak('本をかします', grave)
    expect(sent('MODE EXPLICATION')).toBe(1)
    expect(sent('PETITE FAUTE')).toBe(0)
    expect(snap.explaining).toBe(true)
    expect(snap.errors[0].light).toBeUndefined()
    await s.stop()
  })
})

describe('v1.77 — reconnaître la gravité', () => {
  it('petite, vraie, ou serveur d’avant', () => {
    expect(isSlip(as(slip))).toBe(true)
    expect(isSlip(as(grave))).toBe(false)
    expect(isSlip(as({ ...slip, gravity: undefined }))).toBe(false)
    expect(needsPause(as({ ...slip, gravity: undefined }))).toBe(true)
    expect(isSlip(as({ ...slip, verdict: 'small' }))).toBe(false)
    expect(graveErrors([{ type: 'particule' }, { type: 'naturel' }, { type: 'vocabulaire' }])).toBe(1)
  })
  it('seule la phrase fausse est à redire', () => {
    expect(wrongPart({ heard: LONG, correct: RIGHT })).toBe('昨日友達と寿司を食べました。')
    expect(wrongPart({ correct: RIGHT })).toBe(RIGHT)
    expect(wrongPart({ heard: 'x', correct: '本を借ります。' })).toBe('本を借ります。')
    const n = explainNote({ ...as(slip), heard: LONG })
    expect(n).toContain('Ses autres phrases étaient bonnes')
    expect(n).toContain('ne lui fais redire que 「昨日友達と寿司を食べました。」')
    expect(n).toContain('UN SEUL ESSAI')
    expect(explainNote(as(grave))).not.toContain('autres phrases')
  })
  it('la remarque : celle du correcteur, sinon la bonne phrase', () => {
    expect(slipTip(as(slip))).toBe(slip.tip)
    expect(slipTip(as({ ...slip, heard: LONG, tip: '' }))).toBe('Il manque を. On dit : 「昨日友達と寿司を食べました」.')
    expect(slipTip(as({ ...slip, heard: LONG, tip: 'a_b{' }))).toContain('On dit :')
    expect(slipNote(as(slip))).toContain('Ne lui fais RIEN redire')
  })
  it('remarque et réponse séparées, sans couper une particule en deux', () => {
    expect(splitSlip("N'oublie pas la particule を. いいですね！どこ？")).toEqual(["N'oublie pas la particule を.", 'いいですね！どこ？'])
    expect(splitSlip("Ici, c'est で, pas に : 「公園で」. だれと？")).toEqual(["Ici, c'est で, pas に : 「公園で」.", 'だれと？'])
    expect(splitSlip('いいですね。どこ？')).toBeNull()
    expect(splitSlip("N'oublie pas la particule を.")).toBeNull()
    expect(splitSlip('On dit : 「食べました。」. いいですね！')).toEqual(['On dit : 「食べました。」.', 'いいですね！'])
    expect(splitSlip('On dit : 「食べました。とても」.')).toBeNull()
    expect(splitSlip('Pour dire ça, tu dis ceci. 「食べました」')).toBeNull()
  })
})

describe('v1.77 — bilan, note et messages', () => {
  const lines = Array.from({ length: 4 }, (_, i) => ({ id: i, who: 'me' as const, text: '寿司を食べました', done: true }))
  const err = (x: object = {}) => ({ type: 'particule', point: 'を', said: 'a', correct: '寿司を食べました', fr: 'x', explain: 'y', ...x })
  it('une petite faute coûte un quart de phrase fausse', () => {
    expect(accuracy(lines, [err()])).toBe(75)
    expect(accuracy(lines, [err({ light: true })])).toBe(94)
  })
  it('le journal la compte à part, et le profil la retrouve', () => {
    const sn = { ...snapOf(), lines, errors: [err({ light: true }), err({ correct: '本を読みます', explain: 'z' })] }
    const d = detail(toLogText({ id: 'x', at: 0, scene: 'libre', mode: 'fluide' } as never, sn as never), 'libre', [])
    expect(d.errs).toHaveLength(2)
    expect(d.light).toBe(1)
    expect(detail('A: 寿司を食べました', 'libre', [])).not.toHaveProperty('light')
  })
  it('la relecture reçoit les notes d’avant et rend le progrès', () => {
    const ev = (n: number) => ({ j: 'N5', s: [3, 3, 3, 3, 3], n, good: `g${n}`, work: 'w' })
    const day = 86400_000
    const past = [60, 20, 14, 10, 5, 3, 1].map((x, i) => ({ d: (100 - x) * day, ev: ev(10 + i) })) as unknown as SessionLog[]
    expect(beforeOf(past, 100 * day).map((x) => x.days)).toEqual([20, 14, 5, 3, 1])
    const sn = { ...snapOf(), lines, errors: [err({ light: true })] } as never
    expect(evalJob(sn, 100 * day, 'x', [], undefined, past).body).toMatchObject({ errors: [{ light: true }], before: [{ days: 20 }, {}, {}, {}, {}] })
    expect(evalJob(sn, 100 * day, 'x', []).body).not.toHaveProperty('before')
    const raw = { understand: 4, japanese: 4, correct: 3, variety: 3, autonomy: 3, good: 'a', work: 'b' }
    expect(toEvaluation({ ...raw, up: 'Tes phrases sont plus longues.' }, 'N5')?.up).toBe('Tes phrases sont plus longues.')
    expect(toEvaluation({ ...raw, up: '' }, 'N5')).not.toHaveProperty('up')
  })
  it('en mode Messages, la petite faute est marquée aussi', () => {
    expect(fixOf(as(slip), LONG, '', false)).toMatchObject({ light: true })
    expect(fixOf(as(grave), '本をかします', '', false)).not.toHaveProperty('light')
  })
  it('consignes : Sora et le serveur suivent la même règle', () => {
    const p = (mode: 'fluide' | 'strict') => buildPrompt({ scene: sceneById('libre')!, rep: 1, level: 2, nbWords: 3, known: [], targets: [], errors: [], facts: [], mode, now: 0 } as PromptCtx)
    for (const m of ['fluide', 'strict'] as const) {
      expect(p(m)).toContain('**il ne redit rien**')
      expect(p(m)).not.toContain('une petite faute compte aussi')
      expect(p(m)).not.toContain("\\'")
    }
    expect(server).toContain("required: ['heard', 'lang', 'verdict', 'fr', 'gravity']")
    expect(server).toContain('ne touche que des particules est toujours « light »')
  })
})

describe('v1.77 — Pas à pas', () => {
  it('la remarque est dite avant la réponse, sans demande de plus à Google', async () => {
    const s = new KaiwaSession({ mode: 'strict', ptt: true, system: 's', level: 2, runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x } } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
    h.reply = { heard: '', reply: 'こんにちは', lang: 'ja', kana: '', level: 2, errors: [], objectives_done: [], scene_end: false }
    void s.start(); await go(100)
    h.reply = { heard: LONG, reply: 'どこで？', lang: 'ja', kana: '', level: 2, errors: [], objectives_done: [], scene_end: false }
    // Sora a noté la même faute, écrite autrement
    h.reply = { ...(h.reply as object), errors: [{ type: 'particule', point: 'を', said: '寿司食べました', correct: '友達と寿司を食べた', fr: 'x', explain: 'y' }] }
    h.check = { lang: 'ja', heard: LONG, ...slip }
    const n = h.strict.length
    h.said = []
    void (s as unknown as { strictTurn(t: object): Promise<void> }).strictTurn({ wav: new ArrayBuffer(100), sec: 2 })
    await go(500)
    expect(h.strict.slice(n).filter((b) => String(b.text).includes('MODE EXPLICATION'))).toHaveLength(0)
    expect(h.said).toEqual([slip.tip, 'どこで？'])
    expect(snap.explaining).toBeFalsy()
    expect(snap.slips).toBe(1)
    expect(snap.lines.slice(-2).map((l) => l.lang)).toEqual(['fr', 'ja'])
    expect(snap.errors).toMatchObject([{ light: true }])
    expect(accuracy(snap.lines, snap.errors)).toBe(75)
    await s.stop()
  })
})

function snapOf() { return { status: 'ended', level: 2, goals: [], successes: [], facts: [], newWord: null, elapsed: 60, maxSec: 0, hearing: false, peak: 0, sceneEnded: false, jlpt: 'N5', speed: 'lent' } }
