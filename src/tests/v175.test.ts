import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'

const h = vi.hoisted(() => ({
  calls: [] as Array<{ a: string; b: Record<string, unknown> }>, kv: new Map<string, unknown>(),
  strict: (_b: Record<string, unknown>): unknown => ({}), check: (_b: Record<string, unknown>): unknown => null,
}))
vi.mock('../lib/kaiwa/api', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/api')>()),
  call: async (a: string, b: Record<string, unknown> = {}) => {
    h.calls.push({ a, b })
    return a === 'strict' ? h.strict(b) : a === 'check' ? h.check(b) : a === 'hints' ? { hints: [{ start: '昨日…', full: '昨日は寿司を食べました', kana: 'きのうはすしをたべました', fr: 'Hier, j’ai mangé des sushis.' }] } : {}
  },
}))
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (x: unknown) => x }))
vi.stubGlobal('document', { body: {} })
// IndexedDB n'existe pas dans les tests : une simple table à la place
vi.mock('../lib/talks', async (orig) => ({
  ...(await orig<typeof import('../lib/talks')>()),
  kv: async (_m: string, fn: (s: unknown) => unknown) => fn({
    get: (k: string) => structuredClone(h.kv.get(k)), put: (v: unknown, k: string) => { h.kv.set(k, structuredClone(v)) }, delete: (k: string) => { h.kv.delete(k) },
  }),
}))
import { KaiwaError } from '../lib/kaiwa/api'
import { evalJob, isCounted, isJudged } from '../lib/kaiwa/estimate'
import { toLogText } from '../lib/kaiwa/log'
import { emptyMemory } from '../lib/kaiwa/memory'
import { dropThread, fixOf, isLive, isStale, loadThreads, MessageSession, newThread, openMessages, pastOf, putThread, saveThread, STALE, toSnapshot, type MsgOpts, type Thread, type View } from '../lib/kaiwa/messages'
import { buildPrompt, FRENCH, type PromptCtx } from '../lib/kaiwa/prompt'
import { applyToMemory, errorsToCards } from '../lib/kaiwa/result'
import { goalsFor, sceneById } from '../lib/kaiwa/scenes'
import { bars, dayLabel, Messages, showsTime } from '../components/KaiwaMessages'
import { loadPrefs, Setup } from '../components/Kaiwa'

const ok = (reply: string, x: object = {}) => ({ heard: '', reply, lang: 'ja', kana: 'かな', fr: 'traduction', level: 2, errors: [], objectives_done: [], scene_end: false, ...x })
const wait = () => new Promise((r) => setTimeout(r, 15))
const thread = (x: Partial<Thread> = {}): Thread => ({ ...newThread({ id: 't1', scene: 'libre', played: 0, jlpt: 'N5', level: 2, now: Date.now() }), ...x })
let views: View[] = []
const opts = (x: Partial<MsgOpts> = {}): MsgOpts => ({ system: 'SYS', runs: new Set(['昨日', '寿司', '食', '何']), weak: ['を'], goals: ['Raconter sa journée'], onUpdate: (v) => views.push(v), ...x })
const mine = (s: MessageSession) => s.thread.lines.filter((l) => l.who === 'me')
const strict = () => h.calls.filter((c) => c.a === 'strict')

beforeEach(() => {
  h.calls.length = 0
  h.kv.clear()
  views = []
  h.strict = () => ok('へえ、いいね！なにを たべましたか？')
  h.check = () => ({ verdict: 'ok', lang: 'ja', heard: '', fr: 'Hier, j’ai mangé des sushis.' })
})

describe('v1.75 — version et sauvegarde', () => {
  it('même version partout, copie de sécurité avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.75'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP75) ?? safeGet(LS_BACKUP74)')
    expect(storeSrc).toContain('!safeGet(LS_BACKUP75)) safeSet(LS_BACKUP75, raw)')
  })
  it('une ancienne sauvegarde passe telle quelle, et la fusion entre deux appareils ne perd rien', () => {
    const old = { ...emptyState(), cards: { a: { s: 'review', t: 5 } } }
    const a = sanitize(JSON.parse(JSON.stringify(old)))
    expect(Object.keys(a).sort()).toEqual(Object.keys(emptyState()).sort())
    const b = sanitize({ ...emptyState(), cards: { b: { s: 'review', t: 9 } } })
    expect(Object.keys(mergeStates(a, b).cards).sort()).toEqual(Object.keys({ ...a.cards, ...b.cards }).sort())
    expect(mergeStates(a, b).v).toBe(1)
  })
  it('sans choix fait, Sora reste en vocal', () => {
    expect(loadPrefs().write).toBeFalsy()
  })
})

