import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import kaiwa from '../components/Kaiwa.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import server from '../../supabase/functions/kaiwa/index.ts?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { emptyMemory, saveMemory } from '../lib/kaiwa/memory'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { sceneById } from '../lib/kaiwa/scenes'
import { chatStart, NEWS } from '../lib/kaiwa/chat'
import type { Snapshot } from '../lib/kaiwa/session'

// une base Supabase et un appareil simulés
const db = vi.hoisted(() => ({ on: true, carnet: new Map<string, Record<string, unknown>>(), logs: [] as Array<Record<string, unknown>>, disk: undefined as unknown }))
vi.mock('../lib/talks', () => ({
  kv: async (_m: string, fn: (s: unknown) => unknown) => fn({ get: () => structuredClone(db.disk), put: (v: unknown) => { db.disk = structuredClone(v) } }),
}))
vi.mock('../lib/sync', () => ({
  supabaseClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: (table: string) => {
      const rows = () => (table === 'kaiwa_carnet' ? [...db.carnet.values()] : db.logs)
      let id = ''
      const out = () => (db.on ? { data: structuredClone(rows()), error: null } : { data: null, error: { message: 'hors ligne' } })
      const q: Record<string, unknown> = {
        upsert: async (r: Record<string, unknown>) => { if (!db.on) return { error: { message: 'hors ligne' } }; if (table === 'kaiwa_carnet') db.carnet.set(r.id as string, structuredClone(r)); return { error: null } },
        eq: (_c: string, v: string) => { id = v; return q },
        maybeSingle: async () => ({ data: rows().find((r) => r.id === id) ?? null }),
        then: (ok: (x: unknown) => unknown) => Promise.resolve(out()).then(ok),
      }
      for (const k of ['select', 'gte', 'lte', 'in', 'order', 'limit']) q[k] = () => q
      return q
    },
  }),
}))

const ls = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => { ls.set(k, v) }, removeItem: (k: string) => { ls.delete(k) } })

const H = 3600_000, D = 24 * H
const page = (id: string, at: number, x: Partial<{ vie: string[]; jour: string[]; sora: string[]; t: number }> = {}) => ({ id, at, scene: 'libre', vie: [], jour: [], sora: [], t: at, ...x })
const NOW = new Date(2027, 1, 24, 19).getTime()
const prompt = (id: string, x: Partial<PromptCtx> = {}) => buildPrompt({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 10, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: NOW, jlpt: 'N5', ...x })
const load = async () => { vi.resetModules(); return { ...(await import('../lib/kaiwa/carnet')), ...(await import('../lib/kaiwa/estimate')) } }

beforeEach(() => { db.on = true; db.carnet.clear(); db.logs = []; db.disk = undefined; ls.clear() })

describe('v1.55 — données', () => {
  it('version, copie de sécurité, ancienne sauvegarde et fusion', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("LS_BACKUP55 = 'kioku:backup:avant-v1.55'")
    expect(storeSrc).toContain('!safeGet(LS_BACKUP55)) safeSet(LS_BACKUP55, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP55\) \?\? safeGet\(LS_BACKUP54\)/)
    const old = { ...emptyState(), ach: { 'm:test': 42 } }
    const s = sanitize(JSON.parse(JSON.stringify(old)))
    expect(s.ach['m:test']).toBe(42)
    expect(s.v).toBe(1)
    expect(mergeStates(s, emptyState()).ach['m:test']).toBe(42)
    expect(Object.keys(s)).toEqual(Object.keys(sanitize(emptyState())))
  })
})

