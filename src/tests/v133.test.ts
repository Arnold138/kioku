import { describe, expect, it } from 'vitest'
import { dayNumber, newCard } from '../lib/scheduler'
import { DEFAULT_SETTINGS, emptyState, type AppState } from '../lib/state'
import { baseItems } from '../lib/deck'
import { ALL, buildQueue, interleave, withMoreNew, MORE_NEW_KEY, withPriority, type QueueBuild } from '../lib/queue'
import { APP_VERSION } from '../lib/store'
import words from '../data/words.json'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 16, 8)
const byId = new Map(baseItems.map((i) => [i.id, i]))
const itemOf = (k: string) => byId.get(k.slice(0, k.lastIndexOf(':')))!

/** Une sauvegarde avec beaucoup de cartes en retard, comme celle d'Arnold (318 à revoir). */
function heavy(): AppState {
  const s: AppState = { ...emptyState(), settings: { ...DEFAULT_SETTINGS, reviewsPerDay: 0, newAuto: false } }
  const t = NOW - 10 * 86_400_000
  const old = baseItems.filter((i) => i.kind === 'word').slice(0, 300)
  for (const it of old) s.cards[`${it.id}:r`] = { ...newCard(t), s: 'review', i: 4, d: dayNumber(NOW) - 2, r: 2, t }
  return s
}

describe('v1.33 — une nouvelle carte sur 3, dès le début de la séance', () => {
  it('2 révisions, 1 nouvelle, 2 révisions, 1 nouvelle…', () => {
    const q: QueueBuild = { learning: [], review: ['a', 'b', 'c', 'd', 'e', 'f'], fresh: ['N1', 'N2', 'N3'], freshProd: [], freshNat: [], freshCloze: [], newLeft: 0, prodLeft: 0, deferred: 0 }
    expect(interleave(q, 3)).toEqual(['a', 'b', 'N1', 'c', 'd', 'N2', 'e', 'f', 'N3'])
    expect(interleave(q, 2)).toEqual(['a', 'N1', 'b', 'N2', 'c', 'N3', 'd', 'e', 'f'])
  })
  it('avec 300 révisions en retard, la première manche contient déjà des nouvelles cartes', () => {
    const s = heavy()
    const q = buildQueue(s, baseItems, ALL, NOW)
    expect(q.review.length).toBe(150) // v1.35 : un gros retard est étalé (150 par jour)
    expect(q.fresh.length).toBe(30)
    const seq = interleave(q, s.settings.newEvery)
    const first10 = seq.slice(0, 10)
    expect(first10.filter((k) => q.fresh.includes(k)).length).toBe(3)
  })
})

describe('v1.33 — phrases et mots nouveaux par manche', () => {
  const W = baseItems.filter((i) => i.kind === 'word' && i.order >= 1).slice(0, 20)
  const S = baseItems.filter((i) => i.kind === 'sentence' && i.prio).slice(0, 20)
  it('2 phrases par manche (réglage par défaut) : 1 mot, 2 phrases, 1 mot, 2 phrases…', () => {
    const r = withPriority(W, S, 9, 2, 3).map((i) => i.kind)
    expect(r).toEqual(['word', 'sentence', 'sentence', 'word', 'sentence', 'sentence', 'word', 'sentence', 'sentence'])
  })
  it('1 phrase par manche : 2 mots, 1 phrase…', () => {
    const r = withPriority(W, S, 6, 1, 3).map((i) => i.kind)
    expect(r).toEqual(['word', 'word', 'sentence', 'word', 'word', 'sentence'])
  })
  it('plus de phrases : que des mots (et inversement)', () => {
    expect(withPriority(W, [], 5, 2, 3).every((i) => i.kind === 'word')).toBe(true)
    expect(withPriority([], S, 5, 2, 3).every((i) => i.kind === 'sentence')).toBe(true)
  })
  it('dans une vraie file : les nouvelles phrases sont les prioritaires (N5 d’abord)', () => {
    const q = buildQueue(heavy(), baseItems, ALL, NOW)
    const sent = q.fresh.map(itemOf).filter((i) => i.kind === 'sentence')
    expect(sent.length).toBeGreaterThanOrEqual(19)
    expect(sent.every((i) => i.prio === 1)).toBe(true)
  })
})

describe('v1.33 — 30 nouvelles cartes par jour', () => {
  it('une ancienne sauvegarde à 15 passe à 30, une seule fois', () => {
    const s = { ...emptyState(), settings: { ...DEFAULT_SETTINGS, newPerDay: 15, _t: 5 } }
    const a = withMoreNew(s, NOW)
    expect(a.settings.newPerDay).toBe(30)
    expect(a.settings._t).toBeGreaterThan(5)
    expect(a.ach[MORE_NEW_KEY]).toBe(1)
    // s'il remet 15 ensuite, on ne touche plus à rien
    const b = withMoreNew({ ...a, settings: { ...a.settings, newPerDay: 15 } }, NOW)
    expect(b.settings.newPerDay).toBe(15)
  })
  it('un réglage déjà plus haut ne baisse pas', () => {
    const s = { ...emptyState(), settings: { ...DEFAULT_SETTINGS, newPerDay: 50 } }
    expect(withMoreNew(s, NOW).settings.newPerDay).toBe(50)
  })
})

describe('v1.33 — vocabulaire N3 complété', () => {
  const ws = words as Array<{ id: number; jp: string; kana: string; fr: string; pos: string; lvl: string; o: number }>
  it('plus de 1 900 mots N3, les anciens mots ne bougent pas', () => {
    expect(ws.filter((w) => w.lvl === 'N3').length).toBeGreaterThan(1900)
    expect(ws.filter((w) => w.id <= 2015).length).toBe(2010)
    expect(new Set(ws.map((w) => w.id)).size).toBe(ws.length)
    const oldJp = new Set(ws.filter((w) => w.id <= 2015).map((w) => w.jp))
    const added = ws.filter((w) => w.id > 2015)
    expect(added.some((w) => oldJp.has(w.jp))).toBe(false)
    expect(new Set(added.map((w) => w.jp)).size).toBe(added.length)
  })
  it('les nouveaux mots viennent après tous les anciens (N4 avant le nouveau N3)', () => {
    const maxOld = Math.max(...ws.filter((w) => w.id <= 2015).map((w) => w.o))
    expect(ws.filter((w) => w.id > 2015).every((w) => w.o > maxOld && w.fr && /^[ぁ-ゖァ-ヺー]+$/.test(w.kana))).toBe(true)
  })
})

it('v1.33 — même version partout', () => {
  expect(pkg.version).toBe(APP_VERSION)
})
