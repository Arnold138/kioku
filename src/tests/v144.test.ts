import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { baseItems } from '../lib/deck'
import { ALL, exerciseRound, EXO_ROUND, situationCounts } from '../lib/queue'
import { inSituation, SITUATIONS } from '../lib/exercise'
import { setBlocksData } from '../lib/blocks'
import { dayNumber, newCard, type CardState } from '../lib/scheduler'
import { APP_VERSION, useStore } from '../lib/store'
import { lastExo, lastSituation } from '../components/ModeSheet'
import blocks from '../data/blocks.json'
import pkg from '../../package.json'

const NOW = Date.now()
const TODAY = dayNumber(NOW)
const byId = new Map(baseItems.map((i) => [i.id, i]))
const itemOf = (k: string) => byId.get(k.slice(0, k.lastIndexOf(':')))!
const S = baseItems.filter((i) => i.deck === 'phrases')
const st = (): AppState => ({ ...emptyState(), settings: { ...DEFAULT_SETTINGS } })
const known = (): CardState => ({ ...newCard(NOW), s: 'review', i: 10, d: TODAY + 5, r: 4, t: NOW })

beforeAll(() => setBlocksData(blocks as never))
afterAll(() => setBlocksData(null))

describe('v1.44 — situations', () => {
  it('chaque phrase est dans le voyage ou dans la vie de tous les jours, jamais les deux', () => {
    for (const it of S) expect([inSituation(it, 'all'), inSituation(it, 'reste')].filter(Boolean)).toHaveLength(1)
  })
  it('chaque situation donne toujours des tours complets de ses phrases, sans répéter le tour d’avant', () => {
    for (const { id } of SITUATIONS) {
      let prev: string[] = []
      for (let n = 0; n < 4; n++) {
        const q = exerciseRound(st(), baseItems, NOW, 'order', prev, id)
        expect(q).toHaveLength(EXO_ROUND)
        expect(q.every((k) => inSituation(itemOf(k), id))).toBe(true)
        expect(q.some((k) => prev.includes(k))).toBe(false)
        prev = q
      }
    }
  })
  it('compte les phrases retenues', () => {
    const s = st()
    const hotel = S.filter((i) => i.note === 'Hôtel')
    hotel.slice(0, 3).forEach((i) => { s.cards[`${i.id}:r`] = known() })
    const c = situationCounts(s, baseItems)
    expect(c.hotel).toEqual({ known: 3, total: hotel.length })
    expect(c.gare.known).toBe(0)
    expect(c.all.total + c.reste.total).toBe(baseItems.filter((i) => i.kind === 'sentence' && (inSituation(i, 'all') || inSituation(i, 'reste')) && c && !i.deck.startsWith('vid')).length)
  })
  it('la séance reste dans la situation choisie, tour après tour', () => {
    useStore.setState({ state: st(), session: null })
    const g = useStore.getState()
    g.startSession({ ...ALL, kind: 'sentences', exo: 'order', sit: 'visites' }, 0)
    for (let r = 0; r < 3; r++) {
      for (let n = 0; n < 60 && useStore.getState().session!.current; n++) {
        expect(inSituation(itemOf(useStore.getState().session!.current!), 'visites')).toBe(true)
        useStore.getState().reveal()
        useStore.getState().rate(4)
      }
      expect(useStore.getState().session!.pause).toBe(true)
      g.continueRound()
    }
  })
})

describe('v1.44 — derniers choix', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
  })
  afterAll(() => vi.unstubAllGlobals())
  it('Blocs et tout le voyage par défaut, puis le dernier choix ; une valeur inconnue est ignorée', () => {
    expect([lastExo(), lastSituation()]).toEqual(['order', 'all'])
    store = { 'kioku:exo': 'write', 'kioku:situation': 'hotel' }
    expect([lastExo(), lastSituation()]).toEqual(['write', 'hotel'])
    store = { 'kioku:exo': 'x', 'kioku:situation': 'x' }
    expect([lastExo(), lastSituation()]).toEqual(['order', 'all'])
  })
})

describe('v1.44 — compatibilité', () => {
  it('une ancienne sauvegarde se recharge et se fusionne sans rien perdre', () => {
    const old = { ...st(), cards: { [`${S[0].id}:r`]: known() } }
    const back = sanitize(JSON.parse(JSON.stringify(old)))
    expect(back.cards).toEqual(old.cards)
    expect(mergeStates(back, st()).cards).toEqual(old.cards)
  })
  it('version identique partout', () => expect(APP_VERSION).toBe(pkg.version))
})
