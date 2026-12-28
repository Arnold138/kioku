import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import home from '../components/Home.tsx?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { ModeSheet } from '../components/ModeSheet'

// le panneau est posé dans <body> : ici, on le lit directement
vi.mock('react-dom', async (load) => ({ ...(await load<typeof import('react-dom')>()), createPortal: (x: unknown) => x }))

const nop = () => {}
const show = (all: number, words: number, extra = {}) => {
  vi.stubGlobal('document', { body: {} })
  const html = renderToStaticMarkup(createElement(ModeSheet, { counts: { all, words, sentences: all - words }, onPick: nop, onClose: nop, onQuick: nop, onLearn: nop, onLook: nop, onTill: nop, fresh: 12, situations: {} as never, ...extra }))
  vi.unstubAllGlobals()
  return html
}

describe('v1.62 — Réviser en verre', () => {
  it('les cartes du jour, le temps, Commencer et la séance courte', () => {
    const h = show(24, 18)
    expect(h).toContain('24 cartes')
    expect(h).toContain('environ 10 min')
    expect(h).toContain('Commencer')
    expect(h).toContain('Séance de 2 minutes')
    expect(h).not.toContain('+10 révisions')
  })
  it('« Tout » est choisi au départ ; un choix sans carte est bloqué', () => {
    const h = show(5, 5)
    expect(h).toMatch(/aria-checked="true"[^>]*>Tout/)
    expect(h).toMatch(/disabled=""[^>]*>Phrases/)
  })
  it('les cinq raccourcis restent là, même quand les révisions sont finies', () => {
    for (const h of [show(24, 18), show(0, 0)]) for (const t of ['Apprendre, 12 nouveaux mots', 'Construire des phrases', 'Écouter', 'À la caisse', 'Regarde']) expect(h).toContain(`aria-label="${t}`)
  })
  it('tout est fait : ni Commencer ni 2 min, et +10 révisions seulement s’il en reste', () => {
    const h = show(0, 0)
    expect(h).toContain('Tout est fait')
    expect(h).not.toMatch(/Commencer|2 minutes|\+10 révisions/)
    expect(show(0, 0, { onMore: nop })).toContain('+10 révisions')
  })
  it('l’accueil s’efface derrière le panneau, et seulement à ce moment-là', () => {
    expect(home).toContain("(modeOpen ? ' picking' : '')")
  })
})

describe('v1.62 — version et sauvegarde', () => {
  it('version, copie de sécurité, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP62) ?? safeGet(LS_BACKUP611)')
    const old = sanitize({ ...emptyState(), ach: { 'x:1': 5 } })
    expect(old.v).toBe(1)
    for (const m of [mergeStates(old, emptyState()), mergeStates(emptyState(), old)]) expect(m.ach['x:1']).toBe(5)
  })
})
