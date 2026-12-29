import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION, useStore } from '../lib/store'
import { DEFAULT_SETTINGS, emptyState, mergeStates, sanitize } from '../lib/state'
import { autoWordAid } from '../lib/aid'
import { formatReadAid, parseReadAid, parseWordAid } from '../lib/readaid'
import { baseItems } from '../lib/deck'

const kanji = baseItems.find((i) => i.kind === 'word' && i.kana !== i.jp)!
const kana = baseItems.find((i) => i.kind === 'word' && i.kana === i.jp)!
const aid = (k: boolean, r: boolean) => ({ kana: k, ro: r, fr: false })

describe('v1.69 — cases sur les cartes de mots', () => {
  it('jamais touché : la même aide automatique qu’avant', () => {
    expect(autoWordAid(kanji, 'full', 'always', false)).toEqual(aid(true, true))
    expect(autoWordAid(kanji, 'full', 'always', true)).toEqual(aid(true, false)) // 2 réussites (v1.21)
    expect(autoWordAid(kanji, 'kana', 'always', false)).toEqual(aid(true, false))
    expect(autoWordAid(kanji, 'none', 'always', false)).toEqual(aid(false, false))
    expect(autoWordAid(kanji, 'full', 'tap', false)).toEqual(aid(false, false))
    expect(autoWordAid(kanji, 'full', 'never', false)).toEqual(aid(false, false))
    expect(parseWordAid(undefined, aid(true, false))).toEqual(aid(true, false))
  })
  it('une case touchée décide pour tous les mots, « rien » compris', () => {
    for (const auto of [aid(true, true), aid(false, false)]) {
      expect(parseWordAid('', auto)).toEqual(aid(false, false))
      expect(parseWordAid('k', auto)).toEqual(aid(true, false))
      expect(parseWordAid('kr', auto)).toEqual(aid(true, true))
    }
  })
  it('décocher le rōmaji sur un mot en kana ne cache pas les kana des autres mots', () => {
    const now = autoWordAid(kana, 'none', 'always', false)
    expect(formatReadAid({ ...now, ro: false })).toBe('k')
  })
})

describe('v1.69 — sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('le choix des mots ne touche ni les phrases ni les cartes', () => {
    useStore.getState().updateSettings({ readAid: 'k' })
    const { cards } = useStore.getState().state
    useStore.getState().updateSettings({ wordAid: '' })
    const s = useStore.getState().state
    expect(parseReadAid(s.settings.readAid)).toEqual(aid(true, false))
    expect(s.settings.wordAid).toBe('')
    expect(s.cards).toEqual(cards)
  })
  it('version, copie, ancienne sauvegarde et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP69)) safeSet(LS_BACKUP69, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP69\) \?\? /)
    expect(DEFAULT_SETTINGS.wordAid).toBeUndefined()
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(old.settings.wordAid).toBeUndefined()
    const a = sanitize({ ...old, settings: { ...old.settings, wordAid: '', _t: 20 } })
    const b = { ...old, settings: { ...old.settings, _t: 10 } }
    expect(mergeStates(a, b).settings.wordAid).toBe('')
    expect(mergeStates(b, a).settings.wordAid).toBe('')
  })
})
