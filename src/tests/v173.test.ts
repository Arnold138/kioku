import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import appSrc from '../App.tsx?raw'
import uiSrc from '../components/Profil.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import tips from '../data/conseils.json'
import { APP_VERSION } from '../lib/store'
import { baseItems } from '../lib/deck'
import { dayKey, dayNumber, newCard, type CardState } from '../lib/scheduler'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { mergeTalks, type Talk } from '../lib/bilan'
import { detail, digest, errorOf, usesOf, type TalkDetail, type TalkError } from '../lib/talks'
import { emptyMemory } from '../lib/kaiwa/memory'
import * as P from '../lib/profile'

const NOW = new Date(2026, 11, 30, 21, 0).getTime()
const T = dayNumber(NOW)
const D = 86_400_000
const day = (n: number, ok: number, p = {}) => ({ n, nw: 0, np: 0, ok, xp: 0, sec: 600, ...p })
const card = (i: number, ago: number): CardState => ({ ...newCard(NOW), s: 'review', i, d: T - ago + i, r: 5, fs: i, fd: 5, fr: 5, t: NOW - ago * D })
const err = (o: Partial<TalkError> = {}): TalkError => ({ t: 'particule', p: 'を', said: 'パンに食べます', ok: 'パンを食べます。', why: '', ...o })
const talk = (at: number, x: Partial<TalkDetail> = {}, o: Partial<Talk> = {}): Talk => ({ at, sec: 600, turns: 20, words: [], ev: null, scene: 'libre', g: { id: String(at), at, sec: 600, turns: 20, words: [], f: [], own: [], x: { scene: 'libre', jp: 20, fr: 2, len: 9, max: 15, errs: [], use: {}, ...x } }, ...o })
const many = (n: number, f: (i: number) => Partial<TalkDetail>) => Array.from({ length: n }, (_, i) => talk(NOW - (n - i) * 3_600_000, f(i)))

describe('v1.73 — version, barre du bas et sauvegarde', () => {
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.73'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP73) ?? safeGet(LS_BACKUP72)')
  })
  it('Progrès vient avant Cartes', () => {
    const at = (id: string) => appSrc.indexOf(`{ id: '${id}', label`)
    expect(at('home')).toBeLessThan(at('progress'))
    expect(at('progress')).toBeLessThan(at('library'))
    expect(at('library')).toBeLessThan(at('settings'))
  })
  it('une largeur de barre n’utilise jamais « 79 % » avec un espace (barre toujours pleine)', () => {
    expect(uiSrc).not.toMatch(/width: pct\(/)
  })
  it('ancienne sauvegarde et fusion : le profil se calcule et n’y ajoute rien', () => {
    const old = sanitize({ v: 1, cards: { 'w1:r': { s: 'review', st: 0, e: 2.5, i: 10, d: T + 5, r: 3, l: 0, li: 1, t: NOW } }, custom: {}, daily: { [dayKey(T)]: { a: day(20, 15) } }, ach: {}, settings: {} })!
    const other = { ...emptyState(), cards: { 'w2:r': card(10, 1) }, daily: { [dayKey(T)]: { b: day(30, 30) } } }
    const m = mergeStates(old, other)
    const before = JSON.stringify(m)
    expect(P.accuracy(m, T, T).n).toBe(50)
    P.wordSteps(m, baseItems, [], T); P.memoryPart(m, T); P.drive(m, [], T); P.dayDetail(m, [], T); P.moves(m, [], P.memoryPart(m, T), P.drive(m, [], T), T)
    expect(JSON.stringify(m)).toBe(before)
  })
})

