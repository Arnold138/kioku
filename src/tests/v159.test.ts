import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { baseItems, buildCatalog, cardId } from '../lib/deck'
import { asCard, canRead, knowOf, lookup, toLines, type LookWord } from '../lib/look'
import { newCard } from '../lib/scheduler'
import { emptyState, mergeStates, sanitize } from '../lib/state'

const w = (s: string, r: string, fr: string, base = '', baseR = ''): LookWord => ({ s, r, fr, base, baseR })
const eat = baseItems.find((i) => i.kind === 'word' && i.jp === '食べる')!
const fish = baseItems.find((i) => i.kind === 'word' && i.jp === '魚')!
const known = { ...newCard(0), s: 'review' as const, i: 10 }
const find = lookup(baseItems)
const cards = { [cardId(eat.id, 'r')]: known }
const know = (x: LookWord) => knowOf(x, find, cards)

describe('v1.59 — Regarde', () => {
  it('nettoie la réponse : japonais seulement, places en % et bornées', () => {
    const ls = toLines({ lines: [
      { jp: '魚を食べる', kana: 'さかなをたべる', fr: 'manger du poisson', box: [100, 50, 200, 1200], words: [{ s: '魚', r: 'さかな', fr: 'poisson' }, { s: '950', r: '' }] },
      { jp: '950', kana: '', fr: '', box: [1, 2, 3, 4], words: [] },
      { jp: 'お茶', box: 'x' },
      null,
    ] })
    expect(ls.map((l) => l.jp)).toEqual(['魚を食べる', 'お茶'])
    expect(ls[0].box).toEqual({ top: 10, left: 5, width: 95, height: 10 })
    expect(ls[0].words).toHaveLength(1)
    expect(ls[1]).toMatchObject({ box: null, words: [], fr: '' })
    expect(toLines({})).toEqual([])
    expect(toLines(null)).toEqual([])
  })
  it('su, dans les cartes, nouveau, ou rien à savoir', () => {
    expect(know(w('食べます', 'たべます', 'manger', '食べる', 'たべる'))).toBe('known')
    expect(know(w('魚', 'さかな', 'poisson'))).toBe('deck')
    expect(know(w('たべる', 'たべる', 'manger'))).toBe('known') // écrit en kana sur la photo
    expect(know(w('親子丼', 'おやこどん', 'riz, poulet et œuf'))).toBe('new')
    expect(know(w('を', 'を', ''))).toBe('none')
  })
  it('une autre écriture du même mot est reconnue, un autre mot au même kanji ne l’est pas', () => {
    expect(find(w('入り口', 'いりぐち', 'entrée'))?.jp).toBe('入口')
    expect(find(w('朝ご飯', 'あさごはん', 'petit-déjeuner'))?.jp).toBe('朝御飯')
    expect(find(w('生', 'なま', 'cru'))).toBeUndefined()
    expect(find(w('生', 'せい', 'vie'))?.jp).toBe('生')
  })
  it('une ligne se lit si tous ses mots utiles sont sus', () => {
    const l = (...words: LookWord[]) => ({ jp: 'x', kana: '', fr: '', box: null, words })
    expect(canRead(l(w('食べる', 'たべる', 'manger'), w('を', 'を', '')), know)).toBe(true)
    expect(canRead(l(w('食べる', 'たべる', 'manger'), w('魚', 'さかな', 'poisson')), know)).toBe(false)
    expect(canRead(l(w('円', 'えん', '')), know)).toBeNull()
    expect(fish).toBeTruthy()
  })
  it('garder un mot : la forme du dictionnaire, puis il est reconnu dans les cartes', () => {
    const word = w('冷やした', 'ひやした', 'refroidir', '冷やす', 'ひやす')
    const c = { id: 'cx', t: 1, ...asCard(word) }
    expect(c).toMatchObject({ jp: '冷やす', kana: 'ひやす', fr: 'refroidir' })
    const mine = buildCatalog({ cx: c }).items
    expect(knowOf(word, lookup(mine), {})).toBe('deck')
  })
  it('fonction kaiwa : une action « look », sans rien écrire', () => {
    expect(server).toContain("if (action === 'look') return json(await look(b))")
    const body = server.slice(server.indexOf('async function look('), server.indexOf('// v1.47 : le niveau oral'))
    expect(body).not.toMatch(/admin\.|console\./)
  })
  it('version, copie, ancienne sauvegarde et fusion : un mot gardé ne se perd pas', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP59)) safeSet(LS_BACKUP59, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP59\) \?\? safeGet\(LS_BACKUP58\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    const phone = { ...old, custom: { cx: { id: 'cx', t: 5, jp: '定食', kana: 'ていしょく', fr: 'menu', note: 'Vu avec Regarde' } } }
    expect(mergeStates(old, phone).custom.cx.jp).toBe('定食')
    expect(mergeStates(phone, old).custom.cx.jp).toBe('定食')
  })
})
