import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import jaIndex from '../../public/ja2/index.json'
import raw from '../data/parle.json'
import storeSrc from '../lib/store.ts?raw'
import scoreSrc from '../lib/tillscore.ts?raw'
import loopSrc from '../components/LoopPlayer.tsx?raw'
import homeSrc from '../components/Home.tsx?raw'
import { APP_VERSION, useStore } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { choicesOf, drawSpoken, ears, FORMS, SPOKEN, SPOKEN_N, spokenEntries, textOf, type FormId } from '../lib/spoken'

const many = (f: FormId, ok: number, n: number) => Array.from({ length: n }, (_, i) => ({ f, ok: i < ok }))

describe('v1.64 — Le vrai parlé', () => {
  it('48 phrases, 6 par forme, chacune avec ses deux sons enregistrés', () => {
    expect(SPOKEN.length).toBe(48)
    for (const f of FORMS) expect(SPOKEN.filter((q) => q.f === f.id).length, f.id).toBe(6)
    const keys = new Set(jaIndex as string[])
    expect(SPOKEN.flatMap((q) => [q.street, q.book]).map(textOf).filter((t) => !keys.has(frKey(t)))).toEqual([])
    expect(new Set(SPOKEN.map((q) => textOf(q.street))).size).toBe(48)
    for (const r of raw as string[][]) for (const k of [r[2], r[4]]) expect(k).toMatch(/^[^[\]]*\[[^[\]]+\][^[\]]*$/)
  })
  it('la rue dit moins que les livres, et les lectures sont sans kanji', () => {
    for (const q of SPOKEN) {
      expect(textOf(q.street).replace(/[\s、]/g, '').length, q.jp).toBeLessThanOrEqual(textOf(q.book).replace(/\s/g, '').length)
      expect(q.street[1]).not.toBe(q.book[1])
      for (const t of [textOf(q.street), textOf(q.book), ...q.wrong.map((w) => w[0])]) expect(t).not.toMatch(/[\u4e00-\u9fff]/)
    }
  })
  it('trois réponses différentes, une seule juste', () => {
    for (const q of SPOKEN) {
      const c = choicesOf(q)
      expect(c.filter((o) => o.ok)).toEqual([{ kana: textOf(q.book), fr: q.fr, ok: true }])
      expect(new Set(c.map((o) => o.fr)).size, q.jp).toBe(3)
      expect(new Set(c.map((o) => o.kana)).size, q.jp).toBe(3)
    }
  })
  it('une partie : 10 phrases, 5 formes, et les formes bien entendues passent après', () => {
    const all = ears({})
    const qs = drawSpoken(all)
    expect(new Set(qs).size).toBe(48)
    expect(new Set(qs.slice(0, SPOKEN_N).map((q) => q.f)).size).toBe(5)
    const three = { ...all, teru: 'known', toku: 'known', chau: 'known' } as const
    for (let i = 0; i < 20; i++) expect(drawSpoken(three).slice(0, SPOKEN_N).every((q) => three[q.f] !== 'known')).toBe(true)
  })
  it('bien entendue à 3 sur 4 dans les dernières parties, et ça peut redescendre', () => {
    expect(ears(spokenEntries(many('toku', 2, 2), 1)).toku).toBe('soon')
    const two = { ...spokenEntries(many('toku', 2, 2), 1), ...spokenEntries(many('toku', 1, 2), 2) }
    expect(ears(two).toku).toBe('known')
    expect(ears(two).teru).toBe('new')
    expect(ears({ ...two, ...spokenEntries(many('toku', 0, 2), 3) }).toku).toBe('soon')
  })
  it('ne pèse pas sur le démarrage : les phrases des jeux ne partent qu’en ouvrant le jeu', () => {
    for (const s of [storeSrc, scoreSrc, loopSrc, homeSrc]) {
      expect(s).not.toMatch(/data\/(parle|caisse)\.json/)
      expect(s).not.toMatch(/from '(\.\.\/lib|\.)\/(spoken|till)'/)
      expect(s).not.toMatch(/from '\.\/(Spoken|Till)'/)
    }
    expect(loopSrc).toContain("lazy(() => import('./Spoken')")
  })
})

describe('v1.64 — sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('une partie finie : historique et temps, sans toucher aux cartes', () => {
    const { cards } = useStore.getState().state
    useStore.getState().recordGame(spokenEntries([{ f: 'toku', ok: true }, { f: 'toku', ok: false }, { f: 'n', ok: true }], 7), 4, 61)
    const s = useStore.getState().state
    expect(s.cards).toEqual(cards)
    expect(s.ach).toMatchObject({ 'vp:toku:7': 102, 'vp:n:7': 101 })
    const day = Object.values(Object.values(s.daily)[0])[0]
    expect(day).toMatchObject({ n: 0, ok: 0, sec: 61 })
    useStore.setState({ state: emptyState() })
    useStore.getState().addListenTime(61)
    expect(day.xp - Object.values(Object.values(useStore.getState().state.daily)[0])[0].xp).toBe(4)
  })
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP64)) safeSet(LS_BACKUP64, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP64\) \?\? safeGet\(LS_BACKUP63\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(Object.values(ears(old.ach)).every((e) => e === 'new')).toBe(true)
    const phone = sanitize({ ...old, ach: spokenEntries(many('teru', 4, 4), 5) })
    const pc = { ...old, ach: spokenEntries(many('tte', 4, 4), 6) }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) expect(ears(m.ach)).toMatchObject({ teru: 'known', tte: 'known', n: 'new' })
  })
})
