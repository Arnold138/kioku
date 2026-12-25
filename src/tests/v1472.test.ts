import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { countGoals, doneGoals, numberLines } from '../lib/kaiwa/goals'
import { evalJob, flushEvals, isCounted, isJudged, queueEval, soraTrophies } from '../lib/kaiwa/estimate'
import { ALL_SCENES, goalsFor, needFor, sceneById } from '../lib/kaiwa/scenes'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { emptyMemory, sanitizeMemory, type SessionLog } from '../lib/kaiwa/memory'
import type { Snapshot } from '../lib/kaiwa/session'

const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ status: 'ended', lines: [], level: 2, goals: [], errors: [], successes: [], facts: [], newWord: null, elapsed: 510, maxSec: 840, hearing: false, peak: 0, sceneEnded: false, jlpt: 'N5', speed: 'lent', ...p })
const talk = (...t: Array<[who: 'me' | 'sora', text: string]>) => t.map(([who, text], i) => ({ id: i + 1, who, text, done: true }))
const libre = goalsFor(sceneById('libre')!, 4, 'N5')
const log = (d: number, p: Partial<SessionLog> = {}): SessionLog => ({ d, scene: 'libre', sec: 510, turns: 8, errors: 0, goals: 0, level: 2, mode: 'fluide', j: 'N5', ...p })
const marks = { understand: 3, japanese: 4, correct: 2, variety: 2, autonomy: 2, good: 'g', work: 'w' }

/** Le début de la vraie conversation du 24/12 au soir (0 objectif coché alors qu'il racontait sa journée). */
const soir = talk(
  ['sora', '私も元気です！今日、何をしましたか？'],
  ['me', '今日は仕事しました。そして日本語を勉強しました。あなたは、どうですか？'],
  ['sora', '運転ですね！どこ'],
  ['me', '2 時間くらい運転しました。'],
  ['me', '２時間ぐらい運転しました。'],
  ['me', 'はい、遠くへ行きました。僕は山へ行きました。'],
  ['me', '高い山が好きです。私は毎日山へ行きたいです。'],
)

let store: Record<string, string> = {}
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
})
const save = (...s: SessionLog[]) => localStorage.setItem('kioku:kaiwa:mem', JSON.stringify({ ...emptyMemory(), t: 1, sessions: s }))

describe('v1.47.2 — version et sauvegarde', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.47.2'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP472) ?? safeGet(LS_BACKUP471)')
  })
  it('un ancien appareil garde le résultat, une ancienne séance reste lisible', () => {
    const m = sanitizeMemory(JSON.parse(JSON.stringify({ ...emptyMemory(), sessions: [log(1), log(2, { gl: { ok: [1], n: [4, 1, 0] } })] })))
    expect(m.sessions[0].gl).toBeUndefined()
    expect(m.sessions[1].gl).toEqual({ ok: [1], n: [4, 1, 0] })
  })
})

