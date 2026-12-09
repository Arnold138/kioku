import { describe, expect, it } from 'vitest'
import { emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { baseItems, type Item } from '../lib/deck'
import { dayNumber } from '../lib/scheduler'
import { LIGHT_AT, kanjiCounts, kanjiOf, knownSnap, levelTotals, roundKanji } from '../lib/roundmem'
import { APP_VERSION } from '../lib/store'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 9, 21)
const today = dayNumber(NOW)
const known = (st: AppState, it: Item) => { st.cards[`${it.id}:r`] = { s: 'review', st: 0, e: 2.5, i: 5, d: today + 5, r: 3, l: 0, li: 1, t: NOW } }
const words = baseItems.filter((i) => i.kind === 'word')
const sents = baseItems.filter((i) => i.kind === 'sentence')

describe('v1.31 — fin de manche « Tes mots »', () => {
  it('compte les mots ET les phrases connus, et les mots par niveau JLPT', () => {
    const st = emptyState()
    const n5 = words.filter((w) => w.lvl === 'N5').slice(0, 5)
    const n4 = words.filter((w) => w.lvl === 'N4').slice(0, 3)
    for (const it of [...n5, ...n4, ...sents.slice(0, 2)]) known(st, it)
    // une carte en apprentissage (révision à 1 jour) n'est pas encore « connue »
    st.cards[`${words.filter((w) => w.lvl === 'N3')[0].id}:r`] = { s: 'review', st: 0, e: 2.5, i: 1, d: today + 1, r: 1, l: 0, li: 1, t: NOW }
    const s = knownSnap(st, baseItems)
    expect(s.total).toBe(10)
    expect(s.lvl).toEqual({ N5: 5, N4: 3, N3: 0 })
  })

  it('les totaux JLPT = les mots de chaque niveau dans l\'app', () => {
    const t = levelTotals(baseItems)
    expect(t.N5 + t.N4 + t.N3).toBe(words.filter((w) => ['N5', 'N4', 'N3'].includes(w.lvl)).length)
    expect(t.N5).toBeGreaterThan(500)
  })

  it('un kanji s\'allume à 2 mots connus qui le contiennent', () => {
    expect(LIGHT_AT).toBe(2)
    expect(kanjiOf('暖かい玄関、玄')).toEqual(['暖', '玄', '関'])
    const withK = (k: string) => words.filter((w) => w.jp.includes(k))
    const k = [...'人日大年本中'].find((c) => withK(c).length >= 3)!
    const st = emptyState()
    known(st, withK(k)[0])
    expect(kanjiCounts(st, baseItems).get(k)).toBe(1)
    expect(knownSnap(st, baseItems).lit).not.toContain(k)
    known(st, withK(k)[1])
    expect(knownSnap(st, baseItems).lit).toContain(k)
  })

  it('kanji de la manche : ceux qui viennent de s\'allumer d\'abord, puis les presque allumés', () => {
    const counts = new Map([['元', 2], ['案', 1], ['内', 3], ['地', 0]])
    const its = [{ jp: '内地' }, { jp: '案内' }, { jp: '元' }] as Item[]
    const r = roundKanji(its, counts, ['内'])
    expect(r.map((x) => x.k)).toEqual(['元', '案', '内', '地'])
    expect(r[0]).toMatchObject({ lit: true, fresh: true })
    expect(r[2]).toMatchObject({ lit: true, fresh: false })
    expect(roundKanji(its, counts, [], 2)).toHaveLength(2)
  })

  it('rien de nouveau dans la sauvegarde : une ancienne sauvegarde se recharge et se fusionne pareil', () => {
    const st = emptyState()
    known(st, words[0])
    const back = sanitize(JSON.parse(JSON.stringify(st)))
    expect(back.v).toBe(1)
    expect(mergeStates(back, st).cards).toEqual(st.cards)
    expect(knownSnap(back, baseItems).total).toBe(1)
  })

  it('version 1.31.0 partout', () => {
    expect(APP_VERSION).toBe('1.31.0')
    expect(pkg.version).toBe('1.31.0')
  })
})