describe('v1.75 — la consigne de Sora', () => {
  const p = (write: boolean, id = 'libre') => buildPrompt({ scene: sceneById(id)!, rep: 1, played: 0, level: 2, nbWords: 1, known: ['水'], targets: [], errors: [], facts: [], mode: 'strict', now: 0, jlpt: 'N5', ...(write ? { write } : {}) } as PromptCtx)
  it('par écrit : pas de pause en français ni de voix', () => {
    for (const id of ['libre', 'resto-kyoto', 'jeux']) {
      const w = p(true, id)
      expect(w).toContain('vous vous écrivez par messages')
      expect(w).toContain('Kioku affiche lui-même la correction')
      expect(w).not.toContain('### 4 bis. La pause')
      expect(w).not.toContain(FRENCH)
      expect(w).not.toContain('lu à voix haute')
      expect(w).toContain('N5')
      expect(w).not.toMatch(/undefined|null\b.*undefined/)
    }
  })
  it('à voix haute : rien ne change', () => {
    const v = p(false)
    expect(v).toContain('### 4 bis. La pause en français')
    expect(v.split(FRENCH)).toHaveLength(3)
    expect(v).not.toContain('messages** (comme sur LINE)')
  })
})

describe('v1.75 — écrire à Sora', () => {
  it('Sora écrit en premier, puis répond, sans jamais demander de son', async () => {
    const s = new MessageSession(thread(), opts())
    s.start()
    await wait()
    expect(s.thread.lines.map((l) => l.who)).toEqual(['sora'])
    s.send(' 昨日寿司を食べました ')
    expect(mine(s)[0].state).toBe('wait')
    expect(views.some((v) => v.typing)).toBe(true)
    await wait()
    expect(s.thread.lines.map((l) => l.who)).toEqual(['sora', 'me', 'sora'])
    expect(mine(s)[0]).toMatchObject({ text: '昨日寿司を食べました', fr: 'Hier, j’ai mangé des sushis.' })
    expect(mine(s)[0].state).toBeUndefined()
    expect(s.view.typing).toBe(false)
    expect(h.calls.some((c) => c.a === 'tts')).toBe(false)
    expect(strict()[1].b.text).toContain("Message d'Arnold : 昨日寿司を食べました")
  })
  it('une faute de particule est corrigée sous la bulle, et Sora continue', async () => {
    h.check = () => ({ verdict: 'big', lang: 'ja', type: 'particule', point: 'を', said: '寿司が', correct: '昨日寿司を食べました', fr: 'Hier…', explain: 'を marque ce que tu manges.' })
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    s.send('昨日寿司が食べました'); await wait()
    expect(mine(s)[0].fix).toMatchObject({ point: 'を', correct: '昨日寿司を食べました' })
    expect(s.thread.errors).toHaveLength(1)
    expect(s.thread.lines.slice(-1)[0]).toMatchObject({ who: 'sora', lang: 'ja' })
    // « Ce n'est pas une faute » : plus rien au bilan ni dans les cartes
    s.undo(mine(s)[0].id)
    expect(mine(s)[0].fix).toBeUndefined()
    expect(errorsToCards(toSnapshot(s.thread, [], 'lent').errors, {})).toEqual([])
  })
  it('une « correction » identique à sa phrase, ou sur un autre nombre, est écartée', () => {
    const c = { verdict: 'big' as const, lang: 'ja' as const, type: 'particule', point: 'を' }
    expect(fixOf({ ...c, correct: '昨日、寿司を食べました。' }, '昨日寿司を食べました', '', false)).toBeNull()
    expect(fixOf({ ...c, correct: '10時に行きます' }, '11時を行きます', '', false)).toBeNull()
    expect(fixOf({ ...c, correct: '11時に行きます' }, '11時を行きます', '', false)?.correct).toBe('11時に行きます')
  })
  it('il écrit en français : pas de correcteur, et Sora sait qu’il doit répondre en français', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    h.calls.length = 0
    s.send('comment on dit « je suis fatigué » ?'); await wait()
    expect(h.calls.map((c) => c.a)).toEqual(['strict'])
    expect(strict()[0].b.text).toContain("Arnold t'écrit en français")
  })
  it('plusieurs messages d’affilée pendant que Sora écrit : aucun n’est perdu', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    s.send('昨日です'); s.send('寿司です'); s.send('はい')
    await wait()
    expect(mine(s).map((l) => l.state)).toEqual([undefined, undefined, undefined])
    const sent = strict().map((c) => String(c.b.text).split("Message d'Arnold : ")[1] ?? '').join('\n')
    for (const t of ['昨日です', '寿司です', 'はい']) expect(sent.split(t).length, t).toBe(2)
  })
  it('sans réseau : la bulle reste « non envoyée », puis repart', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    h.strict = () => { throw new KaiwaError('Pas de réseau.', 'network') }
    s.send('昨日です'); await wait()
    expect(mine(s)[0].state).toBe('failed')
    expect(s.view).toMatchObject({ typing: false, error: { kind: 'network' } })
    h.strict = () => ok('いいね！')
    s.retry(); await wait()
    expect(mine(s)[0].state).toBeUndefined()
    expect(s.view.error).toBeUndefined()
    expect(s.thread.lines.slice(-1)[0]?.text).toBe('いいね！')
  })
  it('message trop long pour son niveau : une seule réécriture', async () => {
    h.strict = (b) => (/trop longue/.test(String(b.text)) ? ok('いいね！') : ok('きのうは とても いそがしかったですが、ともだちと いっしょに えいがを みて、それから ごはんも たべましたよ。'))
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    expect(strict()).toHaveLength(2)
    expect(s.thread.lines[0].text).toBe('いいね！')
  })
})

