import { describe, expect, it } from 'vitest'
import { dayNumber, newCard } from '../lib/scheduler'
import { DEFAULT_SETTINGS, emptyState, mergeStates, type AppState } from '../lib/state'
import { baseItems, FIRST_V132 } from '../lib/deck'
import { ALL, buildQueue, withPriority } from '../lib/queue'
import { gapPuzzle, particleSwaps, setBlocksData, blocksFor } from '../lib/blocks'
import { APP_VERSION } from '../lib/store'
import sentences from '../data/sentences.json'
import blocks from '../data/blocks.json'
import gloss from '../data/gloss.json'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 14, 8)
const byId = new Map(baseItems.map((i) => [i.id, i]))
/** les mots tirés des vidéos (ordre < 1) restent en tête, comme depuis la v1.14 */
const notVideoWord = (i: { kind: string; order: number }) => !(i.kind === 'word' && i.order < 1)
const raw = sentences as Array<{ id: number; jp: string; kana: string; fr: string; lvl: string; theme: string; g?: string }>
const added = raw.filter((s) => s.id >= FIRST_V132)

describe('v1.32 — 300 nouvelles phrases', () => {
  it('100 par niveau (N5, N4, N3), sans doublon, avec un point clé', () => {
    expect(added.filter((s) => s.id < 609).length).toBe(300) // v1.34 : +100 phrases à partir du n° 609
    for (const l of ['N5', 'N4', 'N3']) expect(added.filter((s) => s.id < 609 && s.lvl === l).length).toBe(100)
    const oldJp = new Set(raw.filter((s) => s.id < FIRST_V132).map((s) => s.jp))
    expect(added.some((s) => oldJp.has(s.jp))).toBe(false)
    expect(new Set(added.map((s) => s.jp)).size).toBe(added.length)
    expect(new Set(raw.map((s) => s.id)).size).toBe(raw.length)
    expect(added.every((s) => s.g && s.g.length > 5 && s.fr && s.kana)).toBe(true)
  })
  it('les anciennes phrases ne changent pas de numéro ni de point clé', () => {
    const old = raw.filter((s) => s.id < FIRST_V132)
    expect(old.length).toBe(308)
    expect(old.every((s) => !s.g)).toBe(true)
  })
  it('chaque nouvelle phrase a ses blocs et ses mots à toucher, lus comme les kana de la phrase', () => {
    const B = blocks as Record<string, { b: string[][] }>
    const G = gloss as Record<string, string[][]>
    for (const s of added) {
      const k = `s${s.id}`
      expect(B[k]?.b.length).toBeGreaterThan(0)
      expect(B[k].b.map((b) => b[1]).join('')).toBe(s.kana.replace(/ /g, ''))
      expect(G[k].map((w) => w[1]).join('')).toBe(s.kana.replace(/ /g, ''))
    }
  })
  it('l’item porte le point clé et la priorité (1 = N5, 2 = N4, 3 = N3)', () => {
    const a = byId.get(`s${FIRST_V132}`)!
    expect(a.gram).toBeTruthy()
    expect(a.prio).toBe(1)
    expect(baseItems.filter((i) => i.prio === 3).length).toBeGreaterThanOrEqual(100)
    expect(byId.get('s159')!.prio).toBeUndefined()
  })
})

