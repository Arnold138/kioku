import { describe, expect, it } from 'vitest'
import { dayKey, dayNumber, newCard } from '../lib/scheduler'
import { DEFAULT_SETTINGS, emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { baseItems } from '../lib/deck'
import { ALL, buildQueue, countDue, newLimit, spreadOrdered, BIG_BACKLOG, NEW_ROUND } from '../lib/queue'
import { APP_VERSION } from '../lib/store'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 18, 8)
const TODAY = dayNumber(NOW)
const REVIEW = { ...ALL, scope: 'review' as const }
const NEW = { ...ALL, scope: 'new' as const }

/** n mots en révision, en retard de `late` jours (intervalle 4 j). */
function withReviews(n: number, late = 2, s: AppState = { ...emptyState(), settings: { ...DEFAULT_SETTINGS, reviewsPerDay: 0 } }): AppState {
  const t = NOW - 10 * 86_400_000
  const words = baseItems.filter((i) => i.kind === 'word').slice(0, n)
  for (const it of words) s.cards[`${it.id}:r`] = { ...newCard(t), s: 'review', i: 4, d: TODAY - late, r: 2, t }
  return s
}

/** Ajoute des réponses sur les 7 derniers jours (n réponses, ok réussies par jour). */
function withHistory(s: AppState, n: number, ok: number): AppState {
  for (let d = TODAY - 6; d <= TODAY; d++) s.daily[dayKey(d)] = { dev: { n, nw: 0, np: 0, ok, xp: 0, sec: 0 } }
  return s
}

describe('v1.35 — Révisions du jour et Nouveaux mots séparés', () => {
  it('Révisions du jour : seulement des cartes déjà apprises', () => {
    const q = buildQueue(withReviews(40), baseItems, REVIEW, NOW)
    expect(q.review.length).toBe(40)
    expect(q.fresh.length).toBe(0)
    expect(q.freshProd.length).toBe(0)
  })

  it('Nouveaux mots : seulement des cartes jamais vues', () => {
    const q = buildQueue(withReviews(40), baseItems, NEW, NOW)
    expect(q.review.length).toBe(0)
    expect(q.learning.length).toBe(0)
    expect(q.fresh.length).toBeGreaterThan(0)
    expect(countDue(withReviews(40), baseItems, NEW, NOW).fresh).toBe(q.fresh.length)
  })

  it('les mots pas vus depuis le plus longtemps passent en premier', () => {
    const s = withReviews(20, 1)
    const words = baseItems.filter((i) => i.kind === 'word')
    s.cards[`${words[15].id}:r`] = { ...s.cards[`${words[15].id}:r`], d: TODAY - 60 }
    const q = buildQueue(s, baseItems, REVIEW, NOW)
    expect(q.review[0]).toBe(`${words[15].id}:r`)
  })

  it(`un gros retard est étalé : ${BIG_BACKLOG} révisions par jour au plus, sauf « +10 »`, () => {
    const s = withReviews(300)
    const q = buildQueue(s, baseItems, REVIEW, NOW)
    expect(q.review.length).toBe(BIG_BACKLOG)
    expect(q.deferred).toBe(300 - BIG_BACKLOG)
    expect(buildQueue(s, baseItems, { ...REVIEW, moreReviews: 10 }, NOW).review.length).toBe(BIG_BACKLOG + 10)
  })

  it('l’ordre garde les urgences devant tout en évitant deux fois le même groupe', () => {
    expect(spreadOrdered(['a1', 'a2', 'b1', 'a3'], (x) => x[0])).toEqual(['a1', 'b1', 'a2', 'a3'])
  })

  it(`les nouveaux mots arrivent par lots de ${NEW_ROUND}`, () => {
    expect(NEW_ROUND).toBe(5)
  })
})

describe('v1.35 — nombre de nouveaux mots adapté (Auto)', () => {
  const base = () => ({ ...emptyState(), settings: { ...DEFAULT_SETTINGS } })
  it('10 par jour au départ', () => {
    expect(newLimit(base(), 0, NOW)).toBe(10)
  })
  it('divisé par 2 si plus de 120 révisions attendent', () => {
    expect(newLimit(base(), 121, NOW)).toBe(5)
  })
  it('divisé par 2 si moins de 80 % de réussite sur 7 jours', () => {
    expect(newLimit(withHistory(base(), 20, 14), 10, NOW)).toBe(5)
  })
  it('+5 quand tout va bien (plus de 90 % et moins de 60 révisions)', () => {
    expect(newLimit(withHistory(base(), 20, 19), 10, NOW)).toBe(15)
  })
  it('Fixe : le réglage choisi', () => {
    expect(newLimit({ ...base(), settings: { ...DEFAULT_SETTINGS, newAuto: false, newPerDay: 30 } }, 500, NOW)).toBe(30)
  })
  it('la file du jour suit la limite Auto', () => {
    expect(buildQueue(base(), baseItems, NEW, NOW).fresh.length).toBe(10)
  })
})

describe('v1.35 — sécurité', () => {
  it('même version partout', () => {
    expect(pkg.version).toBe(APP_VERSION)
    expect(APP_VERSION).toBe(pkg.version) // v1.36 : la version a avancé, on vérifie seulement qu'elle est identique partout
  })
  it('une ancienne sauvegarde (sans newAuto) passe en Auto sans rien perdre', () => {
    const old = withReviews(30)
    const raw = JSON.parse(JSON.stringify(old))
    delete raw.settings.newAuto
    const loaded = sanitize(raw)
    expect(Object.keys(loaded.cards).length).toBe(30)
    expect(loaded.settings.newAuto).not.toBe(false)
    expect(loaded.settings.newPerDay).toBe(old.settings.newPerDay)
  })
  it('un ancien appareil qui modifie une carte : la fusion garde la plus récente', () => {
    const a = withReviews(5)
    const b = JSON.parse(JSON.stringify(a)) as AppState
    const k = Object.keys(b.cards)[0]
    b.cards[k] = { ...b.cards[k], i: 9, t: NOW }
    const m = mergeStates(a, b)
    expect(m.cards[k].i).toBe(9)
    expect(Object.keys(m.cards).length).toBe(5)
  })
})
