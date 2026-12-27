import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { ACHIEVEMENTS, APP_VERSION } from '../lib/store'
import { StreamStretch } from '../lib/stretch'
import { cycleSpeed, JLPTS, LEVEL_OF, nextJlpt, slowerThan, type Jlpt } from '../lib/kaiwa/level'
import { checkReply, jpLength, MAX_LEN, maxLen } from '../lib/kaiwa/vocab'
import { ALL_SCENES, goalsFor, isChat, sceneById } from '../lib/kaiwa/scenes'
import { buildPrompt, tooHardNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { asksSlower, needsPause, sameAsSaid } from '../lib/kaiwa/struggle'
import { emptyMemory, sanitizeMemory, type SessionLog } from '../lib/kaiwa/memory'
import { barOf, evalJob, flushEvals, isCounted, lastJlpt, notesFor, queueEval, soraTrophies, toEvaluation, trendOf, trendText, verdict } from '../lib/kaiwa/estimate'
import { applyToMemory } from '../lib/kaiwa/result'
import { toLogText } from '../lib/kaiwa/log'
import type { Snapshot } from '../lib/kaiwa/session'
import { loadPrefs, LS_PREFS } from '../components/Kaiwa'

const NOW = Date.UTC(2026, 11, 24, 12)
const ctx = (p: Partial<PromptCtx> = {}): PromptCtx => ({ scene: sceneById('jeux')!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: NOW, ...p })
const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ status: 'ended', lines: [], level: 2, goals: [], errors: [], successes: [], facts: [], newWord: null, elapsed: 200, maxSec: 840, hearing: false, peak: 0, sceneEnded: false, jlpt: 'N5', speed: 'lent', ...p })
const me = (...t: string[]) => t.map((text, i) => ({ id: i + 1, who: 'me' as const, text, done: true }))
const seance = (d: number, n: number, scene = 'libre', j: Jlpt = 'N5'): SessionLog => ({ d, scene, sec: 200, turns: 8, errors: 0, goals: 1, level: 2, mode: 'fluide', j, ev: { j, s: [], n, good: 'g', work: 'w' } })

let store: Record<string, string> = {}
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
})

describe('v1.47 — version et sauvegarde', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.47'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP47) ?? safeGet(LS_BACKUP461)')
  })
  it('un appareil resté sur l\'ancienne version ne perd pas les notes', () => {
    const m = { ...emptyMemory(), t: 1, sessions: [seance(1, 16)] }
    // l'ancienne version relit la mémoire avec les mêmes règles, puis la réécrit
    const back = sanitizeMemory(JSON.parse(JSON.stringify(sanitizeMemory(m))))
    expect(barOf(back.sessions, 'N5').good).toBe(1)
  })
  it('une ancienne mémoire (sans niveau ni note) s\'ouvre en N5 à 0 %', () => {
    const { j: _j, ev: _e, ...old } = seance(1, 0)
    const m = sanitizeMemory({ v: 1, t: 1, level: 2, reps: { libre: 3 }, errs: {}, facts: ['x'], sessions: [old] })
    expect(lastJlpt(m)).toBe('N5')
    expect(barOf(m.sessions, 'N5')).toEqual({ pct: 0, good: 0, count: 0, ready: false })
    expect(m.reps.libre).toBe(3)
  })
  it('réglages : Lent par défaut, anciens réglages gardés, valeurs bizarres ignorées', () => {
    expect(loadPrefs().speed).toBe('lent')
    localStorage.setItem(LS_PREFS, JSON.stringify({ v40: true, mode: 'strict', slow: false, fr: 'off', jlpt: 'N9', speed: 'x' }))
    expect(loadPrefs()).toMatchObject({ mode: 'strict', fr: 'off', speed: 'lent', jlpt: undefined })
    localStorage.setItem(LS_PREFS, JSON.stringify({ v40: true, jlpt: 'N4', speed: 'normal' }))
    expect(loadPrefs()).toMatchObject({ speed: 'normal', jlpt: 'N4' })
  })
})

