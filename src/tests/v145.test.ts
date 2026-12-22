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

describe('v1.45 — accueil à deux boutons', () => {
  const dock = home.slice(home.indexOf('className="home3-dock"'), home.indexOf('</nav>'))
  it('seulement Sora (à gauche) et Réviser (à droite) au-dessus de la barre, sans texte', () => {
    const sora = dock.indexOf('sora-pearl'), rev = dock.indexOf('dock-review')
    expect(sora).toBeGreaterThan(0)
    expect(rev).toBeGreaterThan(sora)
    expect(dock).toContain('dock-badge')
    expect(dock).not.toContain('Apprendre')
    expect(dock).not.toContain('<span>Sora</span>')
    expect(dock).not.toContain('<span>Réviser</span>')
  })
  it('Apprendre est proposé quand on touche Réviser', () => {
    expect(modeSheet).toContain('title="Apprendre"')
    expect(home).toContain('onLearn=')
  })
})