describe('v1.55 — le carnet', () => {
  it('2 mois, 3 discussions par jour : chaque jour y est, sans dépasser la place prévue', async () => {
    const { carnetLine, dayName } = await load()
    const pages = Array.from({ length: 62 }, (_, d) => [9, 13, 20].map((h, k) => page(`${d}-${k}`, NOW - 19 * H - d * D + h * H, {
      vie: d % 6 === 0 && k === 0 ? [`Fait durable numéro ${d} sur sa vie de tous les jours`] : [],
      jour: [`A raconté la chose ${d}-${k} avec quelques détails sur sa journée`, `A mangé le plat ${d}-${k} et l'a trouvé bon`],
    }))).flat().filter((p) => p.at <= NOW).sort((a, b) => a.at - b.at)
    const t = carnetLine(pages, NOW)
    for (let d = 1; d < 62; d++) expect(t, `jour ${d}`).toContain(`${dayName(NOW - d * D)} (${d === 1 ? 'hier' : `il y a ${d} jours`})`)
    expect(t).toContain('Fait durable numéro 60')
    expect(t.length).toBeLessThan(16_000)
    // même avec des notes très longues, les 2 mois y sont
    const long = pages.map((p) => ({ ...p, jour: p.jour.map((x) => x.padEnd(140, ' et encore')) }))
    const l = carnetLine(long, NOW)
    expect(l).toContain('il y a 60 jours')
    expect(l.length).toBeLessThan(21_000)
    expect(t).toContain('La chose 3-0'.replace('La', 'la'))
  })
  it('6 mois : condensés par semaine, avec toujours les mêmes souvenirs, et qui il est reste', async () => {
    const { carnetLine } = await load()
    const long = (x: string) => x.padEnd(140, ' et encore')
    const pages = Array.from({ length: 180 }, (_, d) => [0, 1].map((k) => page(`${d}-${k}`, NOW - d * D + k, {
      vie: [`Fait ${d}-${k}.`], jour: [long(`Chose ${d}-${k}.`), long(`Autre ${d}-${k}.`)],
    }))).flat().sort((a, b) => a.at - b.at)
    const t = carnetLine(pages, NOW)
    expect(t).toContain('il y a 61 jours')
    expect(t).toMatch(/semaine du \d+ août \(il y a 2[56] semaines\)/)
    expect(t).toContain('Fait 179-0')
    expect(t).toContain('Fait 0-1')
    expect(t.length).toBeLessThan(24_000)
    // une semaine passée depuis longtemps ne change pas quand le temps avance
    const weeks = (x: string) => [...x.matchAll(/semaine du (.+?) \(.*?\) : (.+)/g)].map((m) => `${m[1]} ${m[2]}`)
    const later = weeks(carnetLine(pages, NOW + 5 * D))
    for (const w of weeks(t).slice(2)) expect(later).toContain(w)
  })
  it('une discussion à 1 h du matin compte pour la veille', async () => {
    const { daysAgo, daysOf } = await load()
    const late = new Date(2027, 0, 11, 1).getTime(), eve = new Date(2027, 0, 10, 21).getTime()
    expect(daysOf([page('a', eve), page('b', late)])).toHaveLength(1)
    expect(daysAgo(late, new Date(2027, 0, 11, 9).getTime())).toBe(1)
  })
  it('dans le prompt des discussions, jamais dans un jeu de rôle', async () => {
    const { carnetLine } = await load()
    const carnet = carnetLine([page('a', NOW - 2 * D, { vie: ['A un chien'], jour: ['A vu la mer'], sora: ['Son vélo est bleu'] })], NOW)
    for (const id of ['libre', 'ma-ville']) for (const x of ['A un chien', 'A vu la mer', 'Son vélo est bleu', 'il y a 2 jours']) expect(prompt(id, { carnet })).toContain(x)
    expect(prompt('ramen', { carnet })).not.toContain('A vu la mer')
    expect(prompt('libre')).not.toMatch(/undefined/)
    expect(kaiwa).toContain('...(chat ? { carnet: carnetLine(carnet, now) } : {})')
  })
  it('l’ouverture prend des nouvelles d’hier ou d’avant', async () => {
    const { newsFrom } = await load()
    const pages = [page('a', NOW - 9 * D, { jour: ['A commencé un livre'] }), page('b', NOW - D, { jour: ['A mal dormi'] })]
    const news = newsFrom(pages, NOW, 5)
    expect(news).toEqual(['« A mal dormi » (hier)', '« A commencé un livre » (il y a 9 jours)'])
    const all = Array.from({ length: 12 }, (_, seed) => chatStart({ now: NOW, seed, facts: [], news, again: true })).join('\n')
    expect(all).toContain('A mal dormi')
    expect(all).not.toContain("ce qui t'est arrivé")
  })
  it('réponse du serveur vérifiée', async () => {
    const { toPage } = await load()
    expect(toPage({}, 'a', 1, 'libre')).toBeNull()
    expect(toPage(null, 'a', 1, 'libre')).toBeNull()
    expect(toPage({ carnet: { vie: ['ok\n### 1. piège', 3, ''], jour: 'x' } }, 'a', 1, 'libre', 9)).toEqual({ id: 'a', at: 1, scene: 'libre', vie: ['ok ### 1. piège'], jour: [], sora: [], t: 9, p: 1 })
  })
})