describe('v1.73 — lire une conversation', () => {
  it('range une correction, écarte les abîmées et les phrases seulement « naturelles »', () => {
    expect(errorOf('! particule に : 海が行きました → 海に行きました。 (Avec aller (行く), に.)')).toEqual({ t: 'particule', p: 'に', said: '海が行きました', ok: '海に行きました。', why: 'Avec aller (行く), に.' })
    expect(errorOf('! naturel : 遠く → 遠くへ行きたいです。 (ok)')).toBeNull()
    expect(errorOf('! conjugaison からです : から → 元気asuperior_error_correction_skip (x)')).toBeNull()
    expect(errorOf('! particule を : a → 是怎么ですか？ (x)')).toBeNull()
  })
  it('compte japonais, français, longueurs, et une même phrase corrigée deux fois une seule fois', () => {
    const x = detail('A: 今日は散歩しました。\nA: Comment on dit ?\nS: はい\n! particule で : は → 山で仕事をしました。 (a)\n! particule で : 山は → 山で仕事をしました。 (b)', 'libre', ['今日は散歩しました', 'あ'.repeat(60)])
    expect([x.jp, x.fr, x.errs.length, x.len, x.max]).toEqual([1, 1, 1, 9, 9])
  })
  it('ne prend pas です ni un verbe pour une particule', () => {
    const u = usesOf(['公園で散歩が好きです', '大変です', '電車でした', '階段を上がる'])
    expect(u).toEqual({ で: 1, が: 1, を: 1 })
  })
  it('un journal donne le détail, et la fusion le garde avec la note', () => {
    const g = digest({ id: 'a', started_at: new Date(NOW - 600_000).toISOString(), sec: 600, txt: 'A: 今日は散歩しました。', scene: 'cafe' }, baseItems)
    const t = mergeTalks({ ...emptyMemory(), sessions: [{ d: NOW, scene: 'cafe', sec: 600, turns: 1, errors: 0, goals: 0, level: 2, mode: 'fluide' }] }, [g])
    expect(t).toHaveLength(1)
    expect(t[0].g?.x?.jp).toBe(1)
    expect(t[0].scene).toBe('cafe')
  })
})

describe('v1.73 — les mots', () => {
  const w = baseItems.filter((i) => i.kind === 'word' && i.lvl === 'N5').slice(0, 100)
  const st = (ok: number) => ({ ...emptyState(), cards: Object.fromEntries(w.map((i) => [`${i.id}:r`, card(30, 0)])), daily: { [dayKey(T)]: { a: day(200, ok) } } })
  it('compte strict : la prévision est ramenée à ses vraies réponses, jamais augmentée', () => {
    expect(P.wordSteps(st(200), baseItems, [], T)[0].see).toBe(100)
    expect(P.wordSteps(st(144), baseItems, [], T)[0].see).toBe(80)
  })
  it('les mots à sortir sont sus et jamais dits', () => {
    const s = { ...emptyState(), cards: Object.fromEntries(w.map((i) => [`${i.id}:p`, card(30, 0)])) }
    const t = talk(NOW); t.g!.own = w.slice(0, 50).map((i) => i.id)
    const out = P.unsaidWords(s, baseItems, [t], T)
    expect(out).toHaveLength(6)
    expect(out.some((i) => t.g!.own!.includes(i.id))).toBe(false)
  })
})

