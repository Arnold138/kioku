import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { ALL_SCENES, sceneById } from '../lib/kaiwa/scenes'
import { GROUPS } from '../lib/kaiwa/places'
import { TOPIC_GROUPS } from '../lib/kaiwa/topics'
import { newThread } from '../lib/kaiwa/messages'
import { ART, ICONS } from '../components/soraArt'

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (x: unknown) => x }))
vi.stubGlobal('document', { body: {} })
import { loadPrefs, scenesIn, Setup, tileName } from '../components/Kaiwa'

const show = (scene: string, x: object = {}, write = false) => renderToStaticMarkup(createElement(Setup, {
  close() {}, status: null, statusErr: null, left: 9999, scene: sceneById(scene)!, rep: 1, reps: {}, errs: [], pick() {}, setPrefs() {}, nbWords: 3, go() {}, talk() {}, threads: [], prefs: { ...loadPrefs(), write }, ...x,
} as never))

describe('v1.76 — version et sauvegarde', () => {
  it('même version partout, copie de sécurité avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.76'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP76) ?? safeGet(LS_BACKUP75)')
    expect(storeSrc).toContain('!safeGet(LS_BACKUP76)) safeSet(LS_BACKUP76, raw)')
  })
  it('une ancienne sauvegarde passe telle quelle, et la fusion entre deux appareils ne perd rien', () => {
    const a = sanitize({ ...emptyState(), cards: { a: { s: 'review', t: 5 } } })
    const b = sanitize({ ...emptyState(), cards: { b: { s: 'review', t: 9 } } })
    expect(Object.keys(a).sort()).toEqual(Object.keys(emptyState()).sort())
    expect(Object.keys(mergeStates(a, b).cards).sort()).toEqual(Object.keys({ ...a.cards, ...b.cards }).sort())
    expect(mergeStates(a, b).v).toBe(1)
  })
})

describe('v1.76 — aucun thème perdu', () => {
  const all = (['voyage', 'sujets', 'jeux'] as const).flatMap(scenesIn).map((s) => s.id)
  it('chaque thème est rangé une seule fois', () => {
    expect([...all].sort()).toEqual(ALL_SCENES.filter((s) => s.kind !== 'libre').map((s) => s.id).sort())
  })
  it('chaque thème a son icône et un nom court, sans doublon dans une famille', () => {
    for (const id of all) {
      expect(ICONS[id], id).toMatch(/^M[\d\s.,a-zA-Z-]+$/)
      expect(tileName(id).length, id).toBeGreaterThan(1)
      expect(tileName(id).length, id).toBeLessThanOrEqual(20)
    }
    for (const f of ['voyage', 'sujets', 'jeux'] as const) {
      const ids = scenesIn(f).map((s) => s.id)
      expect(new Set(ids.map(tileName)).size).toBe(ids.length)
      expect(new Set(ids.map((i) => ICONS[i])).size).toBe(ids.length)
    }
  })
  it('chaque groupe a son dessin', () => {
    for (const g of [...GROUPS, ...TOPIC_GROUPS]) expect(ART[g.id]?.[1], g.id).toContain('<path')
  })
})

describe("v1.76 — l'écran Sora", () => {
  it('« Discussion libre » reste au-dessus, puis les trois boutons, puis les dessins', () => {
    for (const write of [false, true]) {
      const html = show('resto-kyoto', {}, write)
      const at = ['<b>Discussion libre</b>', 'Carnet', '>Voyage<', '>Discuter<', '>Jouer<', 'Manger et boire'].map((t) => html.indexOf(t))
      expect(at[0]).toBeGreaterThan(0)
      expect(at).toEqual([...at].sort((a, b) => a - b))
      expect(html.match(/class="sp-card"/g)).toHaveLength(GROUPS.length)
    }
  })
  it("s'ouvre sur la famille du dernier thème", () => {
    expect(show('ma-ville')).toContain('Souvenirs et envies')
    expect(show('debat')).toContain('Mensonge')
    expect(show('libre')).toContain('Se déplacer')
  })
  it('une conversation écrite en cours se voit, seulement en Messages', () => {
    const t = { ...newThread({ id: 't', scene: 'ramen', played: 0, jlpt: 'N5', level: 2, now: 1 }), lines: [{ id: 1, who: 'sora' as const, text: 'いらっしゃいませ！', at: 1 }] }
    expect(show('libre', { threads: [t] }, true)).toContain('aria-label="Manger et boire, conversation en cours"')
    expect(show('libre', { threads: [t] }, true)).toContain('aria-label="Voyage, conversation en cours"')
    expect(show('libre', { threads: [t] })).not.toContain('conversation en cours')
  })
  it('les particules à travailler restent affichées', () => {
    expect(show('debat', { errs: ['は', 'を'] })).toContain('は · を')
  })
})

describe('v1.76 — le bouton « Tes notes »', () => {
  it('une note en attente se voit sans ouvrir la feuille', () => {
    expect(show('libre', { sessions: [{ d: 2, scene: 'ramen', title: 'x' }], waitNotes: [2] })).toContain('1 en attente</small>')
    expect(show('libre')).not.toContain('Tes notes')
  })
})
