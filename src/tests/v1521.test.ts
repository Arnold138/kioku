// @ts-expect-error module de Node, sans ses types dans ce projet
import { stripTypeScriptTypes } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { speaksFrench } from '../components/Kaiwa'
import { toLogText } from '../lib/kaiwa/log'
import type { Snapshot } from '../lib/kaiwa/session'

/** Le vrai code du serveur, lancé avec un faux Google : `answer(modèle)` donne le code et le texte de la réponse. */
function boot(answer: (model: string) => { status: number; text?: string }) {
  const calls: string[] = []
  const names = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash']
  const fetch = async (url: string) => {
    if (url.includes('/models?')) return new Response(JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) }))
    const model = /models\/([^:]+):/.exec(url)![1]
    calls.push(model)
    const a = answer(model)
    return new Response(a.text ?? JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"ok"}' }] } }] }), { status: a.status })
  }
  let handler!: (r: Request) => Promise<Response>
  const Deno = { env: { get: (k: string) => (k === 'GEMINI_API_KEY' ? 'x' : undefined) }, serve: (h: typeof handler) => { handler = h } }
  const js = stripTypeScriptTypes(server.replace(/^import .*$/m, ''))
  new Function('Deno', 'createClient', 'fetch', js)(Deno, () => ({}), fetch)
  const jwt = `a.${btoa(JSON.stringify({ role: 'authenticated', sub: 'u' }))}.b`
  const post = (action: string) => handler(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ action, text: 'はい', heard: 'はい' }) }))
  return { calls, post }
}
const full = { status: 429, text: '{"error":{"message":"Please retry in 20.5s."}}' }

describe('v1.52.1 — le correcteur passe en premier', () => {
  it('le correcteur prend le premier modèle, la traduction un autre', async () => {
    const s = boot(() => ({ status: 200 }))
    await s.post('check')
    await s.post('translate')
    expect(s.calls).toEqual(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])
  })
  it('modèle plein : on passe au suivant sans attendre, et on ne le redemande pas tout de suite', async () => {
    const s = boot((m) => (m === 'gemini-3.5-flash-lite' ? full : { status: 200 }))
    const t = Date.now()
    expect((await s.post('check')).status).toBe(200)
    expect(Date.now() - t).toBeLessThan(300)
    await s.post('check')
    expect(s.calls).toEqual(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite'])
  })
  it('le modèle plein est réessayé après le délai donné par Google', async () => {
    let busy = true
    const s = boot((m) => (busy && m === 'gemini-3.5-flash-lite' ? full : { status: 200 }))
    await s.post('check')
    busy = false
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 21_000)
    await s.post('check')
    clock.mockRestore()
    expect(s.calls[s.calls.length - 1]).toBe('gemini-3.5-flash-lite')
  })
  it('tout est plein : une réponse claire, vite, un seul essai par modèle', async () => {
    const s = boot(() => full)
    const r = await s.post('check')
    expect(r.status).toBe(500)
    expect((await r.json()).error).toContain('limite gratuite de Google')
    expect(s.calls).toHaveLength(3)
  })
  it('Google saturé (503) : toujours réessayé', async () => {
    let n = 0
    const s = boot(() => ({ status: n++ ? 200 : 503, text: n === 1 ? 'high demand' : undefined }))
    expect((await s.post('check')).status).toBe(200)
    expect(s.calls).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite'])
  })
})

describe('v1.52.1 — à l’écran et au journal', () => {
  it('une explication en français n’est pas traduite, une phrase japonaise si', () => {
    expect(speaksFrench('Attends, je t’arrête une seconde. Tu as dit 「を」')).toBe(true)
    expect(speaksFrench('いいですね！どこへ')).toBe(false)
    expect(speaksFrench('「へえ」, すごい')).toBe(false)
  })
  it('le journal dit si le correcteur suit', () => {
    const snap = { lines: [], errors: [], goals: [], level: 2, elapsed: 60, checks: [1200, -1, 900, 3000] } as unknown as Snapshot
    const c = { title: 'Libre', rep: 1, mode: 'fluide', version: '1.52.1' } as unknown as Parameters<typeof toLogText>[0]
    expect(toLogText(c, snap)).toContain('correcteur : médiane 1.2 s · 1 sans réponse sur 4')
  })
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP521) ?? safeGet(LS_BACKUP52)')
  })
})
