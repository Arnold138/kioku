// @ts-expect-error module de Node, sans ses types dans ce projet
import { stripTypeScriptTypes } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { toLogText } from '../lib/kaiwa/log'
import type { Snapshot } from '../lib/kaiwa/session'

interface Body { contents: Array<{ parts: Array<{ text?: string }> }> }
/** Le vrai code du serveur, avec un faux Google : les réponses du correcteur sortent dans l'ordre, la dernière se répète. */
function boot(answers: Array<object | number>, slow = 0) {
  const calls: Array<{ model: string; text: string }> = []
  const names = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash']
  const fetch = async (url: string, init?: { body: string }) => {
    if (url.includes('/models?')) return new Response(JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) }))
    const a = answers[Math.min(calls.length, answers.length - 1)]
    calls.push({ model: /models\/([^:]+):/.exec(url)![1], text: (JSON.parse(init!.body) as Body).contents[0].parts.map((p) => p.text ?? '').join('') })
    if (slow) { const t = Date.now() + slow; vi.spyOn(Date, 'now').mockReturnValue(t) }
    if (typeof a === 'number') return new Response('{"error":{"message":"non"}}', { status: a })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(a) }] } }] }))
  }
  let handler!: (r: Request) => Promise<Response>
  const Deno = { env: { get: (k: string) => (k === 'GEMINI_API_KEY' ? 'x' : undefined) }, serve: (h: typeof handler) => { handler = h } }
  new Function('Deno', 'createClient', 'fetch', stripTypeScriptTypes(server.replace(/^import .*$/m, '')))(Deno, () => ({}), fetch)
  const jwt = `a.${btoa(JSON.stringify({ role: 'authenticated', sub: 'u' }))}.b`
  const check = async (b: object) => {
    const r = await handler(new Request('http://x', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ action: 'check', sora: 'どうですか？', ...b }) }))
    return { status: r.status, body: await r.json() }
  }
  return { calls, check }
}
const empty = { heard: '', lang: 'none', verdict: 'ok', fr: '' }
const wrong = { heard: 'いぬは元気いいです', lang: 'ja', verdict: 'big', fr: 'Le chien est en forme.', correct: 'いぬは元気です' }

afterEach(() => vi.restoreAllMocks())

describe('v1.53.1 — le correcteur entend la phrase', () => {
  it('pas encore de transcription : on ne lui montre pas une transcription vide', async () => {
    const s = boot([wrong])
    await s.check({ audio: 'AAAA', heard: '' })
    expect(s.calls[0].text).not.toContain('réponse (peut être')
    expect(s.calls[0].text).toContain("pas encore arrivée")
    await s.check({ audio: 'AAAA', heard: 'はい' })
    expect(s.calls[1].text).toContain('「はい」')
  })
  it('réponse vide : il réécoute une fois, avec un autre modèle, et la faute est vue', async () => {
    const s = boot([empty, wrong])
    const r = await s.check({ audio: 'AAAA', heard: '' })
    expect(r.body).toMatchObject({ verdict: 'big', correct: 'いぬは元気です' })
    expect(s.calls.map((c) => c.model)).toEqual(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])
  })
  it('vraiment rien : une seule réécoute, jamais plus', async () => {
    const s = boot([empty])
    expect((await s.check({ audio: 'AAAA' })).body).toMatchObject({ lang: 'none', verdict: 'ok' })
    expect(s.calls).toHaveLength(2)
  })
  it('la réécoute échoue : la première réponse reste, sans erreur', async () => {
    const s = boot([empty, 429])
    const r = await s.check({ audio: 'AAAA' })
    expect(r.status).toBe(200)
    expect(r.body.verdict).toBe('ok')
  })
  it('phrase entendue, ou pas d’audio : aucune demande de plus', async () => {
    const a = boot([wrong])
    await a.check({ audio: 'AAAA' })
    expect(a.calls).toHaveLength(1)
    const b = boot([empty])
    await b.check({ heard: 'はい' })
    expect(b.calls).toHaveLength(1)
  })
  it('déjà trop long : pas de réécoute, la correction tomberait au milieu de la réponse de Sora', async () => {
    const s = boot([empty], 3500)
    await s.check({ audio: 'AAAA' })
    expect(s.calls).toHaveLength(1)
  })
})

describe('v1.53.1 — journal et sauvegarde', () => {
  const log = (x: object) => toLogText({ title: 'Libre', rep: 1, mode: 'fluide', version: '1.53.1' } as unknown as Parameters<typeof toLogText>[0], { lines: [], errors: [], goals: [], level: 2, elapsed: 60, checks: [1200, 900], ...x } as unknown as Snapshot)
  it('le journal compte les fois où le correcteur n’a rien entendu', () => {
    expect(log({ deaf: 1, reheard: 1 })).toContain('0 sans réponse sur 2 · rien entendu : 1 · rattrapés à la réécoute : 1')
    expect(log({})).not.toContain('rien entendu')
  })
  it('ancienne sauvegarde et fusion entre appareils : rien ne se perd', () => {
    const old = { ...emptyState(), ach: { 'm:test': 5 } }
    const s = sanitize(JSON.parse(JSON.stringify(old)))
    expect(s.v).toBe(1)
    expect(s.ach['m:test']).toBe(5)
    expect(mergeStates(s, emptyState()).ach['m:test']).toBe(5)
    expect(mergeStates(emptyState(), s).ach['m:test']).toBe(5)
  })
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("LS_BACKUP531 = 'kioku:backup:avant-v1.53.1'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP531) ?? safeGet(LS_BACKUP53)')
  })
})