describe('v1.75 — vocaux', () => {
  const wav = new ArrayBuffer(64)
  it('part avec le son, et la transcription s’affiche dans la bulle', async () => {
    h.strict = (b) => (b.audio ? ok('いいね！', { heard: '昨日寿司を食べました' }) : ok('こんにちは！'))
    h.check = () => ({ verdict: 'ok', lang: 'ja', heard: '昨日寿司を食べました', fr: 'Hier…' })
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    await s.sendVoice(wav, 3, [0.1, 0.5]); await wait()
    expect(mine(s)[0]).toMatchObject({ text: '昨日寿司を食べました', voice: { sec: 3 } })
    expect(await s.voiceOf(mine(s)[0].id)).toBeTruthy()
    // rouvert plus tard : le son est toujours là, puis effacé avec la conversation
    const back = new MessageSession(s.thread, opts())
    expect((await back.voiceOf(mine(s)[0].id))?.byteLength).toBe(64)
    await dropThread(s.thread)
    expect([...h.kv.keys()].filter((k) => k.startsWith('vocal:'))).toEqual([])
  })
  it('rien d’audible : Sora n’invente pas de réponse', async () => {
    h.strict = (b) => (b.audio ? ok('すごい！', { heard: '' }) : ok('こんにちは！'))
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    await s.sendVoice(wav, 2, [0.1]); await wait()
    expect(mine(s)[0].state).toBe('unheard')
    expect(s.thread.lines).toHaveLength(2)
    expect(toSnapshot(s.thread, [], 'lent').lines).toHaveLength(1)
  })
})