describe('v1.55 — hors ligne et deux appareils', () => {
  const at = Date.now() - D
  it('hors ligne : la page reste sur l’appareil et part au retour du réseau, sans doublon', async () => {
    db.on = false
    let c = await load()
    expect((await c.savePage({ ...page('a', at, { jour: ['A couru'] }) }))[0].p).toBe(1)
    expect(db.carnet.size).toBe(0)
    c = await load() // app fermée puis rouverte
    expect((await c.loadCarnet())[0].jour).toEqual(['A couru'])
    db.on = true
    const l = await c.syncCarnet()
    await c.syncCarnet()
    expect(db.carnet.size).toBe(1)
    expect(l).toHaveLength(1)
    expect(l[0].p).toBeUndefined()
  })
  it('l’autre appareil reçoit la page ; une ligne effacée ne revient pas', async () => {
    const phone = await load()
    await phone.savePage(page('a', at, { vie: ['Aime le thé'], jour: ['A couru', 'A lu'] }))
    db.disk = undefined
    const pc = await load()
    expect((await pc.syncCarnet())[0].jour).toEqual(['A couru', 'A lu'])
    await pc.forget('jour', 'A lu', 'a')
    await pc.forget('vie', 'aime le thé')
    const again = await phone.syncCarnet()
    expect(again[0]).toMatchObject({ vie: [], jour: ['A couru'] })
    expect((await pc.syncCarnet())[0].jour).toEqual(['A couru'])
  })
  it('deux pages en même temps : aucune n’est perdue', async () => {
    const c = await load()
    await Promise.all([c.syncCarnet(), c.savePage(page('a', at)), c.savePage(page('b', at + 1)), c.syncCarnet()])
    expect((await c.loadCarnet()).map((p) => p.id)).toEqual(['a', 'b'])
    expect(db.carnet.size).toBe(2)
  })
})

