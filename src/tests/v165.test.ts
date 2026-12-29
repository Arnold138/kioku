import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import homeSrc from '../components/Home.tsx?raw'
import tillSrc from '../components/Till.tsx?raw'
import voices from '../../public/ja2/index.json'
import { APP_VERSION, useStore } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { clipOf, countsIn, DISHES, drawOrders, grade, MAX_N, ORDER_N, orderEntries, reading, skills, THANKS, tipOf, UNITS, WELCOME, type Order, type Unit } from '../lib/order'
import { DRAWN } from '../components/Tray'

const dish = (id: string) => DISHES.find((d) => d.id === id)!
const two: Order = [{ d: dish('biere'), n: 2 }, { d: dish('yakitori'), n: 3 }]
const one = (id: string, n: number): Order => [{ d: dish(id), n }]
const oks = (o: Order, ...alts: string[]) => grade(o, alts).map((m) => m.ok)
const fresh = skills({})
const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647

describe('v1.65 — comprendre la commande', () => {
  it('chiffres, kanji, kana, espaces et politesse', () => {
    for (const t of ['ビールを2杯と焼き鳥を3本お願いします', 'ビール二杯、焼き鳥三本ください。', 'びーる にはい やきとり さんぼん', 'ビール２杯焼き鳥３本', '焼き鳥を三本とビール2 杯']) expect(oks(two, t)).toEqual([true, true])
  })
  it('chaque compteur, de 1 à 6, écrit ou en kana', () => {
    const sign: Record<Unit, string> = { hai: '杯', hon: '本', mai: '枚', tsu: 'つ' }
    for (const d of DISHES) for (let n = 1; n <= MAX_N; n++) {
      for (const t of [`${d.jp}を${n}${sign[d.c]}お願いします`, `${d.jp}${'一二三四五六'[n - 1]}${sign[d.c]}ください`, `${d.kana} ${reading(n, d.c)} おねがいします`]) expect([t, oks([{ d, n }], t)]).toEqual([t, [true]])
    }
  })
  it('mots du téléphone écrits autrement : 3倍, 日本, ご本 ; 個 vaut つ', () => {
    expect(oks(one('biere', 3), 'ビール三倍お願いします')).toEqual([true])
    expect(oks(one('yakitori', 2), '焼き鳥日本ください')).toEqual([true])
    expect(oks(one('yakitori', 5), '焼き鳥ご本')).toEqual([true])
    expect(oks(one('onigiri', 3), 'おにぎり3個ください')).toEqual([true])
    expect(oks(one('pizza', 3), 'ピザ3個ください')).toEqual([false])
  })
  it('« と、お願いします » n’est pas un dix', () => { expect(countsIn('ビールと、お願いします')).toEqual([]) })
  it('une erreur dit ce qu’il a dit, à côté du bon plat', () => {
    expect(grade(two, ['ビール3杯と焼き鳥3本'])).toEqual([{ ok: false, said: 'さんばい' }, { ok: true }])
    expect(grade(two, ['ビール2本と焼き鳥3本'])).toEqual([{ ok: false, said: 'にほん' }, { ok: true }])
    expect(grade(two, ['焼き鳥3枚'])).toEqual([{ ok: false }, { ok: false, said: 'さんまい' }])
    expect(grade(two, ['ビールお願いします'])).toEqual([{ ok: false }, { ok: false }])
    expect(grade(two, [])).toEqual([{ ok: false }, { ok: false }])
  })
  it('une seule quantité ne compte pas pour deux plats, et la meilleure proposition gagne', () => {
    expect(oks([{ d: dish('onigiri'), n: 2 }, { d: dish('gateau'), n: 2 }], '二つ')).toEqual([true, false])
    expect(oks(two, 'ビール2枚', 'ビール2杯焼き鳥3本')).toEqual([true, true])
  })
  it('l’explication suit le son', () => {
    expect(tipOf(two[0])).toBe('Les verres et les tasses : はい')
    expect(tipOf(two[1])).toBe('Ce qui est long : ほん → ぼん avec 3')
    expect(tipOf(one('cola', 6)[0])).toContain('ぽん avec 6')
    expect(tipOf(one('onigiri', 1)[0])).toBe('Le reste : つ')
  })
})

describe('v1.65 — une partie', () => {
  it('8 commandes : un plat, puis deux de compteurs différents', () => {
    for (let s = 1; s <= 200; s++) {
      const g = drawOrders(fresh, seeded(s))
      expect(g.map((o) => o.length)).toEqual([1, 1, 1, 2, 2, 2, 2, 2])
      expect(g).toHaveLength(ORDER_N)
      for (const o of g) { expect(new Set(o.map((l) => l.d.c)).size).toBe(o.length); for (const l of o) expect(l.n >= 1 && l.n <= MAX_N).toBe(true) }
      const lines = g.flat()
      for (const u of UNITS) expect(lines.filter((l) => l.d.c === u.id).length).toBeGreaterThan(1)
      const n = lines.filter((l) => l.d.c === 'hon').map((l) => l.n)
      expect(new Set(n).size).toBe(n.length)
    }
  })
  it('chaque plat a son dessin, et chaque phrase du serveur sa voix', () => {
    expect([...DRAWN].sort()).toEqual(DISHES.map((d) => d.id).sort())
    const have = new Set(voices as string[])
    for (const t of [WELCOME, THANKS, ...DISHES.flatMap((d) => Array.from({ length: MAX_N }, (_, i) => clipOf({ d, n: i + 1 })))]) expect([t, have.has(frKey(t))]).toEqual([t, true])
  })
  it('acquis à 4 sur 5', () => {
    expect(skills({ 'co:hon:1': 405 }).hon).toBe('known')
    expect(skills({ 'co:hon:1': 305 }).hon).toBe('soon')
    expect(skills({ 'co:hon:1': 202 }).hon).toBe('soon')
    expect(skills({ 'co:hon:1': 5, 'co:hon:2': 505 }).hon).toBe('known')
    expect(skills({}).hon).toBe('new')
  })
  it('ne pèse pas sur le démarrage', () => {
    expect(storeSrc).not.toContain('commande.json')
    expect(homeSrc).toContain("lazy(() => import('./OrderGame')")
    expect(homeSrc + tillSrc).not.toMatch(/from '(\.\.\/lib|\.)\/(order|OrderGame|Tray)'/)
  })
})

describe('v1.65 — sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('une partie finie : historique et temps, sans toucher aux cartes', () => {
    const { cards } = useStore.getState().state
    useStore.getState().recordGame(orderEntries([{ c: 'hon', ok: true }, { c: 'hon', ok: false }, { c: 'tsu', ok: true }], 7), 4, 50)
    const s = useStore.getState().state
    expect(s.cards).toEqual(cards)
    expect(s.ach).toMatchObject({ 'co:hon:7': 102, 'co:tsu:7': 101 })
  })
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP65)) safeSet(LS_BACKUP65, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP65\) \?\? safeGet\(LS_BACKUP641\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(Object.values(skills(old.ach)).every((e) => e === 'new')).toBe(true)
    const phone = sanitize({ ...old, ach: { 'co:hai:5': 505 } }), pc = { ...old, ach: { 'co:hon:6': 505 } }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) expect(skills(m.ach)).toMatchObject({ hai: 'known', hon: 'known', mai: 'new' })
  })
})