describe('v1.32 — les nouvelles phrases passent en priorité', () => {
  const st = (): AppState => ({ ...emptyState(), settings: { ...DEFAULT_SETTINGS, newPerDay: 10 } })
  it('nouvelles cartes du jour = d’abord des phrases N5 prioritaires (après les mots des vidéos)', () => {
    const q = buildQueue(st(), baseItems, ALL, NOW)
    const f = q.fresh.map((k) => byId.get(k.slice(0, k.lastIndexOf(':')))!).filter(notVideoWord)
    expect(f.length).toBeGreaterThan(0)
    expect(f.every((i) => i.prio === 1)).toBe(true)
  })
  it('N5 terminées → N4, puis N3 ; ensuite le mélange habituel revient', () => {
    const s = st()
    const t = NOW - 86_400_000
    for (const it of baseItems.filter((i) => i.prio === 1)) s.cards[`${it.id}:r`] = { ...newCard(t), s: 'review', i: 3, d: dayNumber(NOW) + 3, r: 1, t }
    const f = buildQueue(s, baseItems, ALL, NOW).fresh.map((k) => byId.get(k.slice(0, k.lastIndexOf(':')))!).filter(notVideoWord)
    expect(f.length).toBeGreaterThan(0)
    expect(f.every((i) => i.prio === 2)).toBe(true)
    const w = baseItems.filter((i) => i.kind === 'word' && i.order >= 1).slice(0, 3)
    const p = baseItems.filter((i) => i.prio === 3).slice(0, 2)
    const plain = baseItems.filter((i) => i.kind === 'sentence' && !i.prio && i.deck === 'phrases').slice(0, 3)
    const mix = withPriority(w, [...plain, ...p], 6)
    expect(mix.slice(0, 2).every((i) => i.prio === 3)).toBe(true)
    expect(mix.slice(2).some((i) => i.kind === 'word')).toBe(true)
  })
  it('« Mots » seulement : aucune phrase, même prioritaire', () => {
    const q = buildQueue(st(), baseItems, { ...ALL, kind: 'words' }, NOW)
    expect(q.fresh.every((k) => byId.get(k.slice(0, k.lastIndexOf(':')))!.kind === 'word')).toBe(true)
  })
})

describe('v1.32 — pièges sur les particules', () => {
  it('le même mot avec une autre particule', () => {
    const sw = particleSwaps({ jp: '駅で', kana: 'えきで', sp: 'えき で' })
    expect(sw.map((b) => b.jp)).toEqual(['駅に', '駅を', '駅から'])
    expect(sw[0].kana).toBe('えきに')
    expect(sw[0].sp).toBe('えき に')
    // ponctuation gardée, より ≠ ほど, に ≠ へ, が ≠ は
    expect(particleSwaps({ jp: '大阪より、', kana: 'おおさかより', sp: 'おおさか より' }).map((b) => b.jp)).toEqual(['大阪から、', '大阪まで、'])
    expect(particleSwaps({ jp: '鍵がない。', kana: 'かぎがない', sp: 'かぎ が ない' }).map((b) => b.jp)).toEqual(['鍵をない。', '鍵にない。'])
    expect(particleSwaps({ jp: '駅に', kana: 'えきに', sp: 'えき に' }).some((b) => b.jp === '駅へ')).toBe(false)
  })
  it('pas de piège quand la fin n’est pas une particule détachée', () => {
    expect(particleSwaps({ jp: 'こんにちは', kana: 'こんにちは' })).toEqual([])
    expect(particleSwaps({ jp: '大丈夫です。', kana: 'だいじょうぶです', sp: 'だいじょうぶ です' })).toEqual([])
  })
  it('phrase à trous : les pièges de particule sont proposés', () => {
    setBlocksData(blocks as never)
    const sb = blocksFor('s181')! // ここで / 食べます。
    let seen = false
    for (let seed = 0; seed < 4; seed++) {
      const pz = gapPuzzle(sb, seed, [])
      if (sb.blocks[pz.gaps[0]].jp === 'ここで') {
        seen = true
        const bad = pz.choices.filter((c) => !c.ok).map((c) => c.jp)
        expect(bad.filter((j) => j.startsWith('ここ')).length).toBe(2)
      }
      expect(pz.choices.filter((c) => c.ok).length).toBe(pz.gaps.length)
    }
    expect(seen).toBe(true)
  })
})

describe('v1.32 — compatibilité', () => {
  it('version identique partout', () => {
    expect(pkg.version).toBe(APP_VERSION)
    expect(pkg.version).toBe(APP_VERSION)
  })
  it('une ancienne sauvegarde garde ses cartes et la synchro garde la carte la plus récente', () => {
    const a = emptyState()
    const b = emptyState()
    const t = NOW - 3 * 86_400_000
    a.cards['s159:r'] = { ...newCard(t), s: 'review', i: 7, d: dayNumber(NOW) + 4, r: 3, t }
    b.cards['s159:r'] = { ...newCard(t), s: 'review', i: 9, d: dayNumber(NOW) + 9, r: 4, t: t + 1000 }
    b.cards[`s${FIRST_V132}:r`] = { ...newCard(NOW), s: 'review', i: 3, d: dayNumber(NOW) + 3, r: 1, t: NOW }
    const m = mergeStates(a, b)
    expect(m.cards['s159:r'].i).toBe(9)
    expect(m.cards[`s${FIRST_V132}:r`]).toBeTruthy()
  })
})
