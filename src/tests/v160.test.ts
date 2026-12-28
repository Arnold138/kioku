import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import jaIndex from '../../public/ja2/index.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION, useStore } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { answerText, cells, digitsOf, draw, TILL, TILL_KINDS, tillEntries, tillKey, tillLevels, tillValue, type TillKind } from '../lib/till'

const one = { prix: 1, heure: 1, date: 1, quai: 1 } as const
const kinds = ['prix', 'heure', 'date', 'quai'] as TillKind[]

/** Relit un nombre en kanji, indépendamment du script qui l'a écrit. */
const read = (s: string) => {
  let big = 0, sum = 0, d = 0
  for (const c of s) {
    const i = '〇一二三四五六七八九'.indexOf(c)
    if (i >= 0) d = i
    else if (c === '万') { big = (sum + d) * 10_000; sum = 0; d = 0 }
    else { sum += (d || 1) * { 千: 1000, 百: 100, 十: 10 }[c as '千']!; d = 0 }
  }
  return big + sum + d
}

describe('v1.60 — À la caisse', () => {
  it('chaque phrase a son son enregistré, et une seule réponse', () => {
    const keys = new Set(jaIndex as string[])
    expect(TILL.filter((q) => !keys.has(frKey(q.kana)))).toEqual([])
    expect(new Set(TILL.map((q) => q.kana)).size).toBe(TILL.length)
  })
  it('ce qu’il faut taper est bien ce que dit la phrase', () => {
    const N = '([〇一二三四五六七八九十百千万]+)'
    for (const q of TILL) {
      const g = (re: string) => read(new RegExp(re).exec(q.jp)![1])
      const time = () => `${g(`${N}時`)}:${/時半/.test(q.jp) ? '30' : /分/.test(q.jp) ? String(g(`時${N}分`)).padStart(2, '0') : '00'}`
      const want = q.k === 'prix' ? String(g(`${N}円`)) : q.k === 'heure' ? time() : q.k === 'date' ? `${g(`${N}月`)}/${g(`月${N}日`)}` : (/時/.test(q.jp) ? `${time()}|` : '') + g(`${N}番線`)
      expect(q.a, q.jp).toBe(want)
    }
  })
  it('l’écran : chiffres tapés, puis cases vides', () => {
    const text = (k: TillKind, a: string, t = '') => cells({ k, a }, t).map((c) => c.c).join('')
    expect(text('prix', '3860', '38')).toBe('3\u202f8__円')
    expect(text('prix', '18600', '18600')).toBe('18\u202f600円')
    expect(text('heure', '10:45', '10')).toBe('10:__')
    expect(text('date', '9/20')).toBe('_月__日')
    expect(answerText({ k: 'quai', a: '10:45|8' })).toBe('10:45\u20038番線')
    expect(digitsOf({ a: '10:45|8' })).toBe('10458')
  })
  it('10 questions différentes, au bon niveau, les quatre genres mélangés', () => {
    for (const { id } of TILL_KINDS) for (const lvl of [1, 2, 3] as const) {
      const qs = draw(id, { prix: lvl, heure: lvl, date: lvl, quai: lvl }, 10)
      expect(new Set(qs).size).toBe(10)
      expect(qs.every((q) => q.lvl === lvl && (id === 'tout' || q.k === id))).toBe(true)
      if (id === 'tout') for (const k of kinds) expect(qs.filter((q) => q.k === k).length).toBeGreaterThanOrEqual(2)
    }
  })
  it('8 sur 10 font monter, 7 non ; les petites parties mélangées s’additionnent ; on ne redescend pas', () => {
    const k = (t: number) => tillKey('prix', t)
    expect(tillLevels({})).toEqual(one)
    expect(tillLevels({ [k(1)]: tillValue(1, 7, 10) }).prix).toBe(1)
    expect(tillLevels({ [k(1)]: tillValue(1, 8, 10) })).toEqual({ ...one, prix: 2 })
    expect(tillLevels({ [k(1)]: tillValue(1, 3, 3), [k(2)]: tillValue(1, 3, 3) }).prix).toBe(1)
    expect(tillLevels({ [k(1)]: tillValue(1, 3, 3), [k(2)]: tillValue(1, 3, 3), [k(3)]: tillValue(1, 3, 4) }).prix).toBe(2)
    expect(tillLevels({ [k(1)]: tillValue(1, 10, 10), [k(2)]: tillValue(2, 0, 10), [k(3)]: tillValue(1, 0, 10) }).prix).toBe(2)
    expect(tillLevels({ [k(1)]: tillValue(1, 10, 10), [k(2)]: tillValue(2, 10, 10), [k(3)]: tillValue(3, 10, 10) }).prix).toBe(3)
  })
})

describe('v1.60 — sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('une partie finie : historique, XP et temps, sans toucher aux cartes ni aux révisions du jour', () => {
    const { cards } = useStore.getState().state
    useStore.getState().recordTill([{ k: 'prix', lvl: 1, ok: true }, { k: 'prix', lvl: 1, ok: false }, { k: 'date', lvl: 2, ok: true }], 61)
    const s = useStore.getState().state
    expect(s.cards).toEqual(cards)
    const mine = Object.entries(s.ach).filter(([x]) => x.startsWith('ca:')).map(([x, v]) => [x.split(':')[1], v]).sort()
    expect(mine).toEqual([['date', 20101], ['prix', 10102]])
    const day = Object.values(Object.values(s.daily)[0])[0]
    expect(day).toMatchObject({ n: 0, ok: 0, sec: 61 })
    // 2 XP par bonne réponse, en plus de ce que donne déjà la même minute d'écoute (défi ou trophée du jour)
    useStore.setState({ state: emptyState() })
    useStore.getState().addListenTime(61)
    const plain = Object.values(Object.values(useStore.getState().state.daily)[0])[0]
    expect(day.xp - plain.xp).toBe(4)
    useStore.setState({ state: s })
    useStore.getState().recordTill([], 30)
    expect(useStore.getState().state).toBe(s)
  })
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP60)) safeSet(LS_BACKUP60, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP60\) \?\? safeGet\(LS_BACKUP591\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(tillLevels(old.ach)).toEqual(one)
    const phone = sanitize({ ...old, ach: tillEntries(Array.from({ length: 10 }, () => ({ k: 'prix' as const, lvl: 1 as const, ok: true })), 5) })
    const pc = { ...old, ach: tillEntries(Array.from({ length: 10 }, () => ({ k: 'heure' as const, lvl: 1 as const, ok: true })), 6) }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) expect(tillLevels(m.ach)).toEqual({ ...one, prix: 2, heure: 2 })
  })
})