describe('v1.75 — partir et revenir', () => {
  it('la conversation est gardée, et reprend sans nouveau bonjour', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    s.send('昨日です'); await wait()
    const [saved] = await loadThreads()
    expect(saved.lines).toHaveLength(3)
    h.calls.length = 0
    const again = new MessageSession(saved, opts())
    again.start(); await wait()
    expect(h.calls).toEqual([])
    again.send('はい、昨日です'); await wait()
    expect((strict()[0].b.history as unknown[]).length).toBe(4)
  })
  it('sortir pendant que Sora écrit : on retrouve la même conversation, avec sa réponse', async () => {
    const t = thread({ id: 'alive' })
    const s = openMessages(t, opts())
    s.start(); s.leave(); await wait()
    const b = openMessages((await loadThreads())[0], opts())
    expect(b).toBe(s)
    expect(b.thread.lines).toHaveLength(1)
  })
  it('deux conversations enregistrées en même temps ne s’effacent pas', async () => {
    await Promise.all([saveThread(thread()), saveThread(thread({ id: 't2', scene: 'resto-kyoto' }))])
    expect((await loadThreads()).map((t) => t.id).sort()).toEqual(['t1', 't2'])
  })
  it('un message en route quand l’app s’est fermée revient « non envoyé »', () => {
    const s = new MessageSession(thread({ lines: [{ id: 1, who: 'me', text: 'はい', at: 1, state: 'wait' }] }), opts())
    expect(mine(s)[0].state).toBe('failed')
  })
  it('une discussion laissée 6 h est finie ; une scène de voyage attend toujours', () => {
    const lines = [{ id: 1, who: 'me' as const, text: 'はい', at: 1 }]
    const now = Date.now() + STALE + 1000
    expect(isStale(thread({ lines }), now)).toBe(true)
    expect(isStale(thread({ lines }), Date.now())).toBe(false)
    expect(isStale(thread({ lines, scene: 'resto-kyoto' }), now)).toBe(false)
    expect(isStale(thread(), now)).toBe(false)
    expect(pastOf(thread({ lines }))).toHaveLength(1)
  })
})

describe('v1.75 — même bilan que la voix', () => {
  it('note, mémoire et journal acceptent une conversation écrite', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    for (let i = 0; i < 6; i++) { s.send(`昨日寿司を${i + 1}つ食べました`); await wait() }
    const sn = toSnapshot(await s.stop(), ['a'], 'lent')
    expect(isCounted(sn) && isJudged(sn)).toBe(true)
    const m = applyToMemory(emptyMemory(), sn, 'libre', 'strict', 1000)
    expect(m.sessions[0]).toMatchObject({ turns: 6, mode: 'strict', scene: 'libre' })
    expect((evalJob(sn, 1000, 'Discussion libre', ['a']).body.lines as unknown[]).length).toBeGreaterThan(6)
    const txt = toLogText({ id: 'a', at: 0, scene: 'libre', title: 'Discussion libre', rep: 1, mode: 'strict', version: APP_VERSION, msg: true }, sn)
    expect(txt).toContain('· Messages ·')
    expect(txt).toContain('A: 昨日寿司を1つ食べました')
  })
  it('les objectifs servis comptent, aussi après une fermeture de l’app', async () => {
    h.check = () => ({ verdict: 'ok', lang: 'ja', fr: 'x', goals: [{ n: 1, k: 1 }] })
    const scene = sceneById('resto-kyoto')!
    const goals = goalsFor(scene, 1, 'N5')
    const s = new MessageSession(thread({ scene: 'resto-kyoto' }), opts({ goals }))
    s.start(); await wait()
    s.send('二人です。お願いします'); await wait()
    expect(s.thread.goals).toEqual([1])
    h.calls.length = 0
    s.send('はい、二人です'); await wait()
    expect(strict()[0].b.text).toContain('Objectif 1 atteint')
  })
  it('une phrase prise dans les idées est marquée', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    await s.hints()
    expect(s.view.hints).toHaveLength(1)
    s.send('昨日は寿司を食べました'); await wait()
    expect(mine(s)[0].ideas).toContain('昨日は寿司を食べました')
  })
})