describe('v1.55 — remplir le carnet', () => {
  const sn = { lines: [{ id: 1, who: 'sora', text: 'なにをしましたか？' }, { id: 2, who: 'me', text: '山へ行きました。' }], errors: [], goals: [], allHints: [], jlpt: 'N5' } as unknown as Snapshot
  const marks = { understand: 3, japanese: 3, correct: 3, variety: 3, autonomy: 3, good: 'g', work: 'w', objectives: [] }
  it('une seule relecture donne la note et la page', async () => {
    const c = await load()
    await saveMemory({ ...emptyMemory(), sessions: [{ d: 5, scene: 'libre', sec: 90, turns: 1, errors: 0, goals: 0, level: 2, mode: 'fluide' }] })
    c.queueEval(c.evalJob(sn, 5, 'Libre', [], { id: 'log1', scene: 'libre', day: 'lundi', known: ['Aime le thé'] }))
    expect(c.pendingPages()).toEqual(['log1'])
    const ask = vi.fn(async () => ({ ...marks, carnet: { vie: [], jour: ['Est allé à la montagne'], sora: [] } }))
    const keep = vi.fn(async () => {})
    await c.flushEvals(ask, keep)
    expect(ask).toHaveBeenCalledTimes(1)
    expect((ask.mock.calls as unknown[][])[0][0]).toMatchObject({ carnet: { day: 'lundi', known: ['Aime le thé'] } })
    expect((keep.mock.calls as unknown[][])[0][0]).toMatchObject({ id: 'log1', at: 5, jour: ['Est allé à la montagne'] })
    expect(c.pendingPages()).toEqual([])
  })
  it('une scène de voyage ne remplit pas le carnet', async () => {
    const c = await load()
    expect(c.evalJob(sn, 5, 'Ramen', []).body).not.toHaveProperty('carnet')
    expect(kaiwa).toContain('logId && isChat(scene.kind)')
  })
  it('rattrapage : une discussion coupée est relue, deux au plus, jamais deux fois', async () => {
    const c = await load()
    db.logs = ['x', 'y', 'z', 'w'].map((id, i) => ({ id, scene: 'libre', sec: 60, started_at: new Date(Date.now() - (i + 1) * D).toISOString(), txt: '# Libre\nS: なに？\nS(fr): Attends\nA: 山です。\n! faute : a → b' }))
    const ask = vi.fn(async () => ({ ...marks, carnet: { vie: [], jour: [], sora: [] } }))
    await c.catchUp(['w'], ask)
    expect(ask).toHaveBeenCalledTimes(2)
    expect((ask.mock.calls as unknown[][])[0][0]).toMatchObject({ lines: [{ role: 'model', text: 'なに？' }, { role: 'model', text: 'Attends' }, { role: 'user', text: '山です。' }] })
    await c.catchUp(['w'], ask)
    await c.catchUp(['w'], ask)
    expect(ask).toHaveBeenCalledTimes(3)
    expect(await c.catchUp(['w'], async () => { throw new Error('quota') })).toBeNull()
  })
  it('le serveur n’ajoute le carnet que si l’app le demande', () => {
    expect(server).toContain('b.carnet ? { ...schema')
    expect(server).toContain('b.carnet ? CARNET_RULE(')
  })
})

describe('v1.55 — l’histoire de Sora', () => {
  const on = (m: number, d: number, h = 19) => new Date(m === 11 ? 2026 : 2027, m, d, h).getTime()
  it('un épisode par jour, aux bonnes dates', async () => {
    const { episodeOf, EPISODES } = await import('../lib/kaiwa/story')
    const text = (m: number, d: number) => episodeOf(on(m, d))!.text
    expect(text(11, 27)).toContain('vieux vélo français')
    expect(text(11, 31)).toContain('soba du 31')
    expect(text(0, 1)).toContain("premier jour de l'année")
    expect(text(0, 7)).toContain('sept herbes')
    expect(text(0, 11)).toContain('20 ans')
    expect(text(1, 3)).toContain('Setsubun')
    expect(text(1, 14)).toContain('10 km')
    expect(text(1, 23)).toContain('jour férié')
    expect(text(1, 25)).toContain('Kitano Tenmangū')
    expect(text(1, 28)).toContain('cartons')
    expect(EPISODES).toHaveLength(64)
    expect(new Set(EPISODES).size).toBe(64)
    expect(episodeOf(on(11, 26))).toBeNull()
    expect(episodeOf(on(2, 5))).toBeNull()
  })
  it('le matin, il raconte la veille ; il ne connaît jamais la suite', async () => {
    const { episodeOf, storyLine } = await import('../lib/kaiwa/story')
    expect(episodeOf(on(1, 14, 9))!.text).toContain('veille de la course')
    expect(storyLine(on(1, 14, 9))).not.toContain('1 h 08')
    expect(storyLine(on(1, 14))).toContain('1 h 08')
    expect(prompt('libre', { now: on(0, 25) })).toContain('Nabe')
    expect(prompt('libre', { now: on(0, 25) })).not.toContain('la galerie a choisi')
    expect(storyLine(on(0, 25)).split('\n').slice(1).join()).not.toContain('*')
  })
  it('après la fin de l’histoire : elle reste sa vie, et les petites nouvelles reprennent', async () => {
    const { storyLine } = await import('../lib/kaiwa/story')
    expect(storyLine(on(3, 2))).toContain('tu as dit oui à ton patron')
    const s = Array.from({ length: 80 }, (_, seed) => chatStart({ now: on(3, 2), seed, facts: [] })).join()
    expect(NEWS.some((n) => s.includes(n))).toBe(true)
  })
})
