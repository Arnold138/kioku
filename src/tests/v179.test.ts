import { beforeAll, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import pkg from '../../package.json'
import gloss from '../data/gloss.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { glossLoaded } from '../lib/gloss'
import { compare, localReading, quoted, romajiOf } from '../lib/kaiwa/yomi'
import { katakanaToHiragana } from '../lib/romaji'
import { sceneById } from '../lib/kaiwa/scenes'
import { newThread, type MessageSession, type Msg } from '../lib/kaiwa/messages'

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (x: unknown) => x }))
vi.stubGlobal('document', { body: {} })
import { Messages } from '../components/KaiwaMessages'
import { loadPrefs } from '../components/Kaiwa'

beforeAll(() => glossLoaded)
// sa phrase du 01/01/2027, telle que la dictée l'a écrite, et sa correction
const SAID = 'きょうはろくじにおきました そして あさごはんははじじにをたべました'
const GOOD = '今日は六時に起きました。そして、朝ごはんは八時に食べました。'
const WHY = "Tu as mis deux particules à la suite 「にを」. Avec une heure, il faut に. Astuce : に se met après l'heure."

describe('v1.79 — version et sauvegarde', () => {
  it('même version partout, copie de sécurité avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.79'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP79) ?? safeGet(LS_BACKUP78)')
    expect(storeSrc).toContain('!safeGet(LS_BACKUP79)) safeSet(LS_BACKUP79, raw)')
  })
  it('une ancienne sauvegarde passe telle quelle, et la fusion entre deux appareils ne perd rien', () => {
    const a = sanitize({ ...emptyState(), cards: { a: { s: 'review', t: 5 } } })
    const b = sanitize({ ...emptyState(), cards: { b: { s: 'review', t: 9 } } })
    expect(Object.keys(a).sort()).toEqual(Object.keys(emptyState()).sort())
    expect(Object.keys(mergeStates(a, b).cards).sort()).toEqual(Object.keys({ ...a.cards, ...b.cards }).sort())
  })
})

describe('v1.79 — un rōmaji lisible', () => {
  it('les phrases de sa capture : des espaces, は lu « wa », plus de kanji au milieu', () => {
    expect(romajiOf('起きていますよ。今日は何をしましたか。', 'きていますよきょうは何をしましたか。')).toBe('okite imasu yo. kyou wa nani o shimashita ka.')
    expect(romajiOf('早いですね。朝ごはんは何を食べましたか。')).toBe('hayai desu ne. asa gohan wa nani o tabemashita ka.')
    expect(romajiOf(GOOD)).toBe('kyou wa rokuji ni okimashita. soshite, asa gohan wa hachiji ni tabemashita.')
  })
  it('une phrase écrite seulement en kana est coupée aux bons endroits', () => {
    for (const [jp, ro] of [
      ['がっこうへいきました', 'gakkou e ikimashita'], ['ともだちにあいました', 'tomodachi ni aimashita'], ['ははとはなしました', 'haha to hanashimashita'],
      ['しごとがいそがしかったです', 'shigoto ga isogashikatta desu'], ['きょうはなにをしますか', 'kyou wa nani o shimasu ka'], ['さんにんでえいがをみました', 'sannin de eiga o mimashita'],
    ]) expect(romajiOf(jp), jp).toBe(ro)
  })
  it('la lecture donnée avec la phrase tranche quand un kanji se lit de plusieurs façons', () => {
    expect(localReading('新車です').sure).toBe(false)
    const r = localReading('新車です', 'しんしゃです')
    expect(r.sure).toBe(true)
    expect(r.words.map((w) => w.r).join('')).toBe('しんしゃです')
  })
  it('sur les phrases de Kioku, presque toutes les lectures sont justes', () => {
    const flat = (x: string) => katakanaToHiragana(x).replace(/[^ぁ-ゖ]/g, '')
    const all = Object.values(gloss as unknown as Record<string, string[][]>)
    const ok = all.filter((ws) => flat(localReading(ws.map((w) => w[0]).join('')).words.map((w) => w.r).join('')) === flat(ws.map((w) => w[1] || w[0]).join('')))
    expect(ok.length / all.length).toBeGreaterThan(0.94)
  })
})

describe('v1.79 — voir sa faute', () => {
  const bad = (x: { said: Array<{ r: string; ok: boolean; gap?: boolean }> }) => x.said.filter((w) => !w.ok).map((w) => w.r)
  it('seuls les mots faux sont marqués', () => {
    const c = compare(SAID, GOOD)
    expect(bad(c)).toEqual(['じじ', 'を'])
    expect(bad(compare('昨日、映画が見ました', '昨日、映画を見ました'))).toEqual(['が'])
    expect(bad(compare('きのう すしを たべました', '昨日、寿司を食べました'))).toEqual([])
  })
  it('une particule oubliée laisse un trou à sa place', () => {
    const c = compare('レストラン行きました', 'レストランに行きました')
    expect(bad(c)).toEqual([])
    expect(c.said.find((w) => w.gap)?.s).toBe('行きました')
    expect(c.correct.filter((w) => !w.ok).map((w) => w.s)).toEqual(['に'])
  })
  it('dans une explication, chaque morceau japonais a son rōmaji, même une particule seule', () => {
    expect(quoted('il lui faut を, et 「八時」').filter((x) => x.ro)).toEqual([{ t: 'を', ro: 'o' }, { t: '八時', ro: 'hachiji' }])
    expect(quoted('Rien de japonais ici.')).toEqual([{ t: 'Rien de japonais ici.' }])
  })
  it('un mot illisible reste en japonais, sans faux rōmaji', () => {
    expect(quoted('le mot 「薔薇」')[1]).toEqual({ t: '薔薇', ro: undefined })
  })
})

describe('v1.79 — l’écran', () => {
  const now = Date.now()
  const line: Msg = { id: 2, who: 'me', text: SAID, at: now, fix: { type: 'particule', point: 'を', said: SAID, correct: GOOD, fr: 'x', explain: WHY } }
  const html = (l: Msg, display: 'romaji' | 'kanji' = 'romaji') => renderToStaticMarkup(createElement(Messages, { view: { thread: { ...newThread({ id: 't', scene: 'libre', played: 0, jlpt: 'N5', level: 2, now }), lines: [l] }, typing: false }, session: {} as MessageSession, scene: sceneById('libre')!, prefs: { ...loadPrefs(), display }, setPrefs: () => {}, back: () => {}, end: async () => {} }))
  it('le choix d’écriture et le français sont toujours visibles', () => {
    for (const x of ['Rōmaji', 'Kana', 'Kanji', 'Français']) expect(html(line)).toContain(x)
  })
  it('sous la bulle, « Faute » seulement : l’explication attend qu’il la touche', () => {
    const h = html(line)
    expect(h).toContain('>Faute<')
    expect(h).not.toContain('deux particules')
    expect(h).toContain('<mark class="bad">jiji</mark>')
  })
  it('une petite faute et une phrase à rendre plus naturelle gardent leur nom', () => {
    expect(html({ ...line, fix: { ...line.fix!, light: true } })).toContain('>Petite faute<')
    expect(html({ ...line, fix: { ...line.fix!, type: 'naturel' } })).toContain('>Plus naturel<')
  })
  it('un message de Sora en français donne le rōmaji des mots cités', () => {
    expect(html({ id: 1, who: 'sora', lang: 'fr', text: 'Avec une heure, on met に.', at: now, done: true }, 'kanji')).toContain('ni</b>')
  })
})
