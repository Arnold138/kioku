import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { emptyState, levelFromXp, totalXp } from '../lib/state'
import { challengeProgress } from '../lib/rewards'

import home from '../components/Home.tsx?raw'
import progress from '../components/Progress.tsx?raw'

describe('v1.41 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[1-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.41 — accueil épuré', () => {
  it('plus de pile de livres, de route du JLPT, de série ni de fenêtre des défis sur l\'accueil', () => {
    expect(home).not.toContain('Ta pile de livres')
    expect(home).not.toContain('Route du JLPT')
    expect(home).not.toContain('Série de jours')
    expect(home).not.toContain('<Challenges')
    expect(home).not.toContain('RingStat')
  })
  it('garde Révisions du jour, Apprendre et Examens', () => {
    expect(home).toContain('Révisions du jour')
    expect(home).toContain('Apprendre')
    expect(home).toContain('Examens')
  })
  it('niveau en petit en haut à droite, qui ouvre Progrès', () => {
    expect(home).toContain('lvl-chip')
    expect(home).toMatch(/lvl-chip[^>]*onClick=\{onOpenProgress\}|onClick=\{onOpenProgress\}[^>]*lvl-chip/)
  })
  it('Parler avec Sora est une petite icône dans le bloc des révisions', () => {
    const rev = home.slice(home.indexOf('className="rev-card"'), home.indexOf('{modeOpen &&'))
    expect(rev).toContain('kw-mini')
    expect(rev).toContain('setKaiwa(true)')
    expect(home).not.toContain('kw-home')
  })
  it('la route du JLPT reste dans Progrès', () => {
    expect(progress).toContain('<JlptRoute')
  })
})

describe('v1.41 — compatibilité', () => {
  it('les défis existent toujours et se calculent sur une sauvegarde vide', () => {
    const s = emptyState()
    expect(challengeProgress(s, '2026-12-21').length).toBe(3)
    expect(levelFromXp(totalXp(s)).level).toBeGreaterThanOrEqual(1)
  })
})
