import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import blocks from '../data/blocks.json'
import gloss from '../data/gloss.json'
import { APP_VERSION } from '../lib/store'
import { DEFAULT_SETTINGS, emptyState, mergeStates } from '../lib/state'
import { blocksFor, setBlocksData } from '../lib/blocks'
import { setGlossData } from '../lib/gloss'
import { baseItems } from '../lib/deck'
import { blocksFr, formatReadAid, kanaLine, parseReadAid, pieceFr, roLine, tokensFr } from '../lib/readaid'

setBlocksData(blocks as never)
setGlossData(gloss as never)

describe('v1.49 — version et sauvegarde', () => {
  it('version identique partout, copie avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.49'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP49) ?? safeGet(LS_BACKUP481)')
  })
  it('ancienne sauvegarde : le réglage est absent, le rōmaji est affiché', () => {
    expect(DEFAULT_SETTINGS.readAid).toBeUndefined()
    expect(parseReadAid(undefined)).toEqual({ kana: false, ro: true, fr: false })
  })
  it('tout décocher reste décoché, et chaque choix se relit', () => {
    for (const s of ['', 'k', 'r', 'f', 'kr', 'kf', 'rf', 'krf']) expect(formatReadAid(parseReadAid(s))).toBe(s)
  })
  it('la synchro garde le choix le plus récent', () => {
    const a = emptyState(), b = emptyState()
    a.settings = { ...a.settings, readAid: 'kf', _t: 20 }
    b.settings = { ...b.settings, _t: 10 }
    expect(mergeStates(a, b).settings.readAid).toBe('kf')
    expect(mergeStates(b, a).settings.readAid).toBe('kf')
  })
})

describe('v1.49 — lectures', () => {
  it('mots séparés, et pas de kana en double si le bloc est déjà en kana', () => {
    expect(kanaLine({ jp: '駅で', kana: 'えきで', sp: 'えき で' })).toBe('えき で')
    expect(roLine({ jp: '駅は', kana: 'えきは', sp: 'えき は' })).toBe('eki wa')
    expect(kanaLine({ jp: 'ここで', kana: 'ここで', sp: 'ここ で' })).toBe('')
  })
})

describe('v1.49 — français mot à mot', () => {
  it('le sens du bloc, sans donner la particule', () => {
    const it0 = baseItems.find((i) => i.id === 's181')!
    expect(blocksFr('s181', it0.jp, blocksFor('s181')!.blocks)).toEqual(['ici', 'manger'])
    expect(pieceFr('駅で')).toBe(pieceFr('駅に'))
    expect(pieceFr('駅で')).toBe('gare')
  })
  it('presque tous les blocs avec des kanji ont un sens', () => {
    let n = 0, miss = 0
    for (const i of baseItems) {
      const sb = blocksFor(i.id)
      if (!sb) continue
      const fr = blocksFr(i.id, i.jp, sb.blocks)
      sb.blocks.forEach((b, k) => { if (/[一-鿿]/.test(b.jp)) { n++; if (!fr[k]) miss++ } })
    }
    expect(n).toBeGreaterThan(1000)
    expect(miss / n).toBeLessThan(0.02)
  })
  it('carte à trous en kana : un sens par mot, rien si la lecture ne colle pas', () => {
    expect(tokensFr('s181', ['ここ', 'で', 'たべます'])).toEqual(['ici', '', 'manger'])
    expect(tokensFr('s181', ['そこ', 'で'])).toEqual(['', ''])
    expect(tokensFr('inconnue', ['やま', 'に', 'のぼりました'], '山に登りました。')).toEqual(['montagne', '', 'grimper'])
  })
})

describe('v1.49 — des sens qui ne trompent pas', () => {
  const g = (id: string) => { const i = baseItems.find((x) => x.id === id)!; return blocksFr(id, i.jp, blocksFor(id)!.blocks) }
  it('samedi ne dit pas « soleil », お願い se dit « s’il vous plaît »', () => {
    expect(pieceFr('土曜日は')).toBe('samedi')
    expect(pieceFr('水をお願い')).toContain("s'il vous plaît")
    expect(pieceFr('一つ')).toBe('1')
    expect(pieceFr('それから、')).toBe('ensuite')
    expect(g('s167')[1]).toBe('quoi')
  })
})
