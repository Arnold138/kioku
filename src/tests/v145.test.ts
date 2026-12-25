import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import app from '../App.tsx?raw'
import home from '../components/Home.tsx?raw'
import modeSheet from '../components/ModeSheet.tsx?raw'

describe('v1.45 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[5-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.45 — barre du bas en icônes seules', () => {
  const nav = app.slice(app.indexOf('<nav className="tabbar">'), app.indexOf('</nav>'))
  it("plus de texte sous les icônes, le nom reste pour VoiceOver", () => {
    expect(nav).not.toMatch(/\{t\.label\}\s*\n/)
    expect(nav).toContain('aria-label={t.label}')
  })
  it("l'onglet Révision est un livre", () => {
    expect(app).toContain("{ id: 'home', label: 'Révision', icon: Icon.book }")
  })
  it('la pastille des cartes à revoir reste', () => {
    expect(nav).toContain('className="dot tnum"')
  })
})

// v1.48 : les deux boutons de l'accueil sont remplacés par « Parler avec Sora » puis Réviser (voir v148.test.ts)
describe('v1.45 — Apprendre dans le menu de Réviser', () => {
  it('Apprendre est proposé quand on touche Réviser', () => {
    expect(modeSheet).toContain('title="Apprendre"')
    expect(home).toContain('onLearn=')
  })
})
