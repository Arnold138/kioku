// @ts-expect-error : pas de types Node dans le projet, et « ?raw » rend un texte vide pour le CSS
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import homeSrc from '../components/Home.tsx?raw'
import voices from '../../public/ja2/index.json'
import { APP_VERSION, useStore } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { alsoOn, drawSigns, SIGN_N, signActs, signEases, signEntries, SIGNS, SPOTS } from '../lib/signs'
import { eases } from '../lib/station'
import { GAMES } from '../components/ModeSheet'

const css: string = readFileSync('src/styles.css', 'utf8')

describe('v1.68 — Les panneaux', () => {
  it('24 panneaux, 6 par endroit, avec lecture en kana et le morceau à retenir', () => {
    expect(SIGNS).toHaveLength(24)
    expect(new Set(SIGNS.map((s) => s.jp)).size).toBe(24)
    for (const p of SPOTS) expect(SIGNS.filter((s) => s.p === p.id)).toHaveLength(6)
    for (const s of SIGNS) {
      expect(s.kana).toMatch(/^[\u3041-\u3096]+$/)
      expect([s.jp, s.jp.includes(s.key)]).toEqual([s.jp, true])
      expect(new Set(s.acts).size).toBe(3)
      expect([s.look, css.includes(`.pn-sign.${s.look} `)]).toEqual([s.look, true])
      // la situation ne donne pas la réponse
      expect(s.ctx.toLowerCase()).not.toContain(s.fr.toLowerCase())
    }
  })
  it('chaque panneau a sa voix', () => {
    const have = new Set(voices as string[])
    for (const s of SIGNS) expect([s.jp, have.has(frKey(s.kana))]).toEqual([s.jp, true])
  })
  it('le même morceau est montré sur d’autres panneaux, jamais sur lui-même', () => {
    const occupied = SIGNS.find((s) => s.jp === '使用中')!
    expect(alsoOn(occupied).map((s) => s.jp)).toEqual(['営業中', '準備中'])
    for (const s of SIGNS) { expect(alsoOn(s)).not.toContain(s); expect(alsoOn(s).length).toBeLessThanOrEqual(2) }
  })
  it('une partie : deux par endroit, moins pour ce qui est acquis', () => {
    for (let i = 0; i < 50; i++) {
      const g = drawSigns(signEases({}))
      expect(new Set(g).size).toBe(SIGN_N)
      for (const p of SPOTS) expect(g.filter((s) => s.p === p.id)).toHaveLength(2)
    }
    const g = drawSigns(signEases({ 'pn:porte:1': 505, 'pn:manger:1': 505 }))
    expect(SPOTS.map((p) => g.filter((s) => s.p === p.id).length)).toEqual([1, 1, 3, 3])
    expect(signActs(SIGNS[0]).filter((a) => a.ok).map((a) => a.t)).toEqual([SIGNS[0].acts[0]])
  })
  it('dans Jeux, chargé seulement à l’ouverture', () => {
    // v1.70 : deux jeux ajoutés en haut, ceux-ci gardent leur ordre
    expect(GAMES.map((g) => g.title).slice(-5)).toEqual(['Les annonces', 'Les panneaux', 'La commande', 'À la caisse', 'Le vrai parlé'])
    expect(homeSrc).toContain("lazy(() => import('./SignGame')")
    expect(homeSrc).toMatch(/PLAY[^\n]*\bsigns: SignGame/)
    expect(storeSrc).not.toMatch(/panneaux\.json|from '\.\/(signs|rounds)'/)
  })
})

describe('v1.68 — sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('une partie finie : historique à part, cartes et annonces intactes', () => {
    const { cards } = useStore.getState().state
    useStore.getState().recordGame(signEntries([{ p: 'porte', ok: true }, { p: 'porte', ok: false }, { p: 'stop', ok: true }], 7), 4, 50)
    const s = useStore.getState().state
    expect(s.cards).toEqual(cards)
    expect(s.ach).toMatchObject({ 'pn:porte:7': 102, 'pn:stop:7': 101 })
    expect(Object.values(eases(s.ach)).every((e) => e === 'new')).toBe(true)
  })
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP68)) safeSet(LS_BACKUP68, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP68\) \?\? /)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(Object.values(signEases(old.ach)).every((e) => e === 'new')).toBe(true)
    const phone = sanitize({ ...old, ach: { 'pn:porte:5': 505, 'an:quai:5': 505 } }), pc = { ...old, ach: { 'pn:stop:6': 505 } }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) {
      expect(signEases(m.ach)).toMatchObject({ porte: 'known', stop: 'known', lieux: 'new' })
      expect(eases(m.ach).quai).toBe('known')
    }
  })
})
