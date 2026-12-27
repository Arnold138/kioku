import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { sinceStart, type Talk } from '../lib/bilan'
import { addImmersion, addJapaneseTime, japaneseTime, JT_BASE_MIN, JT_COUNTED_FROM, removeJapaneseTime, withJapaneseBase } from '../lib/jtime'
import { dayKey, dayNumber } from '../lib/scheduler'
import { emptyState, mergeStates, sanitize } from '../lib/state'

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime()
const day = (min: number) => ({ a: { n: 10, nw: 0, np: 0, ok: 8, xp: 20, sec: min * 60 } })
const talk = (d: number, min: number): Talk => ({ at: at(d, 18), sec: min * 60, turns: 5, words: [], ev: null })
const TODAY = dayNumber(at(27))

describe('v1.58 — immersion et total depuis septembre', () => {
  it('durée libre, plusieurs ajouts le même jour, puis on en retire un précis', () => {
    let ach = addImmersion({}, 20, at(26))
    ach = addImmersion(ach, 70, at(26)) // même moment : deux ajouts distincts
    ach = addImmersion(ach, 30, at(27))
    expect(japaneseTime(ach).entries.map((e) => e.min).sort()).toEqual([20, 30, 70])
    const e = japaneseTime(ach).entries.find((x) => x.min === 20)!
    ach = removeJapaneseTime(ach, e.t)
    expect(japaneseTime(ach).added).toBe(100)
    expect(japaneseTime(addImmersion(ach, 20, at(26))).added).toBe(120) // le remettre marche
    expect(addImmersion(ach, 0, at(27))).toBe(ach)
  })
  it('total = départ estimé + Kioku depuis le 10 décembre + immersion', () => {
    const st = withJapaneseBase(emptyState())
    st.daily['2026-12-01'] = day(40) // déjà dans le départ estimé
    st.daily['2026-12-26'] = day(15)
    st.ach = addImmersion(st.ach, 90, at(27))
    expect(sinceStart(st, [talk(26, 10)], TODAY)).toEqual({ base: JT_BASE_MIN, app: 25, sessions: 0, immersion: 90, total: JT_BASE_MIN + 115 })
  })
  it('une ancienne séance ajoutée comprenait déjà Kioku : rien n’est compté deux fois', () => {
    const st = withJapaneseBase(emptyState())
    st.daily['2026-12-12'] = day(25)
    st.ach = addJapaneseTime(st.ach, 60, at(12))
    expect(sinceStart(st, [], TODAY)).toMatchObject({ app: 25, sessions: 35, total: JT_BASE_MIN + 60 })
    // de l'immersion datée du même jour s'ajoute, elle
    st.ach = addImmersion(st.ach, 30, at(12))
    expect(sinceStart(st, [], TODAY).total).toBe(JT_BASE_MIN + 90)
  })
  it('l’immersion d’avant décembre compte aussi', () => {
    const st = withJapaneseBase(emptyState())
    st.ach = addImmersion(st.ach, 120, new Date(2026, 9, 5, 12).getTime())
    expect(sinceStart(st, [], TODAY)).toMatchObject({ immersion: 120, app: 0, total: JT_BASE_MIN + 120 })
    expect(dayKey(JT_COUNTED_FROM)).toBe('2026-12-10')
  })
  it('ancienne sauvegarde et fusion : rien ne se perd, un retrait reste un retrait', () => {
    const old = sanitize(JSON.parse(JSON.stringify({ ...withJapaneseBase(emptyState()), ach: addJapaneseTime({ 'jt:base': JT_BASE_MIN }, 45, at(15)) })))
    expect(old.v).toBe(1)
    const phone = { ...old, ach: addImmersion(old.ach, 30, at(27)) }
    const both = mergeStates(old, phone)
    expect(japaneseTime(both.ach).added).toBe(75)
    const gone = { ...both, ach: removeJapaneseTime(both.ach, at(27)) }
    expect(japaneseTime(mergeStates(phone, gone).ach).added).toBe(45)
  })
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP58)) safeSet(LS_BACKUP58, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP58\) \?\? safeGet\(LS_BACKUP571\)/)
  })
})
