import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import home from '../components/Home.tsx?raw'
import library from '../components/Library.tsx?raw'
import modeSheet from '../components/ModeSheet.tsx?raw'

describe('v1.42 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.4[2-9]/)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.42 — accueil façon Apple', () => {
  it('trois cercles en bas : Réviser à gauche, Sora au centre, Apprendre à droite', () => {
    const dock = home.slice(home.indexOf('className="home3-dock"'), home.indexOf('</nav>'))
    const r = dock.indexOf('Réviser'), s = dock.indexOf('sora-pearl'), a = dock.indexOf('Apprendre')
    expect(r).toBeGreaterThan(0)
    expect(s).toBeGreaterThan(r)
    expect(a).toBeGreaterThan(s)
    expect(dock).toContain('setKaiwa(true)')
  })
  it("plus d'Examens, de minutes ni de gros bloc Révisions du jour sur l'accueil", () => {
    expect(home).not.toContain('<Exams')
    expect(home).not.toContain('~{mins} min')
    expect(home).not.toContain('Révisions du jour')
  })
  it('niveau en haut à droite, qui ouvre Progrès', () => {
    expect(home).toMatch(/lvl-chip[^>]*onClick=\{onOpenProgress\}/)
  })
  it("Examens est dans l'onglet Cartes", () => {
    expect(library).toContain('<Exams')
    expect(library).toContain('Examens')
  })
  it('« 2 minutes » et « +10 révisions » sont dans le choix du mode', () => {
    expect(modeSheet).toContain('2 minutes')
    expect(modeSheet).toContain('+10 révisions')
  })
})