describe('v1.73 — les fautes', () => {
  it('reconnaît les habitudes', () => {
    expect(P.habitOf(err({ p: 'の', said: '小さいの山', ok: '小さい山です。', why: 'Il ne faut pas utiliser la particule の entre un adjectif en い et un nom.' }))).toBe('の+')
    expect(P.habitOf(err({ said: '運動するを', ok: '運動しました。' }))).toBe('する')
    expect(P.habitOf(err({ t: 'conjugaison', p: '', said: '暑いでした', ok: '暑かったです。', why: "Le passé d'un adjectif en い." }))).toBe('い')
    expect(P.habitOf(err({ t: 'conjugaison', p: '', said: '食べます', ok: '食べました。', why: 'Tu parles du passé.' }))).toBe('temps')
    expect(P.habitOf(err({ p: 'について' }))).toBe('type:particule')
    expect(P.habitOf(err({ t: 'inconnu' }))).toBe('type:vocabulaire')
  })
  it('dit si une faute a disparu ou revient, seulement avec assez d’exemples', () => {
    const gone = P.habits(many(20, (i) => ({ errs: i < 5 ? [err()] : [] })))[0]
    expect([gone.n, gone.trend]).toEqual([5, 'gone'])
    expect(P.habits(many(20, (i) => ({ errs: i >= 15 ? [err()] : [] })))[0].trend).toBe('new')
    expect(P.habits(many(20, (i) => ({ errs: i > 17 ? [err()] : [] })))[0].trend).toBe('same')
  })
  it('juge une particule après 10 emplois', () => {
    expect(P.particles(many(3, () => ({ use: { を: 5, へ: 1 }, errs: [err()] })))).toEqual([{ p: 'を', uses: 15, errs: 3, pct: 15 / 18 }])
  })
  it('chaque règle a un titre, une règle et deux exemples', () => {
    for (const t of Object.values(tips)) { expect(t).toHaveLength(4); expect(t[2]).not.toBe(t[3]) }
  })
})

describe('v1.73 — le verdict', () => {
  const r = (a: [number, number], b: [number, number] = [0, 0]): P.Rung[] => [['N5', a], ['N4', b], ['N3', [0, 0]]].map(([j, x]) => ({ j, see: (x as number[])[0], find: 0, talk: (x as number[])[1], low: Math.min(...(x as number[])) })) as P.Rung[]
  it('suit le point le plus faible', () => {
    expect(P.verdict(r([0.95, 0.3])).title).toBe('Tu débutes le N5')
    expect(P.verdict(r([0.79, 0.71], [0.1, 0.12])).title).toBe('Un bon N5, pas encore complet. Le N4 ne fait que commencer')
    expect(P.verdict(r([0.95, 0.85], [0.5, 0.4]))).toMatchObject({ j: 'N4', next: 'N3', title: 'N4 en cours' })
  })
  it('progrès : un petit écart ne bouge pas, une baisse est dite', () => {
    const t = many(20, (i) => ({ len: i < 10 ? 10 : 7, errs: [], jp: 20 }))
    const s = emptyState()
    const m = P.moves(s, t, P.memoryPart(s, T), P.drive(s, t, T), T)
    expect(m.find((x) => x.k === 'len')?.way).toBe('down')
    expect(m.find((x) => x.k === 'right')?.way).toBe('same')
  })
  it('sans aucune donnée, rien ne casse', () => {
    const s = emptyState()
    expect(P.talkStats([])).toBeNull()
    expect(P.drive(s, [], T).word).toBe('Fragile en ce moment')
    expect(P.memoryPart(s, T).now).toBeNull()
  })
  it('motivation : les jours et la plus longue pause, sans compter aujourd’hui', () => {
    const s = { ...emptyState(), daily: Object.fromEntries([1, 2, 3, 7, 8].map((n) => [dayKey(T - n), { a: day(10, 9) }])) }
    const d = P.drive(s, [], T)
    expect([d.days, d.run]).toEqual([5, 3])
    expect(d.gap).toBeGreaterThanOrEqual(3)
  })
  it('la journée : fautes, première fois, et pas de compliment sur une phrase corrigée', () => {
    const a = talk(NOW - 2 * D), b = talk(NOW, { errs: [err({ said: '東京までに行きたい' })] })
    a.g!.f = ['N5:tai']; b.g!.f = ['N5:tai', 'N5:mashita']
    b.ev = { j: 'N5', s: [3, 3, 3, 3, 3], n: 15, good: 'Bien : 「東京 までに 行き たい です」.', work: '' }
    const d = P.dayDetail(emptyState(), [a, b], T)
    expect(d.errs).toHaveLength(1)
    expect(d.firstForms.map((f) => f.id)).toEqual(['N5:mashita'])
    expect(d.good).toEqual([])
  })
})
