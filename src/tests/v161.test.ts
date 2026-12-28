import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { baseItems } from '../lib/deck'
import { newCard, type CardState } from '../lib/scheduler'
import { emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { digest, type TalkDigest } from '../lib/talks'
import { barOf, soraTrophies } from '../lib/kaiwa/estimate'
import { FORMS, formsIn } from '../lib/kaiwa/forms'
import { acquired, missing, nextForm, oralLevel } from '../lib/kaiwa/oralLevel'
import type { Jlpt } from '../lib/kaiwa/level'
import type { SessionLog } from '../lib/kaiwa/memory'
import { LevelCard, LevelSheet } from '../components/Kaiwa'
import type { Snapshot } from '../lib/kaiwa/session'

const seance = (d: number, n: number, scene = 'libre', j: Jlpt = 'N4'): SessionLog => ({ d, scene, sec: 200, turns: 8, errors: 0, goals: 1, level: 3, mode: 'fluide', j, ev: { j, s: [], n, good: 'g', work: 'w' } })
const DAY = 86_400_000
const seen = (id: string, at: number, own: string[], ...f: string[]): TalkDigest => ({ id, at, sec: 200, turns: 8, words: own, own, f })
const talk = (id: string, ...f: string[]) => seen(id, 1, [], ...f)
/** une conversation par jour, notée, avec ses propres mots */
const days = (n: number, own: (i: number) => string[], f: string[] = [], scenes = 15) => ({
  s: Array.from({ length: n }, (_, i) => seance(i * DAY + 200_000, 16, `s${i % scenes}`)),
  t: Array.from({ length: n }, (_, i) => seen(`t${i}`, i * DAY, own(i), ...f)),
})
const wordsOf = (j: Jlpt) => baseItems.filter((it) => it.kind === 'word' && it.lvl === j)
const know = (n: number, j: Jlpt = 'N4'): AppState => {
  const card = (): CardState => ({ ...newCard(), s: 'review', i: 14 })
  return { ...emptyState(), cards: Object.fromEntries(wordsOf(j).slice(0, n).map((it) => [`${it.id}:r`, card()])) }
}
/** la situation qui affichait « N4 · 100 % » : 5 bonnes notes dans 3 thèmes */
const five = ['libre', 'debat', 'libre', 'libre', 'ma-ville'].map((s, i) => seance(i * DAY + 200_000, 16, s))
const n4 = wordsOf('N4').map((it) => it.id)
const five5 = five.map((_, i) => seen(`t${i}`, i * DAY, n4.slice(i * 4, i * 4 + 4)))

describe('v1.61 — un pourcentage juste', () => {
  it('5 bonnes conversations ne font plus 100 %', () => {
    expect(barOf(five, 'N4').pct).toBe(100) // l'ancienne règle, gardée pour les trophées
    const l = oralLevel(know(90), baseItems, five, five5, 'N4')!
    expect(l.words.known).toBe(90)
    expect(l.said).toBe(20)
    expect(l.talks).toEqual({ good: 5, scenes: 3 })
    expect(l.pct).toBeLessThan(15)
    expect(acquired(l)).toBe(false)
  })
  it('100 % seulement quand tout y est : mots connus, 200 mots dits, tournures, 50 conversations sur 15 thèmes', () => {
    const all = FORMS.filter((x) => x.j === 'N4').map((x) => x.id)
    const { s, t } = days(50, (i) => n4.slice(i * 4, i * 4 + 4), all)
    expect(oralLevel(know(n4.length), baseItems, s, t, 'N4')!.pct).toBe(100)
    expect(oralLevel(know(n4.length - 1), baseItems, s, t, 'N4')!.pct).toBe(99)
    expect(oralLevel(know(n4.length), baseItems, s.slice(0, 49), t, 'N4')!.pct).toBe(99)
  })
  it('50 bonnes conversations où il dit toujours la même chose ne comptent presque pas', () => {
    const { s, t } = days(50, () => n4.slice(0, 10), ['N4:omou'])
    const l = oralLevel(know(90), baseItems, s, t, 'N4')!
    expect(l.said).toBe(10)
    expect(l.talks.good).toBe(3) // la première, puis tant que la tournure n'est pas acquise
    expect(l.pct).toBeLessThan(10)
  })
  it('une bonne conversation en N4 compte aussi pour le N5, pas l\'inverse', () => {
    expect(oralLevel(emptyState(), baseItems, five, five5, 'N5')!.talks.good).toBe(5)
    expect(oralLevel(emptyState(), baseItems, five, five5, 'N3')!.talks.good).toBe(0)
  })
  it('conversations pas encore lues, ou lues par une ancienne version : aucun chiffre', () => {
    const { f: _f, own: _o, ...old } = talk('a')
    expect(oralLevel(know(90), baseItems, five, null, 'N4')).toBeNull()
    expect(oralLevel(know(90), baseItems, five, [], 'N4')).toBeNull()
    expect(oralLevel(know(90), baseItems, five, [old, talk('b')], 'N4')).toBeNull()
    expect(oralLevel(emptyState(), baseItems, [], [], 'N5')!.pct).toBe(0)
  })
  it('dit ce qui rapporte le plus, et la prochaine tournure à essayer', () => {
    const l = oralLevel(know(90), baseItems, five, [talk('a', 'N4:nagara')], 'N4')!
    expect(missing(l)).toBe('forms')
    expect(nextForm(l)!.id).toBe('N4:nagara')
    expect(missing(oralLevel(emptyState(), baseItems, five, [talk('a', 'N4:nagara')], 'N4')!)).toBe('words')
    expect(nextForm(oralLevel(emptyState(), baseItems, [], [talk('a', 'N4:omou'), talk('b', 'N4:omou'), talk('c', 'N4:omou')], 'N4')!)!.id).toBe('N4:tara')
  })
  it('les trophées déjà gagnés ne changent pas', () => { expect(soraTrophies(five)).toContain('soN4') })
})

describe('v1.61 — les tournures sorties tout seul', () => {
  const log = (...l: string[]) => formsIn(['# Discussion libre', ...l].join('\n'))
  it('sa phrase compte, avec les espaces de la transcription', () => {
    expect(log('S: 犬と猫、どちらが好きですか？', 'A: 猫 は かわいい と 思い ます。')).toContain('N4:omou')
    expect(log('S: 毎日何をしますか？', 'A: 音楽を聞きながら走ります。')).toContain('N4:nagara')
  })
  it('répéter Sora, lire une idée ou redire une correction ne compte pas', () => {
    expect(log('S: 音楽を聞きながら走ります。', 'A: 音楽を聞きながら走ります。')).not.toContain('N4:nagara')
    expect(log('S: 何をしますか？', 'A: 音楽を聞きながら走ります。', 'idées montrées : はい。 / 音楽を聞きながら、走ります。')).not.toContain('N4:nagara')
    expect(log('S(fr): Redis cette phrase.', 'A: 音楽を聞きながら走ります。')).not.toContain('N4:nagara')
    expect(log('S: 何をしますか？', 'A: 音楽を聞きながら走ります。', '! conjugaison ながら : 音楽を聞いてながら走ります → 音楽を聞きながら走ります (base)')).not.toContain('N4:nagara')
  })
  it('sa phrase corrigée : la tournure compte si la correction l\'a gardée', () => {
    expect(log('A: 山が登りたいです。', '! particule を : 山が登りたいです → 山に登りたいです (に)')).toContain('N5:tai')
    expect(log('A: 昨日は公園に行きます。', 'A: 明日は海に行きました。', '! conjugaison passé : 明日は海に行きました → 明日は海に行きます (futur)')).not.toContain('N5:mashita')
  })
  it('la même construction avec un mot de Sora reste à lui', () => {
    expect(log('S: ラーメンは美味しいですね。', 'A: 美味しいですから。')).toContain('N5:kara')
  })
  it('pas de faux amis', () => {
    const has = (t: string, id: string) => FORMS.find((x) => x.id === id)!.re.test(t)
    for (const [t, id] of [['そして、行きます', 'N5:te'], ['たくさんの、例えば、あります', 'N4:ba'], ['とっても楽しいです', 'N3:temo'], ['素晴らしいです', 'N3:rashii'], ['水が飲みたいです', 'N3:mitai'], ['さようなら', 'N4:ba'], ['分かった', 'N5:katta'], ['8時すぎです', 'N4:sugiru'], ['食べてもいいです', 'N3:temo']]) expect(has(t, id), t).toBe(false)
    for (const [t, id] of [['時間があれば行きます', 'N4:ba'], ['雨なら行きません', 'N4:ba'], ['日本に行ったことがあります', 'N4:takoto'], ['雨が降ったら帰ります', 'N4:tara'], ['食べすぎました', 'N4:sugiru'], ['寒かったです', 'N5:katta'], ['日本語が話せます', 'N4:kanou'], ['行かなければなりません', 'N4:nakereba'], ['読んだり書いたりします', 'N4:tari'], ['食べてみたいです', 'N4:temiru'], ['雨みたいです', 'N3:mitai'], ['高くても買います', 'N3:temo']]) expect(has(t, id), t).toBe(true)
  })
  it('chaque tournure a un nom unique et la conversation résumée les garde', () => {
    expect(new Set(FORMS.map((x) => x.id)).size).toBe(FORMS.length)
    expect(digest({ id: 'x', started_at: '2026-12-28T10:00:00Z', sec: 60, txt: 'A: 猫はかわいいと思います。' }, baseItems).f).toEqual(['N4:omou'])
    const d = digest({ id: 'x', started_at: '2026-12-28T10:00:00Z', sec: 60, txt: 'S: お茶を飲みますか？\nA: 昨日は図書館で勉強しました。\nA: お茶を飲みます。' }, baseItems)
    const jp = (ids: string[]) => ids.map((id) => baseItems.find((it) => it.id === id)!.jp)
    expect(jp(d.own!)).toContain('図書館')
    expect(jp(d.words)).toContain('飲む')
    expect(jp(d.own!)).not.toContain('飲む') // redit après Sora
  })
})

describe('v1.61 — à l\'écran', () => {
  const card = (level: ReturnType<typeof oralLevel>, was: ReturnType<typeof oralLevel>) =>
    renderToStaticMarkup(h(LevelCard, { snap: { jlpt: 'N4' } as Snapshot, sessions: five, level, was, ended: { d: five[4].d, counted: true, pending: false }, jlpt: 'N4', setJlpt: () => {} }))
  const st = know(90)
  it('après une conversation : le nouveau pourcentage, la tournure gagnée, la prochaine, et pas de passage au N3', () => {
    const was = oralLevel(st, baseItems, five.slice(0, 4), [talk('a')], 'N4')
    const now = oralLevel(st, baseItems, five, [talk('a'), talk('b', 'N4:nagara')], 'N4')
    const html = card(now, was)
    expect(html).toContain(`N4 · ${now!.pct} %`)
    expect(html).toContain('Sorti tout seul')
    expect(html).toContain('〜ながら')
    expect(html).not.toContain('N3')
    const stale = (n: number) => oralLevel(st, baseItems, five.slice(0, n), five.slice(0, n).map((_, i) => seen(`t${i}`, i * DAY, n4.slice(0, 5))), 'N4')
    expect(card(stale(5), stale(4))).toContain('surtout redit') // les mêmes 5 mots que les fois d'avant
    expect(card(oralLevel(st, baseItems, five, five5, 'N4'), oralLevel(st, baseItems, five.slice(0, 4), five5.slice(0, 4), 'N4'))).not.toContain('surtout redit')
  })
  it('conversations pas encore lues : la note seule, sans pourcentage', () => { expect(card(null, null)).not.toContain(' %') })
  it('la feuille du niveau : les trois parties et les 20 tournures', () => {
    const html = renderToStaticMarkup(h(LevelSheet, { start: 'N4', levelOf: (j) => oralLevel(st, baseItems, five, [talk('a', 'N4:omou')], j) }))
    expect(html).toContain('90 sur 643')
    expect(html).toContain('1 sur 50')
    expect(html.match(/<li>/g)).toHaveLength(20)
  })
})

describe('v1.61 — la copie sur l\'appareil', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('../lib/sync'); vi.resetModules() })
  let kept: Record<string, unknown> = {}
  beforeEach(() => {
    kept = {}
    const store = { get: (k: string) => ({ result: structuredClone(kept[k]) }), put: (v: unknown, k: string) => { kept[k] = structuredClone(v); return {} } }
    vi.stubGlobal('indexedDB', { open: () => {
      const req: Record<string, unknown> = { result: { close: () => {}, transaction: () => { const t: Record<string, () => void> & { objectStore?: unknown } = {}; Object.assign(t, { objectStore: () => store }); setTimeout(() => t.oncomplete?.()); return t } } }
      setTimeout(() => (req.onsuccess as () => void)())
      return req
    } })
  })
  it('une copie faite avant la v1.61 : toutes les conversations sont relues une fois, puis seulement les nouvelles', async () => {
    const asked: string[] = []
    const rows = [{ id: 'a', started_at: '2026-12-01T10:00:00.000Z', sec: 60, txt: 'A: 猫はかわいいと思います。' }, { id: 'b', started_at: '2026-12-27T10:00:00.000Z', sec: 60, txt: 'A: 山が好きです。' }]
    vi.doMock('../lib/sync', () => ({ supabaseClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) },
      from: () => ({ select: () => ({ gte: (_: string, from: string) => { asked.push(from); return { order: () => ({ range: async () => ({ data: rows.filter((r) => r.started_at >= from), error: null }) }) } } }) }),
    }) }))
    vi.resetModules()
    const { refreshTalks } = await import('../lib/talks')
    kept.talks = { uid: 'u', talks: rows.map((r) => ({ id: r.id, at: Date.parse(r.started_at), sec: 60, turns: 1, words: [] })) }
    const first = await refreshTalks([])
    expect(asked[0]).toBe('1970-01-01T00:00:00.000Z')
    expect(first!.map((t) => t.f)).toEqual([['N4:omou'], ['N5:suki']])
    await refreshTalks([])
    expect(asked[1]).toBe('2026-12-25T10:00:00.000Z')
  })
})

describe('v1.61 — sauvegarde', () => {
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP61)) safeSet(LS_BACKUP61, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP61\) \?\? safeGet\(LS_BACKUP60\)/)
    const old = sanitize(JSON.parse(JSON.stringify(know(90))))
    expect(old.v).toBe(1)
    expect(oralLevel(old, baseItems, [], [], 'N4')!.words.known).toBe(90)
    const other = sanitize({ ...emptyState(), cards: Object.fromEntries(wordsOf('N4').slice(80, 100).map((it) => [`${it.id}:r`, { ...newCard(), s: 'review' as const, i: 5 }])) })
    for (const m of [mergeStates(old, other), mergeStates(other, old)]) expect(oralLevel(m, baseItems, [], [], 'N4')!.words.known).toBe(100)
  })
})
