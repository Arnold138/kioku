// @ts-expect-error module de Node, sans ses types dans ce projet
import { stripTypeScriptTypes } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { toLogText } from '../lib/kaiwa/log'
import type { Snapshot } from '../lib/kaiwa/session'
import { count, resetTally } from '../lib/kaiwa/tally'
import { emptyState, mergeStates, sanitize } from '../lib/state'

/** Le vrai code du serveur, avec un faux Google : `delay(modèle)` = temps de réponse en ms, null = jamais. */
function boot(delay: (model: string) => number | null) {
  const calls: string[] = []
  const names = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash']
  const fetch = (url: string, init?: RequestInit) => {
    if (url.includes('/models?')) return Promise.resolve(new Response(JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) })))
    const model = /models\/([^:]+):/.exec(url)![1]
    calls.push(model)
    return new Promise<Response>((ok, ko) => {
      const ms = delay(model)
      if (ms !== null) setTimeout(() => ok(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"heard":"はい"}' }] } }] }))), ms)
      init?.signal?.addEventListener('abort', () => ko(new DOMException('coupé', 'AbortError')))
    })
  }
  let handler!: (r: Request) => Promise<Response>
  const Deno = { env: { get: (k: string) => (k === 'GEMINI_API_KEY' ? 'x' : undefined) }, serve: (h: typeof handler) => { handler = h } }
  new Function('Deno', 'createClient', 'fetch', stripTypeScriptTypes(server.replace(/^import .*$/m, '')))(Deno, () => ({}), fetch)
  const jwt = `a.${btoa(JSON.stringify({ role: 'authenticated', sub: 'u' }))}.b`
  /** la réponse, et le temps (fictif) qu'elle a pris ; null si rien au bout de 2 minutes */
  const post = async (action: string) => {
    const t = Date.now()
    let got: { status: number; body: { error?: string }; ms: number } | null = null
    void handler(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ action, text: 'はい', heard: 'はい' }) }))
      .then(async (r) => { got = { status: r.status, body: await r.json(), ms: Date.now() - t } })
    for (let i = 0; i < 1200 && !got; i++) await vi.advanceTimersByTimeAsync(100)
    return got as { status: number; body: { error?: string }; ms: number } | null
  }
  return { calls, post }
}

describe('v1.59.1 — Google reste bloqué', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('traduction bloquée : un autre modèle répond après 8 s, pas après 2 minutes', async () => {
    const s = boot((m) => (m === 'gemini-3.1-flash-lite' ? null : 1000))
    const r = await s.post('translate')
    expect(r?.status).toBe(200)
    expect(r!.ms).toBeLessThan(10_000)
    expect(s.calls).toEqual(['gemini-3.1-flash-lite', 'gemini-3.5-flash'])
  })
  it('le modèle bloqué est laissé de côté pour la demande suivante, puis repris', async () => {
    let stuck = true
    const s = boot((m) => (stuck && m === 'gemini-3.1-flash-lite' ? null : 1000))
    await s.post('translate')
    stuck = false
    expect((await s.post('translate'))!.ms).toBeLessThan(2000)
    expect(s.calls[2]).toBe('gemini-3.5-flash')
    await vi.advanceTimersByTimeAsync(30_000)
    await s.post('translate')
    expect(s.calls[3]).toBe('gemini-3.1-flash-lite')
  })
  it('une réponse lente mais normale (7 s) n’est pas coupée', async () => {
    const s = boot(() => 7000)
    expect((await s.post('check'))?.status).toBe(200)
    expect(s.calls).toHaveLength(1)
  })
  it('tout est bloqué : 3 essais au plus, puis un message clair', async () => {
    const s = boot(() => null)
    const r = await s.post('check')
    expect(r?.status).toBe(500)
    expect(r!.body.error).toContain('Réessaie')
    expect(s.calls).toHaveLength(3)
  })
  it('le bilan de fin, plus long, garde le temps de réfléchir (40 s)', async () => {
    const s = boot(() => 40_000)
    expect((await s.post('evaluate'))?.status).toBe(200)
    expect(s.calls).toHaveLength(1)
  })
  it('le bilan bloqué finit par passer à un autre modèle', async () => {
    const s = boot((m) => (m === 'gemini-3.5-flash-lite' ? null : 20_000))
    const r = await s.post('evaluate')
    expect(r?.status).toBe(200)
    expect(r!.ms).toBeLessThan(70_000)
  })
})

describe('v1.59.1 — journal, version, sauvegarde', () => {
  it('le journal dit combien de demandes ont traîné, et la plus longue', () => {
    const c = { title: 'Libre', rep: 1, mode: 'fluide', version: '1.59.1' } as unknown as Parameters<typeof toLogText>[0]
    const snap = { lines: [], errors: [], goals: [], level: 2, elapsed: 60 } as unknown as Snapshot
    resetTally()
    count('translate', true, 1500)
    count('gloss', true, 9200)
    count('evaluate', true, 60_000)
    expect(toLogText(c, snap)).toContain('demandes de plus de 8 s : 1 · la plus longue : 9.2 s')
    resetTally()
    count('translate', true)
    expect(toLogText(c, snap)).toContain('demandes de plus de 8 s : 0')
    resetTally()
  })
  it('version, copie, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP591)) safeSet(LS_BACKUP591, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP591\) \?\? safeGet\(LS_BACKUP59\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    const phone = { ...old, custom: { c1: { id: 'c1', t: 5, jp: '駅', kana: 'えき', fr: 'gare' } } }
    expect(old.v).toBe(1)
    expect(mergeStates(old, phone).custom.c1.jp).toBe('駅')
    expect(mergeStates(phone, old).custom.c1.jp).toBe('駅')
  })
})
