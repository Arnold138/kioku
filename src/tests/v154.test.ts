import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import kaiwa from '../components/Kaiwa.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { isKana } from '../lib/romaji'
import { drillCards } from '../lib/kaiwa/cardrill'
import { activityOf } from '../lib/kaiwa/activities'
import { emptyMemory, sanitizeMemory } from '../lib/kaiwa/memory'
import { PLACES, withPlace } from '../lib/kaiwa/places'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { applyToMemory } from '../lib/kaiwa/result'
import { ALL_SCENES, goalsFor, isChat, needFor, sceneById, sceneOfDay, VOYAGE, type Rep } from '../lib/kaiwa/scenes'
import { SUJETS, sujetsOf, TOPIC_GROUPS, TOPICS } from '../lib/kaiwa/topics'
import { checkReply, maxLen } from '../lib/kaiwa/vocab'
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

const NEW = ['train', 'auberge', 'famille', 'ecoliers', 'langue', 'parc', 'karaoke', 'cours-cuisine', 'voisin', 'appartement', 'coiffeur', 'bureau', 'nara', 'velo', 'pruniers']
const prompt = (id: string, p: Partial<PromptCtx> = {}) =>
  buildPrompt({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: 0, jlpt: 'N5', ...p } as PromptCtx)

describe('v1.54 — version et progression', () => {
  it('version identique partout, copie avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.54'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP54) ?? safeGet(LS_BACKUP531)')
  })
  it('ancienne sauvegarde et fusion entre appareils : rien ne bouge', () => {
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { first: 5 } })))
    expect(mergeStates(old, emptyState()).ach).toEqual({ first: 5 })
    expect(mergeStates(emptyState(), old).ach).toEqual({ first: 5 })
    expect(old.v).toBe(1)
    const reps = { libre: 6, ramen: 1, cafe: 1, 'ma-ville': 2, train: 1 }
    expect(sanitizeMemory({ v: 1, t: 1, reps, errs: {}, facts: [], sessions: [] }).reps).toEqual(reps)
  })
  it('les 24 anciens thèmes gardent leur place, les 15 nouveaux viennent après', () => {
    expect(VOYAGE.slice(24).map((s) => s.id)).toEqual(NEW)
    expect(sceneOfDay({}).id).toBe('resto-kyoto')
    expect(new Set(ALL_SCENES.map((s) => s.id)).size).toBe(ALL_SCENES.length)
  })
})