describe('v1.47.2 — combien de phrases', () => {
  it('raconter : 3 ; demander : 1 ; le nombre écrit dans l\'objectif est respecté', () => {
    expect(libre.map(needFor)).toEqual([3, 3, 3])
    expect(goalsFor(sceneById('libre')!, 1, 'N4').map(needFor)).toEqual([3, 3, 3])
    expect(needFor('Demander l\'heure du dîner')).toBe(1)
    for (const s of ALL_SCENES) for (const g of [...s.goals.flat(), ...(s.easy ?? [])]) {
      const n = /\b(\d) (questions|fois)/.exec(g)
      if (n) expect(needFor(g), g).toBe(Number(n[1]))
      if (/^Raconter/.test(g)) expect(needFor(g), g).toBe(3)
    }
  })
  it('Sora connaît le minimum et le fait continuer ; une scène à une phrase ne change pas', () => {
    const ctx = (id: string): PromptCtx => ({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: 0, jlpt: 'N5' })
    expect(buildPrompt(ctx('libre'))).toMatch(/aujourd'hui \(3 phrases différentes au moins\)[\s\S]*それから？/)
    expect(buildPrompt(ctx('resto-kyoto'))).not.toContain('phrases différentes au moins')
  })
})

describe('v1.47.2 — le compte', () => {
  it('numérote seulement ses phrases japonaises', () => {
    const { lines, mine } = numberLines(soir)
    expect(lines[0]).toEqual({ role: 'model', text: '私も元気です！今日、何をしましたか？' })
    expect(lines[1].text).toBe('[1] 今日は仕事しました。 [2] そして日本語を勉強しました。 [3] あなたは、どうですか？')
    expect(mine).toHaveLength(9)
    expect(numberLines(talk(['me', 'je comprends pas'])).lines[0].text).toBe('je comprends pas')
  })
  const { mine } = numberLines(soir)
  const count = (...phrases: unknown[]) => countGoals({ objectives: [{ n: 1, phrases }] }, libre, mine)![0]
  it('la conversation du 24/12 : objectif 1 réussi, sans que Sora l\'ait coché', () => {
    const n = countGoals({ objectives: [{ n: 1, phrases: [1, 2, 5, 6, 7] }, { n: 2, phrases: [8] }, { n: 3, phrases: [9] }] }, libre, mine)!
    expect(n).toEqual([5, 1, 1])
    expect(doneGoals(libre, [], n)).toEqual([1])
  })
  it('une seule phrase ne suffit pas, même si Sora l\'a cochée', () => {
    expect(doneGoals(libre, [1], [1, 0, 0])).toEqual([])
    expect(doneGoals(libre, [], [3, 2, 0])).toEqual([1])
  })
  it('objectif à une phrase : la relecture ajoute, elle n\'enlève jamais', () => {
    const g = goalsFor(sceneById('ryokan-hakone')!, 2, 'N5')
    expect(doneGoals(g, [1], [0, 0, 1])).toEqual([1, 3])
  })
  it('même phrase redite, はい et numéros inventés ne gonflent pas le compte', () => {
    expect(count(1, 1, 99, 0, 'x', null)).toBe(1)
    const m = ['山へ行きました。', '山へ 行きました', 'はい。']
    expect(countGoals({ objectives: [{ n: 1, phrases: [1, 2, 3] }] }, libre, m)![0]).toBe(1)
  })
  it('réponse inutilisable : on ne touche à rien', () => {
    for (const r of [null, {}, { objectives: 'x' }]) expect(countGoals(r, libre, mine)).toBeNull()
    expect(countGoals({ objectives: [null, { n: 1 }] }, libre, mine)).toEqual([0, 0, 0])
  })
})

describe('v1.47.2 — la relecture de fin', () => {
  const s = snap({ lines: soir })
  it('une seule demande : la note et les objectifs, rangés avec la séance', async () => {
    save(log(5))
    queueEval(evalJob(s, 5, 'Libre', libre))
    const ask = vi.fn(async (_: Record<string, unknown>) => ({ ...marks, objectives: [{ n: 1, phrases: [1, 2, 5, 6] }] }))
    const m = await flushEvals(ask)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask.mock.calls[0][0]).toMatchObject({ judgeGoals: true, goals: libre })
    expect(m!.sessions[0]).toMatchObject({ goals: 1, gl: { ok: [1], n: [4, 0, 0] } })
  })
  it('conversation courte : les objectifs sont vérifiés, sans note', async () => {
    const court = snap({ lines: soir.slice(0, 2) })
    expect([isCounted(court), isJudged(court)]).toEqual([false, true])
    expect(isJudged(snap({ lines: talk(['me', 'je comprends pas']) }))).toBe(false)
    save(log(6))
    queueEval(evalJob(court, 6, 'Libre', libre))
    const m = await flushEvals(async () => ({ ...marks, objectives: [{ n: 1, phrases: [1, 2] }] }))
    expect(m!.sessions[0].ev).toBeUndefined()
    expect(m!.sessions[0].gl).toEqual({ ok: [], n: [2, 0, 0] })
  })
  it('ancien serveur ou note en attente d\'avant la mise à jour : la note arrive, les objectifs restent', async () => {
    save(log(7, { goals: 2 }))
    const { noted: _n, goals: _g, ...old } = evalJob(s, 7, 'Libre', libre)
    queueEval(old)
    const m = await flushEvals(async () => marks)
    expect(m!.sessions[0]).toMatchObject({ goals: 2, ev: { n: 13 } })
    expect(m!.sessions[0].gl).toBeUndefined()
  })
  it('jeu gagné repéré à la relecture : le trophée aussi', () => {
    expect(soraTrophies([log(1, { scene: 'jeux', gl: { ok: [2], n: [0, 1, 0] } })])).toEqual(['soGame'])
  })
  it('serveur : objectifs jugés seulement quand l\'app le demande', () => {
    expect(server).toContain('b.judgeGoals ? { ...EVAL_SCHEMA')
    expect(server).toContain("b.judgeGoals ? OBJECTIVES_RULE : ''")
  })
})
