import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildLoop, loadPending, loadSeen, markSeen, savePending } from '../lib/loop'
import { baseItems } from '../lib/deck'
import { dayNumber, newCard, type CardState } from '../lib/scheduler'

const NOW = Date.UTC(2026, 10, 30, 8)
const today = dayNumber(NOW)
const rev = (o: Partial<CardState> = {}): CardState => ({ ...newCard(NOW - 20 * 86_400_000), s: 'review', i: 5, d: today, r: 3, ...o })

beforeEach(() => {
  const store: Record<string, string> = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } })
})

describe('v1.24 — l\'écoute ne recommence plus toujours par les mêmes mots', () => {
  it('ce qui vient de passer part à la fin ; le tour suivant commence par du neuf', () => {
    const first = buildLoop({}, baseItems, today, 400, 'mix', loadSeen())
    const played = first.slice(0, 40).map((e) => e.it.id)
    markSeen(played, NOW)
    const next = buildLoop({}, baseItems, today, 400, 'mix', loadSeen())
    expect(next.slice(0, 40).some((e) => played.includes(e.it.id))).toBe(false)
  })

  it('les mots ratés tournent aussi (le plus raté ne revient pas en tête à chaque fois)', () => {
    const ws = baseItems.filter((it) => it.kind === 'word' && it.lvl === 'N5').slice(0, 3)
    const cards = { [`${ws[0].id}:r`]: rev({ f: 14 }), [`${ws[1].id}:r`]: rev({ f: 9 }), [`${ws[2].id}:r`]: rev({ f: 3 }) }
    const a = buildLoop(cards, baseItems, today, 50, 'words', {})
    expect(a[0].it.id).toBe(ws[0].id)
    markSeen([ws[0].id], NOW)
    const b = buildLoop(cards, baseItems, today, 50, 'words', loadSeen())
    expect(b[0].it.id).toBe(ws[1].id)
    expect(b.filter((e) => e.tag === 'miss').map((e) => e.it.id)).toEqual([ws[1].id, ws[2].id, ws[0].id])
  })

  it('un passage plus ancien repasse avant un passage récent', () => {
    const blocks = buildLoop({}, baseItems, today, 400, 'blocks', {})
    markSeen([blocks[0].it.id], NOW - 3_600_000)
    markSeen([blocks[1].it.id], NOW)
    const again = buildLoop({}, baseItems, today, 400, 'blocks', loadSeen())
    const ids = again.map((e) => e.it.id)
    expect(ids.indexOf(blocks[0].it.id)).toBeLessThan(ids.indexOf(blocks[1].it.id))
    expect(ids.slice(-2)).toEqual([blocks[0].it.id, blocks[1].it.id])
  })

  it('une longue écoute (30 min) a assez d\'éléments différents', () => {
    expect(new Set(buildLoop({}, baseItems, today, 400, 'mix', {}).map((e) => e.it.id)).size).toBeGreaterThan(300)
  })
})

describe('v1.24 — écoute coupée en route', () => {
  it('on garde ce qui est passé et le temps, puis on l\'efface après la réponse', () => {
    expect(loadPending()).toBeNull()
    const entries = buildLoop({}, baseItems, today, 5, 'mix', {})
    savePending({ entries, sec: 360, at: NOW })
    const p = loadPending()!
    expect(p.sec).toBe(360)
    expect(p.entries.map((e) => e.it.id)).toEqual(entries.map((e) => e.it.id))
    expect(p.entries[0].it.fr).toBe(entries[0].it.fr)
    savePending(null)
    expect(loadPending()).toBeNull()
  })
  it('une sauvegarde abîmée est ignorée', () => {
    localStorage.setItem('kioku:ecoute:encours', '{oups')
    expect(loadPending()).toBeNull()
    localStorage.setItem('kioku:ecoute:vu', 'null')
    expect(loadSeen()).toEqual({})
  })
})