describe('v1.75 — l’écran', () => {
  it('le nom en haut, les bulles, la correction et le champ', () => {
    const now = Date.now()
    const t = thread({ lines: [
      { id: 1, who: 'sora', text: 'きのうは？', fr: 'Et hier ?', lang: 'ja', done: true, at: now },
      { id: 2, who: 'me', text: '寿司が食べました', at: now, fix: { type: 'particule', point: 'を', said: 'x', correct: '寿司を食べました', fr: 'x', explain: 'Parce que.' } },
    ] })
    const html = renderToStaticMarkup(createElement(Messages, { view: { thread: t, typing: true }, session: {} as MessageSession, scene: sceneById('libre')!, prefs: loadPrefs(), setPrefs: () => {}, back: () => {}, end: async () => {} }))
    for (const x of ['Sora', 'Et hier ?', 'À corriger', '寿司を食べました', 'Distribué', 'Sora écrit', 'placeholder="Message"', 'Enregistrer un vocal', 'Terminer']) expect(html, x).toContain(x)
  })
  it('le choix Vocal / Messages, et la reprise visible dans la liste', () => {
    const t = thread({ lines: [{ id: 1, who: 'sora', text: 'きのうは？', at: 1 }] })
    const base = { close() {}, status: null, statusErr: null, left: 9999, scene: sceneById('libre')!, rep: 1, reps: {}, errs: [], pick() {}, setPrefs() {}, nbWords: 3, go() {}, talk() {}, threads: [t] }
    const show = (write: boolean) => renderToStaticMarkup(createElement(Setup, { ...base, prefs: { ...loadPrefs(), write } } as never))
    expect(show(true)).toContain('きのうは？')
    expect(show(false)).toContain('Raconte ta journée')
    expect(show(false)).toContain('Messages')
  })
  it('dates et onde', () => {
    const now = new Date(2027, 0, 2, 9).getTime()
    expect(dayLabel(now - 86400_000, now)).toBe('Hier')
    expect(showsTime({ at: 2 * 3600_000 + 1 } as never, { at: 0 } as never)).toBe(true)
    expect(bars([], 5)).toHaveLength(5)
    expect(Math.max(...bars([0.1, 0.4]))).toBe(1)
  })
})

