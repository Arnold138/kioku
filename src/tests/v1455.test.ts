import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import storeSrc from '../lib/store.ts?raw'
import type { Snapshot } from '../lib/kaiwa/session'

const mem = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v) },
  removeItem: (k: string) => { mem.delete(k) },
  clear: () => mem.clear(),
})

const upsert = vi.fn()
let uid: string | null = 'u1'
vi.mock('../lib/sync', () => ({
  supabaseClient: () => ({
    auth: { getSession: async () => ({ data: { session: uid ? { user: { id: uid } } : null } }) },
    from: () => ({ upsert }),
  }),
}))
import { flushLogs, keepLog, newLogId, readQueue, toLogText, type LogCtx } from '../lib/kaiwa/log'

const ctx = (id = 'a'): LogCtx => ({ id, at: Date.UTC(2026, 11, 24, 18), scene: 'resto-kyoto', title: 'Restaurant', rep: 2, mode: 'fluide', version: '1.45.5' })
const snap = (p: Partial<Snapshot> = {}): Snapshot => ({
  status: 'ended', level: 2, goals: [1], errors: [{ type: 'particule', point: 'に/で', said: '窓で座りたい', correct: '窓のそばに座りたいです', fr: '', explain: 'に = là où tu restes' }],
  successes: [], facts: [], newWord: null, elapsed: 90, maxSec: 840, hearing: false, peak: 0, sceneEnded: false, jlpt: 'N5', speed: 'lent',
  lines: [{ id: 1, who: 'sora', text: 'いらっしゃいませ！', lang: 'ja' }, { id: 2, who: 'me', text: '窓で\n 座りたい' }, { id: 3, who: 'sora', text: 'Attends Arnold', lang: 'fr' }, { id: 4, who: 'me', text: '  ' }],
  waits: [900, 3000, 1500], ...p,
})

beforeEach(() => { localStorage.clear(); upsert.mockReset().mockResolvedValue({ error: null }); uid = 'u1' })

describe('v1.45.5 — version et sauvegarde', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.45.5'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP455) ?? safeGet(LS_BACKUP454)')
  })
})

describe('v1.45.5 — journal des conversations', () => {
  it('texte compact : une ligne par réplique, fautes et attente', () => {
    const t = toLogText(ctx(), snap())
    expect(t.split('\n')).toEqual([
      '# Restaurant · répétition 2 · Direct · palier 2 · 90 s · 1 répliques · v1.45.5',
      'attente de Sora : médiane 1.5 s, max 3.0 s (3 mesures)',
      'S: いらっしゃいませ！', 'A: 窓で 座りたい', 'S(fr): Attends Arnold',
      '! particule に/で : 窓で座りたい → 窓のそばに座りたいです (に = là où tu restes)',
      'objectifs atteints : 1',
    ])
  })
  it('rien à garder si Arnold n\'a rien dit', () => {
    expect(keepLog(ctx(), snap({ lines: [] }))).toBe(false)
    expect(readQueue()).toEqual([])
  })
  it('le brouillon est remplacé par la version finale, puis envoyé une seule fois', async () => {
    keepLog(ctx(), snap({ elapsed: 30 }))
    keepLog(ctx(), snap({ elapsed: 90 }))
    expect(readQueue()).toHaveLength(1)
    await flushLogs()
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'a', user_id: 'u1', sec: 90, scene: 'resto-kyoto' })
    expect(readQueue()).toEqual([])
  })
  it('hors ligne, erreur ou pas connecté : gardé pour la fois suivante, sans planter', async () => {
    keepLog(ctx(), snap())
    upsert.mockRejectedValueOnce(new Error('réseau'))
    await flushLogs()
    upsert.mockResolvedValueOnce({ error: { message: 'table absente' } })
    await flushLogs()
    uid = null
    await flushLogs()
    expect(readQueue()).toHaveLength(1)
  })
  it('8 conversations en attente au plus, texte limité, identifiant valide', () => {
    for (let i = 0; i < 12; i++) keepLog(ctx(`s${i}`), snap())
    expect(readQueue().map((r) => r.id)).toEqual(['s4', 's5', 's6', 's7', 's8', 's9', 's10', 's11'])
    expect(toLogText(ctx(), snap({ summary: 'x'.repeat(60000) })).length).toBe(40000)
    expect(newLogId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