describe('v1.47 — les trois niveaux', () => {
  it('longueurs : 20, 35 et 60 caractères', () => {
    expect(JLPTS.map((j) => MAX_LEN[LEVEL_OF[j]])).toEqual([20, 35, 60])
  })
  it('les répliques du jeu du 24/12 sont bien jugées trop longues en N5', () => {
    const all = new Set<string>()
    for (const t of ['私も元気いっぱいです！京都は今日、とても涼しいですよ。さあ、ゲームを始めましょうか。私が考えているものを、当ててください！', 'はい！では第一のヒントです。そこは、とても有名なお寺があります。紅葉がとても綺麗な場所ですよ。']) expect(checkReply(t, LEVEL_OF.N5, all).tooLong).toBe(true)
    for (const t of ['いいですね。なにを たべますか？', 'たべものです。']) expect(checkReply(t, LEVEL_OF.N5, all).ok).toBe(true)
  })
  it('chaque séance, à chaque niveau : la règle ouvre et ferme le prompt, sans l\'ancien « N4 et N3 »', () => {
    for (const scene of ALL_SCENES) for (const j of JLPTS) for (const mode of ['fluide', 'strict'] as const) {
      const p = buildPrompt(ctx({ scene, jlpt: j, level: LEVEL_OF[j], mode }))
      expect(p).toContain(`tu parles en ${j}`)
      expect(p.split(`${maxLen(LEVEL_OF[j], isChat(scene.kind))} caractères japonais au maximum`).length).toBe(3)
      expect(p).not.toMatch(/entre JLPT N4 et N3|Le débit n'est pas le problème|undefined/)
      expect(p.trimEnd().split('### 10.')[1]).toContain(j)
    }
  })
  it('les exemples donnés à Sora en N5 respectent la règle N5', () => {
    const good = /Exemples de bonnes répliques : (.*)/.exec(buildPrompt(ctx({ jlpt: 'N5' })))![1]
    for (const [, t] of good.matchAll(/「([^」]+)」/g)) expect(jpLength(t)).toBeLessThanOrEqual(20)
  })
  it('jeu : Sora ne pose pas les questions à sa place', () => {
    expect(buildPrompt(ctx({ jlpt: 'N5' }))).toContain('tu ne poses jamais de question à sa place')
  })
  it('objectifs à la portée du N5, inchangés au-dessus', () => {
    expect(goalsFor(sceneById('debat')!, 1, 'N5').join()).not.toMatch(/から|と思う/)
    expect(goalsFor(sceneById('debat')!, 1, 'N4').join()).toMatch(/から/)
    for (const s of ALL_SCENES) expect(goalsFor(s, 1, 'N5')).toHaveLength(3)
  })
  it('le rappel donne la limite en chiffres', () => {
    expect(tooHardNote([], true, 0, 2)).toContain('20 caractères')
  })
  it('Sora connaît le bilan des dernières conversations', () => {
    expect(buildPrompt(ctx({ notes: [{ good: 'ta commande', work: 'で et まで' }] }))).toContain('で et まで')
  })
})

describe('v1.47 — la vitesse', () => {
  it('trois positions, dans les deux sens', () => {
    expect([cycleSpeed('lent'), cycleSpeed('tres-lent'), cycleSpeed('normal')]).toEqual(['tres-lent', 'normal', 'lent'])
    expect(slowerThan('tres-lent')).toBe('tres-lent')
    for (const t of ['moins vite', 'ゆっくりお願いします', 'tu parles trop vite']) expect(asksSlower(t)).toBe(true)
    expect(asksSlower('ピザをください')).toBe(false)
  })
  const SR = 24000
  const tone = (sec: number, f = 200) => Float32Array.from({ length: Math.round(SR * sec) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / SR))
  const run = (x: Float32Array, speed: number, size: number) => {
    const st = new StreamStretch(SR, speed)
    const out: number[] = []
    let late = 0
    for (let i = 0; i < x.length; i += size) {
      out.push(...st.push(x.slice(i, i + size)))
      late = Math.max(late, Math.min(i + size, x.length) / speed - out.length)
    }
    out.push(...st.flush())
    return { y: Float32Array.from(out), late: late / SR }
  }
  const freq = (y: Float32Array) => { let n = 0; for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) n++; return n / (y.length / SR) }
  for (const speed of [0.7, 0.85]) for (const size of [480, 960, 5000]) {
    it(`×${speed}, morceaux de ${size} : plus long, même hauteur, sans clic, moins de 0,1 s de retard`, () => {
      const { y, late } = run(tone(2), speed, size)
      expect(y.length / SR).toBeGreaterThan((2 / speed) * 0.96)
      expect(y.length / SR).toBeLessThan((2 / speed) * 1.02)
      expect(Math.abs(freq(y) - 200)).toBeLessThan(5)
      let jump = 0
      for (let i = 1; i < y.length; i++) jump = Math.max(jump, Math.abs(y[i] - y[i - 1]))
      expect(jump).toBeLessThan(0.06) // le son d'origine saute de 0,026 au plus
      expect(late).toBeLessThan(0.1)
    })
  }
  it('un morceau trop court ressort tel quel', () => {
    const x = tone(0.01)
    const st = new StreamStretch(SR, 0.7)
    expect(st.push(x)).toHaveLength(0)
    expect(Array.from(st.flush())).toEqual(Array.from(x))
  })
})

