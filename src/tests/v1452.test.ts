import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { QUOTA_RE } from '../lib/kaiwa/session'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import kaiwaSrc from '../components/Kaiwa.tsx?raw'

describe('v1.45.2 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[5-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.45.2 — plus de limite Kioku, message clair de Google', () => {
  it('pas de plafond de 300 min par défaut', () => {
    expect(server).not.toContain("?? '300'")
    expect(server).toContain("?? '100000'")
  })
  it('la limite gratuite de Google est reconnue', () => {
    expect(server).toContain('last.status === 429) throw new Error(QUOTA_MSG)')
    for (const r of ['Quota exceeded', 'RESOURCE_EXHAUSTED', 'rate limit']) expect(QUOTA_RE.test(r)).toBe(true)
    expect(QUOTA_RE.test('Session closed')).toBe(false)
  })
})

describe('v1.45.2 — fermer le bilan', () => {
  it('une croix et le glisser vers le bas', () => {
    expect(kaiwaSrc).toContain('kw-btop')
    expect(kaiwaSrc).toContain('useSwipeDown(close)')
  })
})
