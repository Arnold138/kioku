import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, dayTotal, emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { baseItems } from '../lib/deck'
import { ALL, buildQueue, exerciseRound, EXO_NEW, EXO_ROUND } from '../lib/queue'
import { exoRank } from '../lib/exercise'
import { setBlocksData } from '../lib/blocks'
import { dayKey, dayNumber, newCard, type CardState } from '../lib/scheduler'
import { useStore } from '../lib/store'
import sentences from '../data/sentences.json'
import blocks from '../data/blocks.json'
import gloss from '../data/gloss.json'

const NOW = Date.now()
const TODAY = dayNumber(NOW)
const DAY = 86_400_000
const byId = new Map(baseItems.map((i) => [i.id, i]))
const itemOf = (k: string) => byId.get(k.slice(0, k.lastIndexOf(':')))!
const S = baseItems.filter((i) => i.deck === 'phrases')
const st = (): AppState => ({ ...emptyState(), settings: { ...DEFAULT_SETTINGS } })
const card = (over: Partial<CardState>): CardState => ({ ...newCard(NOW - 5 * DAY), s: 'review', i: 10, d: TODAY + 5, r: 4, t: NOW - 5 * DAY, ...over })

beforeAll(() => setBlocksData(blocks as never))
afterAll(() => setBlocksData(null))

describe('v1.43 — phrases de voyage', () => {
  const added = (sentences as Array<{ id: number; jp: string; kana: string; fr: string; theme: string; g?: string }>).filter((s) => s.id >= 709)
  it('au moins 500, avec traduction, point clé, blocs et mots expliqués, lus comme la phrase', () => {
    expect(added.length).toBeGreaterThanOrEqual(500)
    const B = blocks as Record<string, { b: string[][] }>
    const G = gloss as Record<string, string[][]>
    for (const s of added) {
      const kana = s.kana.replace(/ /g, '')
      expect(s.fr && s.g).toBeTruthy()
      expect(B[`s${s.id}`].b.map((b) => b[0]).join('')).toBe(s.jp)
      expect(B[`s${s.id}`].b.map((b) => b[1]).join('')).toBe(kana)
      expect(G[`s${s.id}`].map((w) => w[1]).join('')).toBe(kana)
      expect(G[`s${s.id}`].every((w) => w[4])).toBe(true)
    }
    expect(added.filter((s) => exoRank({ note: s.theme }) === 0).length).toBeGreaterThanOrEqual(450)
  })
})

describe('v1.43 — un tour du mode Exercice', () => {
  it('jamais vide : rien de vu, ou tout déjà vu et rien à réviser', () => {
    expect(exerciseRound(st(), baseItems, NOW)).toHaveLength(EXO_ROUND)
    const all = st()
    for (const it of S) all.cards[`${it.id}:r`] = card({})
    expect(exerciseRound(all, baseItems, NOW)).toHaveLength(EXO_ROUND)
  })
  it('les nouvelles : le voyage d’abord, plusieurs situations', () => {
    const its = exerciseRound(st(), baseItems, NOW).map(itemOf)
    expect(its.every((i) => exoRank(i) === 0)).toBe(true)
    expect(new Set(its.map((i) => i.note)).size).toBeGreaterThan(4)
  })
  it('3 nouvelles, les phrases dues, celles d’hier, puis les plus anciennement vues', () => {
    const s = st()
    S.slice(0, 100).forEach((it, n) => { s.cards[`${it.id}:r`] = card({ t: NOW - (n + 10) * DAY }) })
    const due = `${S[0].id}:r`
    const young = `${S[1].id}:r`
    s.cards[due] = card({ d: TODAY - 1 })
    s.cards[young] = card({ i: 1, d: TODAY + 1, t: NOW - 3_600_000 })
    const q = exerciseRound(s, baseItems, NOW)
    expect(q.filter((k) => !s.cards[k])).toHaveLength(EXO_NEW)
    expect(q).toContain(due)
    expect(q).toContain(young)
    expect(q).toContain(`${S[99].id}:r`)
    expect(new Set(q).size).toBe(q.length)
    expect(exerciseRound(s, baseItems, NOW, 'gap', q).some((k) => q.includes(k))).toBe(false)
  })
  it('Blocs : pas de phrase d’un seul bloc', () => {
    const one = S.filter((i) => (blocks as Record<string, { b: unknown[] }>)[i.id]?.b.length === 1)
    const s = st()
    for (const it of one) s.cards[`${it.id}:r`] = card({ d: TODAY - 1 })
    const has = (e: 'gap' | 'order') => exerciseRound(s, baseItems, NOW, e).some((k) => one.includes(itemOf(k)))
    expect(has('gap')).toBe(true)
    expect(has('order')).toBe(false)
  })
})

