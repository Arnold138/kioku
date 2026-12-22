import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import sessionSrc from '../lib/kaiwa/session.ts?raw'
import storeSrc from '../lib/store.ts?raw'

describe('v1.45.4 — version et sauvegarde', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[5-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
  it('copie de sécurité avant la 1.45.4', () => {
    expect(storeSrc).toContain("'kioku:backup:avant-v1.45.4'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP454) ?? safeGet(LS_BACKUP453)')
  })
})

describe('v1.45.4 — micro coupé puis rouvert', () => {
  it('micro coupé : du silence est envoyé à Gemini (flux continu)', () => {
    expect(sessionSrc).toContain('silenceB64(pcm.byteLength)')
    expect(sessionSrc).toMatch(/if \(this\.s\.muted\) \{[\s\S]{0,400}realtimeInput/)
  })
  it('micro rouvert : réplique repartie de zéro', () => {
    expect(sessionSrc).toMatch(/setMuted\(muted: boolean\) \{[\s\S]{0,400}this\.turnAudio = \[\][\s\S]{0,80}this\.spoke = false/)
  })
  it('Gemini muet 4 s après sa phrase → elle est renvoyée une fois', () => {
    expect(sessionSrc).toContain('now - this.lastVoice > 4000) this.resendTurn()')
    expect(sessionSrc).toContain('this.resent = true')
    expect(sessionSrc).toContain("realtimeInput: { audioStreamEnd: true }")
  })
})
