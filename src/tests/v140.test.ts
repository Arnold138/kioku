import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { VOYAGE } from '../lib/kaiwa/scenes'
import { LS_PREFS, loadPrefs } from '../components/Kaiwa'

const ctx = (p: Partial<PromptCtx> = {}): PromptCtx => ({ scene: VOYAGE[0], rep: 1, level: 3, nbWords: 790, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: Date.UTC(2026, 11, 21), ...p })

describe('v1.40 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4\d|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.40 — mode Direct par défaut', () => {
  let store: Record<string, string> = {}
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
  })
  it('nouvel utilisateur : Direct (Gemini Live)', () => {
    expect(loadPrefs().mode).toBe('fluide')
  })
  it('anciens réglages (avant v1.40) en Strict : passe une fois en Direct, le reste est gardé (v1.47 : la vitesse part sur Lent)', () => {
    localStorage.setItem(LS_PREFS, JSON.stringify({ mode: 'strict', fr: 'voice', slow: true, ptt: true }))
    const p = loadPrefs()
    expect(p.mode).toBe('fluide')
    expect(p.fr).toBe('voice')
    expect(p.speed).toBe('lent')
    expect(p.ptt).toBe(true)
  })
  it('choix « Pas à pas » fait après la v1.40 : respecté', () => {
    localStorage.setItem(LS_PREFS, JSON.stringify({ mode: 'strict', v40: true }))
    expect(loadPrefs().mode).toBe('strict')
  })
  it('réglages illisibles : Direct par défaut', () => {
    localStorage.setItem(LS_PREFS, '{oups')
    expect(loadPrefs().mode).toBe('fluide')
  })
})

describe('v1.40 — Sora en appel direct', () => {
  it('répliques courtes, réagit, se tait quand on la coupe', () => {
    const p = buildPrompt(ctx())
    expect(p).toContain('vrai appel, en direct')
    expect(p).toContain("S'il te coupe la parole, arrête-toi aussitôt")
  })
  it('le mode Pas à pas ne reçoit pas ces consignes d\'appel', () => {
    expect(buildPrompt(ctx({ mode: 'strict' }))).not.toContain('vrai appel, en direct')
  })
})