describe('v1.43 — la séance tourne en boucle', () => {
  beforeEach(() => useStore.setState({ state: st(), session: null }))
  const round = () => {
    const seen: string[] = []
    for (let n = 0; n < 60 && useStore.getState().session?.current; n++) {
      seen.push(useStore.getState().session!.current!)
      useStore.getState().reveal()
      useStore.getState().rate(4)
    }
    return seen
  }
  it('après un tour : pause, puis un autre ; une phrase apprise revient ; « Arrêter » termine', () => {
    const g = useStore.getState()
    g.startSession({ ...ALL, kind: 'sentences', exo: 'order' }, 0)
    const seen = [round()]
    for (let i = 0; i < 3; i++) {
      expect(useStore.getState().session!.pause).toBe(true)
      g.continueRound()
      expect(useStore.getState().session!.done).toBe(0)
      seen.push(round())
    }
    expect(seen[2].some((k) => seen[0].includes(k))).toBe(true)
    expect(seen[1].some((k) => seen[0].includes(k))).toBe(false)
    g.stopRounds()
    expect(useStore.getState().session!.finished).toBe(true)
  })
  it('revoir une phrase avant sa date ne bouge pas ses révisions, un raté oui', () => {
    const key = `${S[0].id}:r`
    const play = (r: 1 | 4) => {
      const s = st()
      s.cards[key] = card({})
      useStore.setState({ state: s, session: null })
      useStore.getState().startSession({ ...ALL, kind: 'sentences', exo: 'gap' }, 0)
      useStore.setState((x) => ({ session: { ...x.session!, current: key } }))
      useStore.getState().rate(r)
      return useStore.getState().state.cards[key]
    }
    expect(play(4)).toMatchObject({ s: 'review', i: 10, d: TODAY + 5 })
    expect(play(1).s).not.toBe('review')
  })
  it('les phrases découvertes en Exercice ne prennent pas la place des nouveaux mots', () => {
    const left = () => buildQueue(useStore.getState().state, baseItems, { ...ALL, scope: 'new' }, NOW).newLeft
    useStore.setState((x) => ({ state: { ...x.state, settings: { ...x.state.settings, newAuto: false } } }))
    const before = left()
    useStore.getState().startSession({ ...ALL, kind: 'sentences', exo: 'gap' }, 0)
    round()
    const t = dayTotal(useStore.getState().state, dayKey(TODAY))
    expect(t.nx).toBe(EXO_ROUND)
    expect(t.nw).toBe(EXO_ROUND)
    expect(left()).toBe(before)
  })
})

describe('v1.43 — compatibilité', () => {
  it('ancienne sauvegarde sans `nx`, et fusion avec un appareil resté sur l’ancienne version', () => {
    const base = { n: 5, nw: 2, np: 0, ok: 5, xp: 50, sec: 60 }
    const day = dayKey(TODAY)
    const old = sanitize({ ...st(), daily: { [day]: { pc: base } } })
    expect(dayTotal(old, day).nx).toBe(0)
    const cur = { ...st(), daily: { [day]: { pc: { ...base, nx: 2 } } }, cards: { 's159:r': card({}) } }
    for (const m of [mergeStates(old, cur), mergeStates(cur, old)]) {
      expect(m.daily[day].pc.nx).toBe(2)
      expect(m.cards['s159:r']).toEqual(cur.cards['s159:r'])
    }
  })
})
