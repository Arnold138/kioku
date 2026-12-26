import { afterEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { openMic, releaseMicStream, requestMicStream } from '../lib/kaiwa/audio'
import src from '../../supabase/functions/kaiwa/index.ts?raw'

describe('v1.40.1 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4\d|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

const track = () => ({ readyState: 'live', stop: vi.fn(function (this: { readyState: string }) { this.readyState = 'ended' }) })

describe('v1.40.1 — micro demandé pendant le tap', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('requestMicStream appelle getUserMedia tout de suite (sans attendre)', () => {
    const gum = vi.fn(() => new Promise<MediaStream>(() => {}))
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: gum } })
    requestMicStream()
    expect(gum).toHaveBeenCalledTimes(1)
  })
  it('releaseMicStream coupe toutes les pistes', async () => {
    const t = track()
    const p = Promise.resolve({ getTracks: () => [t] } as unknown as MediaStream)
    releaseMicStream(p)
    await p; await Promise.resolve()
    expect(t.stop).toHaveBeenCalled()
  })
  it('un micro déjà coupé est refusé avec un message clair', async () => {
    const stream = { getAudioTracks: () => [{ readyState: 'ended' }], getTracks: () => [] } as unknown as MediaStream
    const ctx = { state: 'running' } as unknown as AudioContext
    await expect(openMic(() => {}, ctx, Promise.resolve(stream))).rejects.toThrow('Réessayer')
  })
})

describe('v1.40.1 — traduction rapide (serveur)', () => {
  it('traduction, kana et idées demandées sans réflexion du modèle', () => {
    expect(src).toContain("thinkingLevel: 'minimal'")
    expect(src).toContain('thinkingBudget: 0')
    expect(src.match(/\}, true(, true)?\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
  })
})
