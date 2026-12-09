import { describe, expect, it } from 'vitest'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { JT_BASE, JT_BASE_MIN, addJapaneseTime, appMinutes, fmtHours, japaneseTime, undoJapaneseTime, withJapaneseBase } from '../lib/jtime'
import { listenHistory, bestCombo } from '../lib/rewards'
import { APP_VERSION } from '../lib/store'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 9, 21)

describe('v1.30 — temps total de japonais', () => {
  it('départ : 72 jours de semaine depuis le 1er sept., ~10 % sautés → 65 × 45 min = 48 h 45', () => {
    let wd = 0
    for (let d = Date.UTC(2026, 8, 1); d <= Date.UTC(2026, 11, 9); d += 86_400_000) if (new Date(d).getUTCDay() % 6 !== 0) wd++
    expect(wd).toBe(72)
    expect(JT_BASE_MIN).toBe(2925)
    expect(fmtHours(JT_BASE_MIN)).toBe('48 h 45')
  })

  it('le départ est posé une seule fois, sans toucher au reste', () => {
    const st = { ...emptyState(), ach: { 'q:2026-12-01:all': 5 } }
    const a = withJapaneseBase(st)
    expect(a.ach[JT_BASE]).toBe(JT_BASE_MIN)
    expect(a.ach['q:2026-12-01:all']).toBe(5)
    expect(withJapaneseBase(a)).toBe(a)
  })

  it('ajouter des séances, puis annuler la dernière', () => {
    let ach = withJapaneseBase(emptyState()).ach
    ach = addJapaneseTime(ach, 45, NOW)
    ach = addJapaneseTime(ach, 45, NOW) // même milliseconde : deux séances distinctes
    ach = addJapaneseTime(ach, 15, NOW + 1000)
    expect(japaneseTime(ach)).toMatchObject({ base: 2925, added: 105, total: 3030 })
    ach = undoJapaneseTime(ach)
    expect(japaneseTime(ach).added).toBe(90)
    ach = undoJapaneseTime(undoJapaneseTime(undoJapaneseTime(ach)))
    expect(japaneseTime(ach)).toMatchObject({ added: 0, total: 2925, entries: [] })
    expect(addJapaneseTime(ach, 0, NOW)).toBe(ach)
  })

  it('synchro : les ajouts des deux appareils s\'additionnent, une annulation n\'est pas annulée par l\'autre appareil', () => {
    const base = withJapaneseBase(emptyState())
    const phone = { ...base, ach: addJapaneseTime(base.ach, 45, NOW) }
    const pc = { ...base, ach: addJapaneseTime(base.ach, 30, NOW + 5000) }
    let both = mergeStates(phone, pc)
    expect(japaneseTime(both.ach).total).toBe(2925 + 75)
    const undone = { ...both, ach: undoJapaneseTime(both.ach) } // annule les 30 min du PC
    both = mergeStates(pc, undone)
    expect(japaneseTime(both.ach).added).toBe(45)
  })

  it('le temps dans Kioku est à part (pour info), et la sauvegarde se recharge pareil', () => {
    const st = withJapaneseBase(emptyState())
    st.daily['2026-12-09'] = { a: { n: 10, nw: 2, np: 0, ok: 8, xp: 20, sec: 1500 }, b: { n: 1, nw: 0, np: 0, ok: 1, xp: 2, sec: 300 } }
    expect(appMinutes(st)).toBe(30)
    expect(japaneseTime(st.ach).total).toBe(2925)
    const back = sanitize(JSON.parse(JSON.stringify({ ...st, ach: addJapaneseTime(st.ach, 60, NOW) })))
    expect(back.v).toBe(1)
    expect(japaneseTime(back.ach).total).toBe(2985)
  })

  it('les nouvelles clés ne gênent pas les autres historiques', () => {
    const ach = addJapaneseTime(withJapaneseBase(emptyState()).ach, 45, NOW)
    expect(listenHistory(ach)).toEqual([])
    expect(bestCombo(ach)).toBe(0)
  })

  it('affichage des durées', () => {
    expect(fmtHours(45)).toBe('45 min')
    expect(fmtHours(120)).toBe('2 h')
    expect(fmtHours(65)).toBe('1 h 05')
  })

  it('version au moins 1.30', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(Number(APP_VERSION.split('.')[1])).toBeGreaterThanOrEqual(30)
  })
})
