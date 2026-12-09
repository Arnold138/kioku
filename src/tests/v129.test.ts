import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dayNumber, newCard } from '../lib/scheduler'
import { DEFAULT_SETTINGS, emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { baseItems } from '../lib/deck'
import { ALL, buildQueue, countDue, passes } from '../lib/queue'
import { estMins, lastMode } from '../components/ModeSheet'
import { APP_VERSION } from '../lib/store'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 7, 8)
const byId = new Map(baseItems.map((i) => [i.id, i]))
const kindOf = (k: string) => byId.get(k.slice(0, k.lastIndexOf(':')))?.kind
const keys = (q: ReturnType<typeof buildQueue>) => [...q.learning, ...q.review, ...q.fresh, ...q.freshProd, ...q.freshCloze, ...(q.freshForm ?? [])]

/** Un état avec quelques mots et quelques phrases à revoir aujourd'hui. */
function withDue(): AppState {
  const st: AppState = { ...emptyState(), settings: { ...DEFAULT_SETTINGS, newPerDay: 10 } }
  const today = dayNumber(NOW)
  const words = baseItems.filter((i) => i.kind === 'word').slice(0, 6)
  const sents = baseItems.filter((i) => i.kind === 'sentence' && i.deck === 'phrases').slice(0, 4)
  for (const it of [...words, ...sents]) {
    // carte en révision, due aujourd'hui (intervalle de 5 jours)
    st.cards[`${it.id}:r`] = { ...newCard(NOW - 20 * 86_400_000), s: 'review', i: 5, d: today, r: 4, t: NOW - 5 * 86_400_000 }
  }
  return st
}

let store: Record<string, string>
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } })
})

describe('v1.29 — séance normale : Tout / Mots / Phrases', () => {
  it('« Mots » : aucune phrase dans la séance', () => {
    const q = buildQueue(withDue(), baseItems, { ...ALL, kind: 'words' }, NOW)
    const k = keys(q)
    expect(k.length).toBeGreaterThan(0)
    expect(k.every((x) => kindOf(x) !== 'sentence')).toBe(true)
  })

  it('« Phrases » : seulement des phrases (à revoir + nouvelles du jour)', () => {
    const q = buildQueue(withDue(), baseItems, { ...ALL, kind: 'sentences' }, NOW)
    const k = keys(q)
    expect(q.review.length).toBe(4)
    expect(q.fresh.length).toBe(10) // les nouvelles du jour sont prises dans les phrases
    expect(k.every((x) => kindOf(x) === 'sentence')).toBe(true)
  })

  it('« Tout » ne change pas : mots et phrases mélangés, comme avant', () => {
    const st = withDue()
    const before = buildQueue(st, baseItems, ALL, NOW)
    const k = keys(before)
    expect(k.some((x) => kindOf(x) === 'sentence')).toBe(true)
    expect(k.some((x) => kindOf(x) === 'word')).toBe(true)
    expect(before.review.length).toBe(10)
  })

  it('après une séance « Phrases », les mots dus attendent toujours', () => {
    const st = withDue()
    const q = buildQueue(st, baseItems, { ...ALL, kind: 'sentences' }, NOW)
    // les phrases revues sont repoussées de quelques jours (comme après « Bien »)
    for (const k of q.review) st.cards[k] = { ...st.cards[k], i: 12, d: dayNumber(NOW) + 12, r: st.cards[k].r + 1, t: NOW }
    const left = buildQueue(st, baseItems, { ...ALL, kind: 'words' }, NOW + 60_000)
    expect(left.review.length).toBe(6)
    expect(countDue(st, baseItems, { ...ALL, kind: 'sentences' }, NOW + 60_000).review).toBe(0)
  })

  it('le filtre ne touche pas aux autres choix (deck, thème)', () => {
    const w = baseItems.find((i) => i.kind === 'word')!
    const s = baseItems.find((i) => i.kind === 'sentence')!
    expect(passes(w, { ...ALL, kind: 'words' })).toBe(true)
    expect(passes(s, { ...ALL, kind: 'words' })).toBe(false)
    expect(passes(s, { ...ALL, kind: 'sentences' })).toBe(true)
    expect(passes(w, { ...ALL, kind: 'sentences' })).toBe(false)
    expect(passes(w, ALL) && passes(s, ALL)).toBe(true)
  })

  it('temps estimé : ~25 s par carte, au moins 1 min', () => {
    expect(estMins(0)).toBe(1)
    expect(estMins(15)).toBe(6)
  })
})

describe('v1.29 — compatibilité', () => {
  it('sauvegarde inchangée : une ancienne sauvegarde se recharge et se fusionne pareil', () => {
    const st = withDue()
    const raw = JSON.parse(JSON.stringify(st))
    const back = sanitize(raw)
    expect(back.v).toBe(1)
    expect(Object.keys(back.cards).length).toBe(Object.keys(st.cards).length)
    const merged = mergeStates(back, st)
    expect(merged.cards).toEqual(back.cards)
  })

  it('le mode préféré (Normal / En boucle) est toujours retenu', () => {
    store['kioku:mode'] = 'loop'
    expect(lastMode()).toBe('loop')
  })

  it('version au moins 1.29', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(Number(APP_VERSION.split('.')[1])).toBeGreaterThanOrEqual(29)
    expect(dayNumber(NOW)).toBeGreaterThan(0)
  })
})