describe('v1.75 — rien ne se perd', () => {
  it('« Terminer » attend la réponse en route : le dernier message compte', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    h.strict = async () => { await new Promise((r) => setTimeout(r, 60)); return ok('いいね！') }
    s.send('昨日です')
    expect(await s.settle()).toBe(true)
    expect(toSnapshot(s.stop(), [], 'lent').lines.map((l) => l.text)).toEqual(['へえ、いいね！なにを たべましたか？', '昨日です', 'いいね！'])
  })
  it('un message pas parti : « Terminer » prévient une fois, puis laisse finir', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    h.strict = () => { throw new KaiwaError('Pas de réseau.', 'network') }
    s.send('昨日です'); await wait()
    expect(await s.settle()).toBe(false)
    expect(s.warn()).toBe(true)
    expect(s.view.error?.text).toContain('Terminer')
    expect(s.warn()).toBe(false)
    s.retry(); await wait()
    expect(s.warn()).toBe(true) // un nouvel essai : on prévient de nouveau
  })
  it('un message en route quand l’app se ferme empêche le rangement automatique', () => {
    const at = Date.now() - 2 * STALE
    const me = { who: 'me' as const, text: '昨日です', at, done: true }
    expect(isStale(thread({ last: at, lines: [{ ...me, id: 1 }] }), Date.now())).toBe(true)
    expect(isStale(thread({ last: at, lines: [{ ...me, id: 1 }, { ...me, id: 2, state: 'wait' }] }), Date.now())).toBe(false)
  })
  it('« Plus simple » touché trois fois ne remonte jamais le niveau', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    for (let i = 0; i < 3; i++) { s.simpler(); await wait() }
    expect(s.thread.level).toBe(1)
  })
  it('« Plus simple » sans réseau : « Réessayer » renvoie la même demande', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    const good = h.strict
    h.strict = () => { throw new KaiwaError('Pas de réseau.', 'network') }
    s.simpler(); await wait()
    expect(s.view.error?.again).toBe(true)
    h.strict = good
    s.retry(); await wait()
    expect(String(strict().slice(-1)[0].b.text)).toContain('Plus simple')
    expect(s.view.error).toBeUndefined()
  })
  it('un message renvoyé n’est pas corrigé deux fois', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    const good = h.strict
    h.strict = () => { throw new KaiwaError('Pas de réseau.', 'network') }
    s.send('昨日です'); await wait()
    s.retry(); await wait()
    h.strict = good
    s.retry(); await wait()
    expect(h.calls.filter((c) => c.a === 'check')).toHaveLength(1)
    expect(mine(s)[0].state).toBeUndefined()
  })
  it('sortir avant le premier message de Sora : gardée, et retrouvée', async () => {
    const t = thread({ id: 'vite' })
    const s = openMessages(t, opts())
    s.start(); s.leave()
    expect((await loadThreads()).map((x) => x.id)).toEqual(['vite'])
    expect(isLive(t)).toBe(true)
  })
  it('une réponse en retard ne remplace pas la conversation suivante', async () => {
    await putThread(thread({ id: 'neuve' }))
    await saveThread(thread({ id: 'ancienne' }))
    expect((await loadThreads()).map((x) => x.id)).toEqual(['neuve'])
  })
  it('finir laisse les anciennes bulles à relire', async () => {
    const t = thread({ id: 'a', lines: [{ id: 1, who: 'me', text: '昨日です', at: 1, done: true }] })
    await putThread(t)
    await dropThread(t, { ...thread({ id: 'b' }), past: pastOf(t) })
    const [n] = await loadThreads()
    expect([n.id, n.lines.length, n.past.map((l) => l.text)]).toEqual(['b', 0, ['昨日です']])
  })
  it('le bonjour de Sora a raté : la consigne de départ part avec son premier message', async () => {
    h.strict = () => { throw new KaiwaError('Pas de réseau.', 'network') }
    const s = new MessageSession(thread(), opts({ start: 'JEU-DEPART' }))
    s.start(); await wait()
    h.strict = () => ok('いいね！')
    s.send('昨日です'); await wait()
    const t = String(strict().slice(-1)[0].b.text)
    expect(t).toContain('JEU-DEPART'); expect(t).toContain('昨日です')
  })
  it('rouvrir la même conversation ne prévient pas l’écran avant qu’il soit prêt', async () => {
    const t = thread({ id: 'rouverte' })
    const s = openMessages(t, opts())
    s.start(); await wait(); s.leave()
    const b: MessageSession = openMessages(s.thread, opts({ onUpdate: () => { expect(b).toBe(s) } }))
    b.start()
    expect(b.thread.lines).toHaveLength(1)
  })
  it('perdu au palier 1 ou 2 : Sora descend au plus simple, jamais plus dur', async () => {
    for (const level of [1, 2] as const) {
      const s = new MessageSession(thread({ id: `p${level}`, level, ceil: 3, jlpt: 'N4' }), opts())
      s.start(); await wait()
      s.send('わからない'); await wait()
      expect(s.thread.level, String(level)).toBe(1)
    }
  })
  it('« Plus simple » déjà suivi n’est pas redemandé quand c’est le message d’après qui échoue', async () => {
    const s = new MessageSession(thread(), opts())
    s.start(); await wait()
    const good = h.strict
    h.strict = (b) => { if (String(b.text).includes("Message d'Arnold")) throw new KaiwaError('Pas de réseau.', 'network'); return good(b) }
    s.simpler(); s.send('昨日です'); await wait()
    expect(mine(s)[0].state).toBe('failed')
    h.strict = good
    h.calls.length = 0
    s.retry(); await wait()
    expect(strict().some((c) => String(c.b.text).includes('Plus simple'))).toBe(false)
  })
  it('« plus difficile » monte d’un cran à chaque niveau ; une question en français ne change rien', async () => {
    for (const [jlpt, level] of [['N5', 2], ['N4', 3], ['N3', 4]] as const) {
      const s = new MessageSession(thread({ id: jlpt, jlpt, level, ceil: level }), opts())
      s.start(); await wait()
      s.send('comment on dit chat ?'); await wait()
      expect(s.thread.level, jlpt).toBe(level)
      s.send('plus difficile'); await wait()
      expect(s.thread.level, jlpt).toBe(level + 1)
    }
  })
})
