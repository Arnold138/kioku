import { beforeAll, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import studySrc from '../components/Study.tsx?raw'
import nuances from '../data/nuances.json'
import { APP_VERSION } from '../lib/store'
import { buildContextIndex } from '../lib/context'
import { baseItems as ITEMS } from '../lib/deck'
import { errorsToCards, hintToCard } from '../lib/kaiwa/result'
import { loadNuances, nuancesOf } from '../lib/nuances'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { toReview } from '../../scripts/correcteur/verifier.mjs'

// sans les mots des fêtes de saison, à part et déjà en double avec les mots normaux (飾り)
const words = ITEMS.filter((i) => i.kind === 'word' && i.lvl !== 'Saison')
const word = (jp: string, kana: string) => words.find((w) => w.jp === jp && w.kana === kana)!

describe('v1.72 — chaque mot a sa propre traduction', () => {
  it('はやい : 速い est rapide, 早い est tôt, jamais lent', () => {
    expect(word('速い', 'はやい').fr).toMatch(/rapide/)
    expect(word('早い', 'はやい').fr).toMatch(/tôt/)
    for (const w of words.filter((x) => x.kana === 'はやい')) expect(w.fr).not.toMatch(/lent/)
  })
  it('les phrases d’exemple de 速い parlent bien de 速い, pas de 早い', () => {
    const idx = buildContextIndex(ITEMS)
    const of = (jp: string) => (idx.get(word(jp, 'はやい').id) ?? []).map((s) => s.jp)
    expect(of('速い').length).toBeGreaterThan(0)
    for (const jp of of('速い')) expect(jp).toMatch(/速/)
    for (const jp of of('早い')) expect(jp).not.toMatch(/速/)
  })
  it('deux mots n’ont jamais exactement la même traduction', () => {
    const seen = new Map<string, string>()
    const twice: string[] = []
    for (const w of words) { if (seen.has(w.fr)) twice.push(`${seen.get(w.fr)} / ${w.jp} : ${w.fr}`); seen.set(w.fr, w.jp) }
    expect(twice).toEqual([])
  })
  it('la voix française ne tombe pas sur du japonais', () => {
    expect(words.filter((w) => /[぀-ヿ一-鿿〜～]/.test(w.fr)).map((w) => w.jp)).toEqual([])
  })
})

describe('v1.72 — « À ne pas confondre »', () => {
  beforeAll(loadNuances)
  const ids = new Set(words.map((w) => w.id))
  it('chaque mot existe, dans un seul groupe, avec une explication courte', () => {
    const all = (nuances as unknown as Array<Array<[number, string?]>>)
    const flat = all.flat()
    expect(flat.length).toBeGreaterThan(1400)
    expect(flat.filter(([n]) => !ids.has(`w${n}`))).toEqual([])
    expect(new Set(flat.map(([n]) => n)).size).toBe(flat.length)
    expect(flat.filter(([, t]) => t !== undefined && (!t || t.length > 90))).toEqual([])
    expect(all.filter((g) => g.length === 1 && !g[0][1])).toEqual([])
  })
  it('危険 et 危ない, et tous les かける, sont ensemble et différents', () => {
    const a = nuancesOf(word('危険', 'きけん').id)!
    expect(a[0].id).toBe(word('危険', 'きけん').id)
    expect(a.map((n) => n.id)).toContain(word('危ない', 'あぶない').id)
    expect(a.every((n) => n.tip)).toBe(true)
    const kakeru = words.filter((w) => w.kana === 'かける')
    expect(kakeru.length).toBeGreaterThan(1)
    for (const w of kakeru) expect(nuancesOf(w.id)!.map((n) => n.id)).toEqual(expect.arrayContaining(kakeru.map((k) => k.id)))
  })
  it('un mot sans voisin, une phrase ou une carte perso n’ont rien', () => {
    expect(nuancesOf('s159')).toBeNull()
    expect(nuancesOf('c-abc')).toBeNull()
  })
  it('au dos seulement, dans les deux sens', () => {
    expect(studySrc.match(/<Nuances /g)).toHaveLength(2)
    expect(studySrc.indexOf('<Nuances ')).toBeGreaterThan(studySrc.indexOf('function Back('))
  })
})

describe('v1.72 — Sora ne crée plus de carte abîmée', () => {
  const err = (correct: string, extra = {}) => ({ said: 'x', correct, correct_kana: '', natural: '', fr: 'Je vais à la gare.', explain: '', point: '', type: 'particule', ...extra }) as never
  it('refuse le chinois, le coréen, le texte sans japonais', () => {
    for (const bad of ['我们去车站吧。', '역에 갑니다。', 'eki ni ikimasu', '駅に ikimasu kudasai desu', '']) expect([bad, errorsToCards([err(bad)], {}).length]).toEqual([bad, 0])
  })
  it('garde les vraies phrases, même avec un mot en lettres', () => {
    for (const ok of ['駅に行きます。', 'Wi-Fiはありますか。', 'Tシャツを買いました。', 'ATMはどこですか。']) expect([ok, errorsToCards([err(ok)], {}).length]).toEqual([ok, 1])
  })
  it('une lecture qui n’est pas en kana est retirée, pas la carte', () => {
    expect(errorsToCards([err('駅に行きます。', { correct_kana: '駅に いきます' })], {})[0].kana).toBe('')
    expect(errorsToCards([err('駅に行きます。', { correct_kana: 'えきに いきます。' })], {})[0].kana).toBe('えきに いきます。')
  })
  it('même contrôle pour les idées de phrases', () => {
    const h = (full: string, kana: string) => ({ full, kana, fr: 'Où ?', start: 'あ', point: '' }) as never
    expect(hintToCard(h('这是什么？', ''), {})).toBeNull()
    expect(hintToCard(h('駅はどこですか。', 'eki wa doko'), {})!.kana).toBe('')
  })
})

describe('v1.72 — le correcteur permanent', () => {
  it('chaque mot, phrase et explication est passé par le correcteur', () => {
    // Si ce test échoue : faire relire ces lignes par l'agent « correcteur », puis node scripts/correcteur/verifier.mjs --ok
    expect(toReview().map((e: { file: string; text: string }) => `${e.file} ${e.text}`)).toEqual([])
  })
})

describe('v1.72 — sécurité de la progression', () => {
  it('version et copie avant v1.72', () => {
    expect(pkg.version).toBe(APP_VERSION)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP72)) safeSet(LS_BACKUP72, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP72\) \?\? safeGet\(LS_BACKUP71\)/)
  })
  it('une ancienne sauvegarde et la fusion gardent les mots dont la traduction a changé', () => {
    const card = (t: number, r: number) => ({ p: 'r', s: 'r', i: 6, iv: 6, e: 2.5, ease: 2.5, r, reps: r, l: 0, lapses: 0, t, d: t + 1, due: t + 1, st: 'review' })
    const a = `${word('危険', 'きけん').id}:r`, b = `${word('危ない', 'あぶない').id}:p`
    const old = sanitize({ ...emptyState(), cards: { [a]: card(1000, 3) }, ach: { 'qp:x': 5 } } as never)
    const pc = sanitize({ ...emptyState(), cards: { [a]: card(2000, 4), [b]: card(1500, 1) } } as never)
    for (const m of [mergeStates(old, pc), mergeStates(pc, old)]) {
      expect(Object.keys(m.cards).sort()).toEqual([a, b].sort())
      expect(m.cards[a].t).toBe(2000)
      expect(m.ach['qp:x']).toBe(5)
    }
  })
})
