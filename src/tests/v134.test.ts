import { describe, expect, it } from 'vitest'
import { checkWritten, editDistance, exoRank, writeRating, EXO_XP } from '../lib/exercise'
import { APP_VERSION } from '../lib/store'
import sentences from '../data/sentences.json'
import blocks from '../data/blocks.json'
import gloss from '../data/gloss.json'
import pkg from '../../package.json'

const S = { jp: '駅で待っています。', kana: 'えき で まって います' }
const T = { jp: '今日は駅へ行きます。', kana: 'きょう は えき へ いきます' }

describe('v1.34 — écrire la phrase', () => {
  it('kana, kanji ou rōmaji', () => {
    expect(checkWritten(S, '駅で待っています').ok).toBe(true)
    expect(checkWritten(S, 'えきでまっています。').ok).toBe(true)
    expect(checkWritten(S, 'エキデマッテイマス').ok).toBe(true)
    expect(checkWritten(S, 'eki de matte imasu').ok).toBe(true)
    expect(checkWritten(S, 'Eki de matteimasu.').ok).toBe(true)
  })
  it('は / へ : « wa » ou « ha », « e » ou « he », わ ou は', () => {
    for (const t of ['kyou wa eki e ikimasu', 'kyou ha eki he ikimasu', 'きょうはえきへいきます', 'きょうわえきえいきます', 'kyō wa eki e ikimasu']) expect(checkWritten(T, t).ok).toBe(true)
  })
  it('une petite faute passe, une mauvaise particule non (et on dit laquelle)', () => {
    const typo = checkWritten(S, 'eki de matte imasy')
    expect(typo.ok).toBe(true)
    expect(typo.close).toBe(true)
    const p = checkWritten(S, 'えきにまっています')
    expect(p.ok).toBe(false)
    expect(p.particle).toEqual({ put: 'に', want: 'で' })
    expect(checkWritten(S, 'eki ni matte imasu').particle).toEqual({ put: 'に', want: 'で' })
    expect(checkWritten(S, 'eki de tabemasu').ok).toBe(false)
    expect(checkWritten(S, '').script).toBe('vide')
  })
  it('note : du premier coup = Facile, petite faute = Bien, 2e essai = Difficile, raté = Oublié', () => {
    expect(writeRating(true, true, false)).toBe(4)
    expect(writeRating(true, true, true)).toBe(3)
    expect(writeRating(false, true, false)).toBe(2)
    expect(writeRating(true, false, false)).toBe(1)
    expect(editDistance('abc', 'abd')).toBe(1)
  })
  it('points en plus : blocs ×1,5, écrire ×2', () => {
    expect(EXO_XP).toEqual({ gap: 1, order: 1.5, write: 2 })
  })
})

describe('v1.34 — 100 phrases voyage et conversation', () => {
  const raw = sentences as Array<{ id: number; jp: string; kana: string; theme: string; g?: string }>
  const added = raw.filter((s) => s.id >= 609 && s.id < 709)
  it('100 phrases, avec blocs, mots à toucher et point clé', () => {
    expect(added.length).toBe(100)
    expect(added.filter((s) => exoRank({ note: s.theme }) === 0).length).toBeGreaterThanOrEqual(70)
    const B = blocks as Record<string, { b: string[][] }>
    const G = gloss as Record<string, string[][]>
    for (const s of added) {
      expect(s.g).toBeTruthy()
      expect(B[`s${s.id}`].b.map((b) => b[1]).join('')).toBe(s.kana.replace(/ /g, ''))
      expect(G[`s${s.id}`].map((w) => w[1]).join('')).toBe(s.kana.replace(/ /g, ''))
    }
    expect(new Set(raw.map((s) => s.jp)).size).toBeGreaterThanOrEqual(raw.length - 2)
  })
})

it('v1.34 — même version partout', () => {
  expect(pkg.version).toBe(APP_VERSION)
})
