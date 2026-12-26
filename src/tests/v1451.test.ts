import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, explainNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { VOYAGE } from '../lib/kaiwa/scenes'
import sessionSrc from '../lib/kaiwa/session.ts?raw'
import kaiwaSrc from '../components/Kaiwa.tsx?raw'

const ctx = (p: Partial<PromptCtx> = {}): PromptCtx => ({ scene: VOYAGE[0], rep: 1, level: 2, nbWords: 790, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: Date.UTC(2026, 11, 22), ...p })

describe('v1.45.1 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[5-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.45.1 — vrai français et correction immédiate', () => {
  for (const mode of ['fluide', 'strict'] as const) {
    it(`le prompt demande un français sans accent japonais (${mode})`, () => {
      const p = buildPrompt(ctx({ mode }))
      expect(p).toContain('aucun accent japonais')
      expect(p).toContain("à la réplique même où il s'est trompé")
    })
  }
  it('la note d\'explication aussi', () => {
    const n = explainNote({ correct: 'こんにちは' })
    expect(n).toContain('sans aucun accent japonais')
    expect(n).toContain('ne réponds pas d\'abord à sa phrase')
  })
  it('la réponse de Sora attend le correcteur, 2,5 s au plus', () => {
    expect(sessionSrc).toContain('this.gateTimer = setTimeout(() => this.releaseGate(), 2500)')
    expect(sessionSrc).toContain('now - this.lastVoice > 1000) this.startCheck()')
  })
})

describe('v1.45.1 — idées plus rapides, pas de compteur', () => {
  it('idées préparées en avance et affichées après 4 s', () => {
    expect(sessionSrc).toContain('prefetchHints()')
    // v1.52.2 : demandées après 2 s de silence, affichées 2 s plus tard (9 s en tout en voiture)
    expect(sessionSrc).toContain('wait(this.o.car ? 7000 : 2000')
    expect(sessionSrc).toContain('wait(2000, () => this.onStuck(wait))')
    expect(sessionSrc).not.toContain('wait(7000')
  })
  it('plus de « min restantes ce mois » sur le bouton Terminer', () => {
    expect(kaiwaSrc).not.toContain('min restantes ce mois')
    expect(kaiwaSrc).toContain('p.left < 1800')
  })
})
