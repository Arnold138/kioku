import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION, useStore } from '../lib/store'
import { baseItems, buildCatalog } from '../lib/deck'
import { dayKey, dayNumber, newCard, type CardState } from '../lib/scheduler'
import { emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { dayBilan, daySum, HORIZON, mergeTalks, speakForecast, usualMinutes, wordForecast } from '../lib/bilan'
import { digest, mineOf, saidWords } from '../lib/talks'
import { emptyMemory, type KaiwaMemory, type SessionLog } from '../lib/kaiwa/memory'
import { ALL } from '../lib/queue'
import { kwKey } from '../lib/recap'

const NOW = new Date(2026, 11, 25, 21, 0).getTime()
const T = dayNumber(NOW)
const H = 3_600_000
const D = 24 * H
const { byId } = buildCatalog({})
const wordsOf = (n: number) => baseItems.filter((i) => i.kind === 'word' && i.lvl !== 'Saison').slice(0, n)
const day = (p = {}) => ({ n: 10, nw: 0, np: 0, ok: 8, xp: 0, sec: 600, ...p })
const known = (t = NOW - 30 * D): CardState => ({ ...newCard(t), s: 'review', i: 30, d: T + 10, r: 5 })
const talk = (o: Partial<SessionLog> & { note?: number } = {}): SessionLog => {
  const { note, ...s } = o
  return { d: NOW, scene: 'libre', sec: 600, turns: 10, errors: 1, goals: 0, level: 2, mode: 'fluide', j: 'N5', ...(note === undefined ? {} : { ev: { j: 'N5', s: [3, 3, 3, 3, 3], n: note, good: 'g', work: `w${note}` } }), ...s }
}
const mem = (...sessions: SessionLog[]): KaiwaMemory => ({ ...emptyMemory(), sessions })
const jp = (ids: string[]) => ids.map((id) => byId.get(id)!.jp)

it('v1.52 — version et copie de sécurité', () => {
  expect(APP_VERSION).toBe(pkg.version)
  expect(storeSrc).toContain("'kioku:backup:avant-v1.52'")
  expect(storeSrc).toContain('safeGet(LS_BACKUP52) ?? safeGet(LS_BACKUP51)')
})

describe('v1.52 — les mots dits à Sora', () => {
  it('lit seulement ses phrases en japonais', () => {
    expect(mineOf('# titre\nS: お茶ですか？\nA: 今日 は 散歩 し まし た。\nA: Bonsoir.\n! faute')).toEqual(['今日は散歩しました。'])
  })
  it('reconnaît les formes conjuguées et les mots en katakana', () => {
    const w = jp(saidWords(['今日は魚を食べました。', 'カメラが高いです。'], baseItems))
    for (const x of ['今日', '魚', '食べる', 'カメラ', '高い']) expect(w).toContain(x)
  })
  it('ne compte pas un kanji pris dans un autre mot, ni un petit mot en kana douteux', () => {
    const w = jp(saidWords(['旅行が好きです。銀行です。'], baseItems))
    expect(w).toContain('旅行')
    expect(w).not.toContain('行く')
    expect(jp(saidWords(['そばにいます。'], baseItems))).not.toContain('そば')
  })
})

describe('v1.52 — les conversations sans doublon', () => {
  it('une séance présente dans la mémoire et dans les journaux compte une fois, avec ses mots', () => {
    const row = { id: 'a', started_at: new Date(NOW - 600_000).toISOString(), sec: 600, txt: 'A: 魚です。' }
    const old = { id: 'b', started_at: new Date(NOW - 200 * D).toISOString(), sec: 300, txt: 'A: 今日です。' }
    const t = mergeTalks(mem(talk({ note: 16 })), [digest(row, baseItems), digest(old, baseItems)])
    expect(t.map((x) => x.sec)).toEqual([300, 600])
    expect(jp(t[1].words)).toContain('魚')
    expect(t[1].ev?.n).toBe(16)
  })
})

describe('v1.52 — la journée', () => {
  const state: AppState = {
    ...emptyState(),
    daily: { [dayKey(T)]: { tel: day({ nw: 2, sec: 900 }), pc: day({ sec: 300 }) } },
    ach: { 'jt:base': 2925, [`jt:+${NOW - H}`]: 30, [`jt:+${NOW - 3 * D}`]: 60, 'b:n:w1': NOW - H, 'b:n:w2': NOW - 2 * D, 'b:k:w3': NOW },
    cards: { 'w4:r': { ...newCard(NOW), s: 'learning', r: 1 }, 'w5:r': { ...newCard(NOW), s: 'review', i: 3, r: 4 } },
  }
  const talks = mergeTalks(mem(talk({ note: 12, d: NOW - 5 * H }), talk({ note: 17 }), talk({ d: NOW - 2 * D })), [])
  it('additionne Sora, les cartes de tous les appareils et le temps ajouté', () => {
    expect(daySum(state, talks, T)).toMatchObject({ sora: 20, cards: 20, other: 30, total: 70 })
  })
  it('montre les cartes découvertes et retenues ce jour-là seulement', () => {
    const b = dayBilan(state, byId, talks, T)
    expect(b.words.map((i) => i.id).sort()).toEqual(['w1', 'w4'])
    expect(b.kept.map((i) => i.id)).toEqual(['w3'])
    expect(b).toMatchObject({ talks: 2, turns: 20, answers: 20, work: 'w17' })
    expect(b.best?.n).toBe(17)
  })
  it('après minuit, la soirée compte encore pour la veille (la journée change à 4 h)', () => {
    const late = mergeTalks(mem(talk({ d: new Date(2026, 11, 26, 1, 0).getTime() })), [])
    expect(daySum(emptyState(), late, T).sora).toBe(10)
  })
  it('la moyenne ignore les jours de repos', () => {
    const s: AppState = { ...emptyState(), daily: Object.fromEntries([1, 4, 9].map((i, k) => [dayKey(T - i), { a: day({ sec: [600, 1200, 1800][k] }) }])) }
    expect(usualMinutes(s, [], T)).toBe(20)
    expect(usualMinutes(emptyState(), [], T)).toBeNull()
  })
})

describe('v1.52 — les mots dans 3 mois', () => {
  const at = (ks: Record<number, number>, n = 700): AppState => ({
    ...emptyState(),
    cards: Object.fromEntries(wordsOf(n).map((w) => [`${w.id}:r`, known()])),
    ach: Object.fromEntries(Object.entries(ks).map(([back, v]) => [kwKey(T - Number(back)), v])),
  })
  it('prolonge le rythme mesuré, avec une fourchette', () => {
    const f = wordForecast(at({ 21: 670, 14: 680, 7: 690 }), 700, T)!
    expect(f.perWeek).toBeCloseTo(10)
    expect(f.at).toBe(Math.round(700 + (10 * HORIZON) / 7))
    expect(f.low).toBeLessThan(f.at)
    expect(f.high).toBeGreaterThan(f.at)
    expect(f.level.label).toBe('N5 solide')
  })
  it('des semaines irrégulières élargissent la fourchette', () => {
    const w = (f: ReturnType<typeof wordForecast>) => f!.high - f!.low
    expect(w(wordForecast(at({ 21: 670, 14: 672, 7: 698 }), 700, T))).toBeGreaterThan(w(wordForecast(at({ 21: 670, 14: 680, 7: 690 }), 700, T)))
  })
  it('un recul ne prédit jamais moins de mots qu’aujourd’hui', () => {
    const f = wordForecast(at({ 14: 720, 7: 710 }), 700, T)!
    expect(f.perWeek).toBe(0)
    expect(f.at).toBe(700)
  })
  it('pas assez de recul : pas de prévision inventée', () => {
    expect(wordForecast(at({ 3: 690 }), 700, T)).toBeNull()
    expect(wordForecast(emptyState(), 0, T)).toBeNull()
  })
  it('propose un palier de plus, à un rythme tenable, et compte les jours sans mot nouveau', () => {
    const s = at({ 21: 690, 14: 693, 7: 697 })
    s.daily = { [dayKey(T - 1)]: { a: day({ nw: 6, nx: 6 }) }, [dayKey(T - 4)]: { a: day({ nw: 5 }) } }
    const f = wordForecast(s, 700, T)!
    expect(f.lever!.perDay).toBeLessThanOrEqual(8)
    expect(f.lever!.at).toBeGreaterThan(f.at)
    expect(f.dry).toBe(3) // les 6 phrases d'hier ne sont pas des mots
  })
})

describe('v1.52 — parler dans 3 mois', () => {
  const run = (...s: SessionLog[]) => speakForecast(mem(...s), mergeTalks(mem(...s), []), T, 'N5')!
  it('dit ce qui manque : 5 bonnes notes mais 2 thèmes seulement', () => {
    const f = run(...[4, 3, 2, 1].map((i) => talk({ note: 16, d: NOW - i * H })), talk({ note: 16, scene: 'jeux' }))
    expect(f).toMatchObject({ missGood: 0, missScenes: 1, next: 'N4' })
    expect(f.day).toBeGreaterThan(T)
    expect(f.day).toBeLessThan(T + 7)
  })
  it('sans bonne note, aucune date', () => { expect(run(talk({ note: 9 })).day).toBeNull() })
  it('une première journée ne gonfle pas le rythme (7 jours au moins)', () => {
    expect(run(talk({ sec: 3600 })).hours).toBe(Math.round(HORIZON / 7))
  })
  it('jamais parlé à Sora : rien à dire', () => { expect(speakForecast(emptyMemory(), [], T)).toBeNull() })
})

describe('v1.52 — les dates gardées pendant une séance', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    useStore.setState({ state: emptyState(), ...buildCatalog({}), device: 'tel', session: null, ready: true })
  })
  const play = (r: 1 | 4) => {
    const st = useStore.getState()
    st.startSession({ ...ALL, scope: 'new', kind: 'words' }, 0)
    const key = useStore.getState().session!.current!
    useStore.getState().reveal()
    useStore.getState().rate(r)
    return key
  }
  const mine = () => Object.keys(useStore.getState().state.ach).filter((k) => k.startsWith('b:'))
  it('découverte et retenue ; « annuler » les retire', () => {
    const id = play(4).split(':')[0]
    expect(mine().sort()).toEqual([`b:k:${id}`, `b:n:${id}`])
    useStore.getState().undo()
    expect(mine()).toEqual([])
  })
  it('ratée : découverte, pas retenue', () => {
    const id = play(1).split(':')[0]
    expect(mine()).toEqual([`b:n:${id}`])
  })
  it('synchro et ancienne sauvegarde : la date la plus ancienne gagne, rien ne se perd', () => {
    const a: AppState = { ...emptyState(), cards: { 'w1:r': known() }, ach: { 'b:n:w1': 200, first: 5 } }
    const b: AppState = { ...emptyState(), ach: { 'b:n:w1': 100, 'b:k:w1': 300 } }
    const m = mergeStates(a, sanitize(JSON.parse(JSON.stringify(b))))
    expect(m.ach).toEqual({ 'b:n:w1': 100, 'b:k:w1': 300, first: 5 })
    expect(m.cards['w1:r']).toEqual(a.cards['w1:r'])
    expect(sanitize(a).ach).toEqual(a.ach)
  })
})
