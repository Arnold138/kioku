import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, voiceHelpNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { VOYAGE } from '../lib/kaiwa/scenes'

const ctx = (p: Partial<PromptCtx> = {}): PromptCtx => ({ scene: VOYAGE[0], rep: 1, level: 3, nbWords: 780, known: ['水'], targets: [], errors: [], facts: [], mode: 'strict', now: Date.UTC(2026, 11, 21), ...p })

describe('v1.38 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(3[89]|[4-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.38 — Sora coach façon Praktika', () => {
  it('reformule plus simple, rassure en français, fête les réussites', () => {
    const p = buildPrompt(ctx())
    expect(p).toContain('redis la même idée **autrement, plus simple')
    expect(p).toContain('Rassure-le en français')
    expect(p).toContain('fête-le vraiment')
  })
  it('mode Strict : la traduction française est demandée avec chaque réplique', () => {
    expect(buildPrompt(ctx())).toContain('- fr : la traduction française')
  })
  it('voiture (Fluide) : traduction dite à voix haute et idée de réponse soufflée', () => {
    const p = buildPrompt(ctx({ mode: 'fluide', voiceHelp: true }))
    expect(p).toContain('Aide à voix haute')
    expect(voiceHelpNote(4)).toContain('Tu peux dire')
    expect(voiceHelpNote(4)).toContain('palier 2')
  })
  it('vitesse (v1.47) : dite à Sora, sans changer le niveau', () => {
    const p = buildPrompt(ctx({ speed: 'tres-lent', level: 4, jlpt: 'N3' }))
    expect(p).toContain('très lente')
    expect(p).toContain('Tu commences au palier 4')
  })
  it('sans aide à voix haute, pas de consigne de voiture', () => {
    expect(buildPrompt(ctx())).not.toContain('Aide à voix haute')
  })
})