describe('v1.54 — les discussions sur un sujet', () => {
  it('14 sujets complets, rangés, avec 9 objectifs différents chacun', () => {
    expect(SUJETS.map((s) => s.id).sort()).toEqual(Object.keys(TOPICS).sort())
    expect(TOPIC_GROUPS.flatMap((g) => sujetsOf(g.id))).toHaveLength(14)
    for (const s of SUJETS) {
      expect(new Set(([1, 2, 3] as Rep[]).flatMap((r) => goalsFor(s, r))).size, s.id).toBe(9)
      expect(drillCards(s.id).length).toBeGreaterThan(20)
    }
    expect(needFor('Raconter une journée de travail')).toBe(3)
  })
  it('phrases courtes, lues en kana, jamais signalées comme trop dures', () => {
    for (const [id, t] of Object.entries(TOPICS)) {
      expect([t.asks.length, t.say.length], id).toEqual([4, 3])
      for (const [jp, kana, fr] of [...t.asks, ...t.say]) {
        expect(isKana(kana.replace(/[、！\s]/g, '')), kana).toBe(true)
        expect(fr.length).toBeGreaterThan(2)
      }
      for (const [jp] of t.asks) expect(checkReply(jp, 2, withPlace(new Set(), id), [], true).ok, jp).toBe(true)
    }
  })
  it('Sora est un ami : pas de rôle, il creuse, et parle de son côté', () => {
    for (const s of SUJETS) for (const j of ['N5', 'N4', 'N3'] as const) for (const mode of ['fluide', 'strict'] as const) {
      const p = prompt(s.id, { jlpt: j, mode })
      for (const x of ['tu écoutes, et tu creuses', TOPICS[s.id].side, TOPICS[s.id].path, 'comme un ami qui appelle']) expect(p, s.id).toContain(x)
      expect(p).not.toMatch(/undefined|\$\{|en jouant ton rôle|Fais-lui croire qu'il y est/)
      expect(p.split('### 10.')[1]).toContain(`« ${s.title} »`)
    }
  })
  it('l’ouverture parle du sujet et change d’un appel à l’autre', () => {
    const st = (seed: number) => activityOf(sceneById('ma-ville')!, { rep: 1, jlpt: 'N5', errors: [], seed })!.start
    expect(st(0)).toContain('どこに住んでいますか？')
    expect(new Set([0, 1, 2, 3].map(st)).size).toBe(4)
  })
  it('la discussion libre ne change pas, et ce qu’il raconte sur un sujet est retenu', () => {
    expect(activityOf(sceneById('libre')!, { rep: 1, jlpt: 'N5', errors: [], seed: 0 })).toBeNull()
    expect(prompt('libre')).toContain("c'est lui qui choisit le sujet")
    expect([isChat('libre'), isChat('sujet'), isChat('voyage'), isChat('jeux')]).toEqual([true, true, false, false])
    const sn = { lines: [{ id: 1, who: 'me', text: 'リヨンに住んでいます。' }], errors: [], successes: [], facts: [], goals: [], elapsed: 200, level: 2, jlpt: 'N5' } as unknown as Snapshot
    const tk = (id: string) => (applyToMemory(emptyMemory(), sn, id, 'fluide', 1).sessions[0] as { tk?: string[] }).tk
    expect(tk('ma-ville')).toEqual(['リヨンに住んでいます。'])
    expect(tk('ramen')).toBeUndefined()
  })
})

describe('v1.54 — les nouvelles rencontres', () => {
  it('on peut y parler de sa vie', () => {
    for (const id of ['train', 'auberge', 'famille', 'ecoliers', 'langue', 'parc', 'karaoke', 'cours-cuisine', 'voisin', 'coiffeur', 'bureau']) expect(prompt(id), id).toContain("C'est une rencontre")
    expect(PLACES.pruniers.facts).toContain('1 500 yens')
  })
  // v1.76 : Arnold a choisi trois boutons, dans l'ordre Voyage, Discuter, Jouer
  it('l’écran montre les sujets sous la discussion libre, entre les voyages et les jeux', () => {
    const at = ['<b>Discussion libre</b>', "['voyage', 'Voyage'], ['sujets', 'Discuter'], ['jeux', 'Jouer']"].map((t) => kaiwa.indexOf(t))
    expect(at[1]).toBeGreaterThan(0)
    at.splice(0, 2, ...['<b>Discussion libre</b>', "family === 'voyage' && <div", "family === 'sujets' && <div", "family === 'jeux' && <div"].map((t) => kaiwa.lastIndexOf(t)))
    expect(at[0]).toBeGreaterThan(0)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })
})

describe('v1.54 — pendant l’appel', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0 })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const run = async (closing: boolean) => {
    const s = await open({ chat: true, closing, stay: 'LE-SUJET', goals: goalsFor(sceneById('ma-ville')!, 1) })
    for (let i = 0; i < 6; i++) await talk('リヨンに住んでいます。', { verdict: 'ok', goals: [{ n: 1 }, { n: 2 }, { n: 3 }] } as Partial<CheckResult>, 'へえ、どんな町ですか？')
    const out = { mission: !!snap.mission, end: sent('Mission réussie'), stay: sent('LE-SUJET') }
    await s.stop()
    return out
  }
  it('objectifs atteints : Sora ne conclut pas et garde le sujet', async () => {
    const r = await run(false)
    expect(r.mission).toBe(true)
    expect(r.end).toBe(0)
    expect(r.stay).toBe(2)
    expect(kaiwa).toContain('closing: !isChat(sc.kind), chat: isChat(sc.kind)')
  })
  it('longueur : la même place que la discussion libre', () => { expect(maxLen(2, true)).toBe(30) })
})
