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
  it('rythme lent : palier 2 au plus dès le début', () => {
    const p = buildPrompt(ctx({ slow: true, level: 4 }))
    expect(p).toContain('Rythme lent demandé')
    expect(p).toContain('Commence au palier 2')
  })
  it('sans réglage, pas de section en plus', () => {
    expect(buildPrompt(ctx())).not.toContain('### 9.')
  })
})
