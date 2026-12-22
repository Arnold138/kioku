import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import app from '../App.tsx?raw'

describe('v1.45 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toBe('1.45.0')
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
