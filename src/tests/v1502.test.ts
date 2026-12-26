import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import kaiwa from '../components/Kaiwa.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { activityOf, DEBATES, OBJECTS, SPOTS, STORIES } from '../lib/kaiwa/activities'
import { buildPrompt, explainNote, resumeNote, seedOf, startNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { ALL_SCENES, sceneById } from '../lib/kaiwa/scenes'
import { jpLength, MAX_LEN } from '../lib/kaiwa/vocab'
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

const errors = [{ type: 'particule', point: 'に/で', n: 3, ok: 0, last: 0, ex: '山で仕事をしました。' }]
const prompt = (id: string, now = 0, jlpt: 'N5' | 'N4' | 'N3' = 'N5', mode: 'fluide' | 'strict' = 'fluide') =>
  buildPrompt({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors, facts: [], mode, now, jlpt } as PromptCtx)
const act = (id: string, seed = 0) => activityOf(sceneById(id)!, { rep: 1, jlpt: 'N5', errors, seed })!
const ACTIVITIES = ['jeux', 'debat', 'histoire', 'particules']

describe('v1.50.2 — version et sauvegarde', () => {
  it('version identique partout, copie avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.50.2'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP502) ?? safeGet(LS_BACKUP501)')
  })
})

describe('v1.50.2 — chaque séance reste dans son thème', () => {
  it('jeu, débat, histoire, particules : aucun rôle, aucune trace de restaurant ni de thé', () => {
    for (const id of ACTIVITIES) for (const j of ['N5', 'N4', 'N3'] as const) for (const m of ['fluide', 'strict'] as const) {
      const p = prompt(id, 0, j, m)
      expect(p, id).not.toMatch(/jouant ton rôle|おちゃ|なにに しますか|je suis le serveur|serveur à mi-temps/)
      expect(p).toContain('sans jouer de personnage')
      expect(p).toContain('tu ne joues aucun personnage')
      expect(p).not.toMatch(/undefined|\$\{/)
    }
  })
  it('la séance est rappelée tout à la fin du prompt, là où elle pèse le plus', () => {
    for (const s of ALL_SCENES) {
      const end = prompt(s.id).split('### 10.')[1]
      const a = activityOf(s, { rep: 1, jlpt: 'N5', errors, seed: 0 })
      if (s.kind === 'libre') expect(a).toBeNull()
      else expect(end, s.id).toContain(a!.stay)
    }
  })
  it('la discussion libre et la correction à chaque faute ne bougent pas', () => {
    expect(prompt('libre')).toContain('deux amis au téléphone')
    expect(prompt('libre')).not.toContain('tu ne joues aucun personnage')
    expect(startNote(true, undefined)).toContain('Salue Arnold comme un ami')
    for (const s of ALL_SCENES) expect(prompt(s.id)).toContain("c'est la pause en français (§4 bis)")
  })
  it('chaque scène de voyage s’ouvre avec son titre et son personnage', () => {
    for (const s of ALL_SCENES.filter((x) => x.kind === 'voyage')) {
      expect(act(s.id).start).toContain(s.title)
      expect(act(s.id).start).toContain('en jouant ton rôle')
    }
  })
})

describe('v1.50.2 — le contenu est tiré par Kioku', () => {
  it('le prompt et la consigne de départ parlent du même objet, du même sujet, de la même histoire', () => {
    for (let k = 0; k < 40; k++) {
      const now = 1_798_000_000_000 + k * 1000, seed = seedOf(now)
      const o = OBJECTS[seed % OBJECTS.length], d = DEBATES[seed % DEBATES.length], h = STORIES[seed % STORIES.length]
      expect(prompt('jeux', now)).toContain(`「${o[0]}」`)
      expect(act('jeux', seed).start).toContain(o[1])
      expect(act('jeux', seed).start).not.toContain(`「${o[0]}」`)
      expect(prompt('debat', now)).toContain(d.proA)
      expect(act('debat', seed).start).toContain(d.a)
      expect(prompt('histoire', now)).toContain(h.twists[1])
      expect(act('histoire', seed).start).toContain(h.open)
    }
  })
  it('indices et phrases tiennent dans la longueur du N5, et ne donnent pas la réponse', () => {
    for (const [w, ...clues] of [...OBJECTS, ...SPOTS]) for (const c of clues) {
      expect(jpLength(c), c).toBeLessThanOrEqual(MAX_LEN[2])
      expect(c).not.toContain(w)
    }
    for (const h of STORIES) for (const t of [h.open, ...h.twists]) expect(jpLength(t), t).toBeLessThanOrEqual(MAX_LEN[2])
  })
  it('les questions de particules visent ses vraies erreurs', () => {
    expect(act('particules').how).toContain('どこで しごとを しますか？')
    expect(act('particules').how).toContain('なんじに おきますか？')
  })
})

describe('v1.50.2 — pendant l’appel', () => {
  it('s’il dit « on devait jouer », Sora doit le reconnaître', () => {
    const n = explainNote(undefined, true, { question: 'Nous devions jouer un jeu, pourquoi nous ne le faisons pas ?' }, act('jeux').stay)
    expect(n).toContain('ne prétends jamais que tout va bien')
    expect(n).toContain('JEU de devinettes')
    expect(resumeNote(2, act('jeux').stay)).toContain('JEU de devinettes')
    expect(explainNote(undefined, true, { question: 'x' })).not.toContain('ne prétends jamais')
  })
  it('l’écran passe la consigne et le rappel à la séance', () => {
    expect(kaiwa).toContain('start: act?.start, stay: act?.stay')
  })
})

describe('v1.50.2 — le rappel du thème part vraiment', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('WebSocket', FakeWs); h.wait = 0 })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const run = async (p: object, n: number) => {
    const s = await open(p)
    for (let i = 0; i < n; i++) await talk('たべものですか？', { verdict: 'ok', goals: [] } as Partial<CheckResult>, 'はい、そうです。')
    const k = sent('[Kioku] Rappel')
    await s.stop()
    return k
  }
  it('toutes les 3 répliques, pas plus (v1.53, avant : 4)', async () => {
    const stay = act('jeux').stay
    expect(await run({ stay }, 2)).toBe(0)
    expect(await run({ stay }, 3)).toBe(1)
    expect(await run({ stay }, 6)).toBe(2)
  })
  it('discussion libre : jamais', async () => { expect(await run({}, 8)).toBe(0) })
  it('le jeu s’ouvre sur le premier indice, pas sur un rôle', async () => {
    const s = await open({ start: act('jeux').start })
    expect(sent('premier indice')).toBe(1)
    expect(sent('en jouant ton rôle')).toBe(0)
    await s.stop()
  })
})