describe('v1.47 — le niveau oral estimé', () => {
  const six = me('こんにちは', '元気です', '水をください', 'はい', '魚が好きです', 'ありがとう')
  it('il faut 6 phrases en japonais, sans coupures', () => {
    expect(isCounted(snap({ lines: six }))).toBe(true)
    expect(isCounted(snap({ lines: six.slice(1) }))).toBe(false)
    expect(isCounted(snap({ lines: [...six.slice(1), ...me('je ne comprends pas')] }))).toBe(false)
    expect(isCounted(snap({ lines: six, cuts: ['a', 'b'] }))).toBe(false)
  })
  it('une fausse correction n\'est pas une faute', () => {
    const c = { lang: 'ja' as const, verdict: 'big' as const, heard: '車がありますか？', said: 'が', correct: '車がありますか' }
    expect(sameAsSaid(c)).toBe(true)
    expect(needsPause(c)).toBe(false)
    expect(needsPause({ ...c, heard: '車はありますか' })).toBe(true)
  })
  it('note sur 20, bornée ; réponse incomplète refusée', () => {
    expect(toEvaluation({ understand: 4, japanese: 9, correct: 2.4, variety: -1, autonomy: '3', good: 'a', work: 'b' }, 'N5')).toEqual({ j: 'N5', s: [4, 4, 2, 0, 3], n: 13, good: 'a', work: 'b' })
    expect(toEvaluation({ understand: 4 }, 'N5')).toBeNull()
    expect(toEvaluation({}, 'N5')).toBeNull()
  })
  it('la barre avance, ne recule jamais, et le niveau demande 5 bonnes conversations dans 3 séances', () => {
    const s: SessionLog[] = []
    let last = 0
    for (const n of [16, 5, 12, 17, 3, 15]) { s.push(seance(s.length + 1, n)); const p = barOf(s, 'N5').pct; expect(p).toBeGreaterThanOrEqual(last); last = p }
    const same = [1, 2, 3, 4, 5, 6].map((d) => seance(d, 18))
    expect(barOf(same, 'N5')).toMatchObject({ ready: false, pct: 95 })
    const varied = ['libre', 'jeux', 'resto-kyoto', 'libre', 'jeux'].map((sc, i) => seance(i + 1, 15, sc))
    expect(barOf(varied, 'N5')).toMatchObject({ ready: true, pct: 100 })
    expect(barOf(varied, 'N4').pct).toBe(0)
    expect([nextJlpt('N5'), nextJlpt('N3')]).toEqual(['N4', null])
  })
  it('l\'avis est franc, et compare aux dernières fois', () => {
    const s = [seance(1, 10), seance(2, 10), seance(3, 15), seance(4, 6), seance(5, 11)]
    expect([1, 2, 3, 4, 5].map((d) => trendOf(s, d))).toEqual(['first', 'same', 'up', 'down', 'same'])
    expect(trendText('same', 16)).toBe('Toujours aussi bon.')
    expect(trendText('same', 8)).toContain('ne bouge pas')
    expect(verdict(18)).toBe('Excellent')
    expect(verdict(3)).toContain('Raté')
    expect(notesFor(s)).toHaveLength(3)
  })
  it('trophées', () => {
    expect(soraTrophies([], snap({ lines: six, goals: [2] }), 'jeux')).toEqual(['soJa', 'soGame'])
    expect(soraTrophies([], snap({ lines: [...six, ...me('je ne sais pas le mot')] }), 'libre')).toEqual([])
    const ids = ['libre', 'jeux', 'resto-kyoto', 'libre', 'jeux'].map((sc, i) => seance(i + 1, 15, sc))
    expect(soraTrophies(ids)).toEqual(['soN5'])
    for (const id of ['soJa', 'soGame', 'so10', 'soN5', 'soN4', 'soN3']) expect(ACHIEVEMENTS.some((a) => a.id === id)).toBe(true)
  })
  it('la note arrive après coup, et repart plus tard si le réseau manque', async () => {
    const s = snap({ lines: six })
    store['kioku:kaiwa:mem'] = JSON.stringify(applyToMemory(emptyMemory(), s, 'libre', 'fluide', NOW))
    queueEval(evalJob(s, NOW, 'Libre', ['a', 'b', 'c']))
    expect(await flushEvals(async () => { throw new Error('réseau') })).toBeNull()
    const m = await flushEvals(async () => ({ understand: 3, japanese: 4, correct: 3, variety: 3, autonomy: 3, good: 'g', work: 'w' }))
    expect(m!.sessions[0]).toMatchObject({ d: NOW, j: 'N5', ev: { n: 16 } })
    expect(sanitizeMemory(JSON.parse(store['kioku:kaiwa:mem'])).sessions[0].ev?.n).toBe(16)
    expect(await flushEvals(async () => { throw new Error('rien à demander') })).toBeNull()
  })
  it('après 3 échecs, la note est abandonnée (pas d\'appels sans fin)', async () => {
    queueEval(evalJob(snap({ lines: six }), 1, 'x', []))
    const ask = vi.fn(async () => { throw new Error('non') })
    for (let i = 0; i < 5; i++) await flushEvals(ask)
    expect(ask).toHaveBeenCalledTimes(3)
  })
  it('journal : la part de répliques trop longues', () => {
    expect(toLogText({ id: 'a', at: 0, scene: 'jeux', title: 'Jeux', rep: 1, mode: 'fluide', version: '1.47.0' }, snap({ said: { n: 9, long: 2 }, eased: 1 }))).toContain('niveau N5 · vitesse lent · répliques trop longues : 2 sur 9 · « Plus simple » : 1')
  })
  it('serveur : niveau facultatif (une ancienne app marche toujours), action evaluate', () => {
    expect(server).toContain("jlptOf(b.jlpt) ?? 'N4-N3'")
    expect(server).toContain("if (action === 'evaluate')")
  })
})
