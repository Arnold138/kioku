import { createElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import homeSrc from '../components/Home.tsx?raw'
import sheetSrc from '../components/ModeSheet.tsx?raw'
import voices from '../../public/ja2/index.json'
import { APP_VERSION, useStore } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { actsOf, CALL_N, CALLS, callEntries, drawCalls, eases, hallOf, PLACES } from '../lib/station'
import { GamePicker, GAMES } from '../components/ModeSheet'

vi.mock('react-dom', async (load) => ({ ...(await load<typeof import('react-dom')>()), createPortal: (x: unknown) => x }))

describe('v1.66 — Les annonces', () => {
  it('24 annonces, 6 par endroit, écrites en kana, avec le mot à retenir dedans', () => {
    expect(CALLS).toHaveLength(24)
    for (const p of PLACES) expect(CALLS.filter((c) => c.p === p.id)).toHaveLength(6)
    for (const c of CALLS) {
      expect(c.kana).not.toMatch(/[\u4e00-\u9fff]/)
      for (const t of [c.fr, c.key, c.keyFr, ...c.acts]) expect(t.length).toBeGreaterThan(2)
      expect(new Set(c.acts).size).toBe(3)
      // forme du dictionnaire ou forme entendue : le début du mot doit s'entendre
      expect([c.key, c.kana.replace(/\s/g, '').includes(c.key.replace(/\s/g, '').slice(0, 4))]).toEqual([c.key, true])
    }
    expect(new Set(CALLS.map((c) => c.kana)).size).toBe(24)
  })
  it('chaque annonce a ses deux sons : la gare, et sans le bruit', () => {
    const have = new Set(voices as string[])
    for (const c of CALLS) for (const t of [c.kana, hallOf(c)]) expect([t, have.has(frKey(t))]).toEqual([t, true])
  })
  it('une partie : deux annonces par endroit, plus pour ce qui n’est pas acquis', () => {
    for (let i = 0; i < 100; i++) {
      const all = drawCalls(eases({}))
      expect(new Set(all).size).toBe(24)
      const g = all.slice(0, CALL_N)
      for (const p of PLACES) expect(g.filter((c) => c.p === p.id)).toHaveLength(2)
    }
    const g = drawCalls(eases({ 'an:quai:1': 505, 'an:bord:1': 505 })).slice(0, CALL_N)
    expect(PLACES.map((p) => g.filter((c) => c.p === p.id).length)).toEqual([1, 1, 3, 3])
  })
  it('une seule bonne réaction, mélangée', () => {
    const c = CALLS[0]
    const first = new Set(Array.from({ length: 60 }, () => actsOf(c)[0].t))
    expect(first.size).toBe(3)
    expect(actsOf(c).filter((a) => a.ok).map((a) => a.t)).toEqual([c.acts[0]])
  })
  it('acquis à 4 sur 5', () => {
    expect(eases({ 'an:souci:1': 405 }).souci).toBe('known')
    expect(eases({ 'an:souci:1': 305 }).souci).toBe('soon')
    expect(eases({}).souci).toBe('new')
  })
})

describe('v1.66 — Jeux', () => {
  it('les quatre jeux sont là, et chacun s’ouvre', () => {
    vi.stubGlobal('document', { body: {} })
    const h = renderToStaticMarkup(createElement(GamePicker, { onBack: () => {}, onPick: () => {} }))
    vi.unstubAllGlobals()
    for (const t of ['Les annonces', 'La commande', 'À la caisse', 'Le vrai parlé']) expect(h).toContain(`<b>${t}</b>`)
    for (const g of GAMES) expect(homeSrc).toMatch(new RegExp(`PLAY[^\\n]*\\b${g.id}: `))
  })
  it('ne pèse pas sur le démarrage', () => {
    expect(storeSrc).not.toContain('annonces.json')
    expect(homeSrc).toContain("lazy(() => import('./StationGame')")
    expect(homeSrc + sheetSrc).not.toMatch(/from '(\.\.\/lib|\.)\/(station|StationGame|order|OrderGame|Till|Spoken)'/)
  })
})

describe('v1.66 — sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('une partie finie : historique, sans toucher aux cartes', () => {
    const { cards } = useStore.getState().state
    useStore.getState().recordGame(callEntries([{ p: 'quai', ok: true }, { p: 'quai', ok: false }, { p: 'souci', ok: true }], 7), 4, 50)
    const s = useStore.getState().state
    expect(s.cards).toEqual(cards)
    expect(s.ach).toMatchObject({ 'an:quai:7': 102, 'an:souci:7': 101 })
  })
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP66)) safeSet(LS_BACKUP66, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP66\) \?\? safeGet\(LS_BACKUP65\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(Object.values(eases(old.ach)).every((e) => e === 'new')).toBe(true)
    const phone = sanitize({ ...old, ach: { 'an:quai:5': 505 } }), pc = { ...old, ach: { 'an:bord:6': 505 } }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) expect(eases(m.ach)).toMatchObject({ quai: 'known', bord: 'known', souci: 'new' })
  })
})
