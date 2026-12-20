import { afterEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { setMicAudioSession } from '../lib/tts'

// v1.36.1 : sur iPhone, la catégorie « playback » bloque le micro de 会話.
const nav = navigator as Navigator & { audioSession?: { type: string } }

describe('v1.36.1 — micro de 会話 sur iPhone', () => {
  afterEach(() => { delete nav.audioSession })

  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.3[6-9]\./) // v1.37 : la version a avancé
    expect(APP_VERSION).toBe(pkg.version)
  })

  it('passe en « lecture + micro » pendant 会話, puis revient en « lecture »', () => {
    nav.audioSession = { type: 'playback' }
    setMicAudioSession(true)
    expect(nav.audioSession.type).toBe('play-and-record')
    setMicAudioSession(false)
    expect(nav.audioSession.type).toBe('playback')
  })

  it('ne plante pas sur un navigateur sans audioSession (PC, Samsung)', () => {
    expect(() => { setMicAudioSession(true); setMicAudioSession(false) }).not.toThrow()
  })
})
