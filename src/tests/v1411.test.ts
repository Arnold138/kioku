import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, struggleNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { StruggleWatch, realErrors } from '../lib/kaiwa/struggle'
import { VOYAGE } from '../lib/kaiwa/scenes'

const ctx = (p: Partial<PromptCtx> = {}): PromptCtx => ({ scene: VOYAGE[0], rep: 1, level: 3, nbWords: 790, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: Date.UTC(2026, 11, 21), ...p })

describe('v1.41.1 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[1-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.41.1 — Sora reprend les vraies erreurs en français', () => {
  for (const mode of ['fluide', 'strict'] as const) {
    it(`règle de la pause présente (mode ${mode})`, () => {
      const p = buildPrompt(ctx({ mode }))
      expect(p).toContain('### 4 bis. La pause en français')
      expect(p).toContain('Ne valide jamais une phrase fausse')
      expect(p).toContain('Attends Arnold, petite pause')
      expect(p).toContain('On reprend')
      expect(p).toContain('recommencer la scène')
      expect(p).toContain(mode === 'fluide' ? 'l\'application garde l\'erreur' : 'dans errors')
    })
  }
  it('le direct autorise la pause malgré la règle de brièveté', () => {
    expect(buildPrompt(ctx())).toContain('Seule exception à la brièveté')
  })
  it('la note de l\'app demande la pause sans valider', () => {
    const n = struggleNote(3)
    expect(n.startsWith('[Kioku]')).toBe(true)
    expect(n).toContain('§4 bis')
    expect(n).toContain('palier 2')
    expect(struggleNote(1)).toContain('palier 1')
  })
})

describe('v1.41.1 — repérage quand Arnold galère', () => {
  it('deux tours ratés de suite déclenchent la pause', () => {
    const w = new StruggleWatch()
    expect(w.turn(1)).toBe(false)
    expect(w.turn(1)).toBe(true)
  })
  it('un tour juste remet le compteur à zéro', () => {
    const w = new StruggleWatch()
    expect(w.turn(1)).toBe(false)
    expect(w.turn(0)).toBe(false)
    expect(w.turn(1)).toBe(false)
  })
  it('pas deux pauses coup sur coup', () => {
    const w = new StruggleWatch()
    w.turn(1); expect(w.turn(1)).toBe(true)
    expect(w.turn(1)).toBe(false)
    expect(w.turn(1)).toBe(true)
  })
  it('si Sora a déjà expliqué en français, pas de seconde pause', () => {
    const w = new StruggleWatch()
    w.turn(1)
    expect(w.turn(1, true)).toBe(false)
    expect(w.turn(1)).toBe(false)
  })
  it('les phrases juste raides ne comptent pas', () => {
    expect(realErrors([{ type: 'naturel' }, { type: 'particule' }, {}])).toBe(2)
  })
})
