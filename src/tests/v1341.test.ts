import { expect, it } from 'vitest'
import { APP_VERSION } from '../lib/store'
import { pauseVoiceDownload } from '../lib/voicecache'
import pkg from '../../package.json'

it('v1.34.1 — même version partout', () => {
  expect(APP_VERSION).toBe(pkg.version)
  expect(pkg.version).toBe(APP_VERSION)
})
it('v1.34.1 — la pause des voix se met et se retire sans erreur', () => {
  expect(() => { pauseVoiceDownload(true); pauseVoiceDownload(false) }).not.toThrow()
})
