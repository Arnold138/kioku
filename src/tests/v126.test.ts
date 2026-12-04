import { describe, expect, it } from 'vitest'
import { frKey, speak, speakFr } from '../lib/tts'
import blocks from '../data/blocks.json'
import gloss from '../data/gloss.json'

const JA_FILES = new Set(Object.keys(import.meta.glob('../../public/ja2/*.m4a')).map((p) => p.split('/').pop()!))

describe('v1.26 — Ryūsei partout', () => {
  it('les blocs des phrases, leurs variantes et les mots qu\'on touche ont aussi leur son', () => {
    const texts = new Set<string>()
    for (const sb of Object.values(blocks as Record<string, { b: string[][]; v?: { kana: string } }>)) {
      for (const b of sb.b) texts.add(b[1])
      if (sb.v) texts.add(sb.v.kana)
    }
    for (const ws of Object.values(gloss as Record<string, string[][]>)) for (const w of ws) if (w[1].trim()) texts.add(w[1])
    const missing = [...texts].filter((t) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(t) && !JA_FILES.has(`${frKey(t)}.m4a`)) // un « - » seul n'a pas de son
    expect(missing).toEqual([])
  })

  it('sans lecteur audio ni voix (vieux navigateur), la lecture se termine sans erreur', async () => {
    await expect(speak('たべる')).resolves.toBeUndefined()
    await expect(speakFr('manger')).resolves.toBeUndefined()
  })
})

import { buildRecap, keyToDay, kwKey, shortDate } from '../lib/recap'
import { emptyState, type DayStat } from '../lib/state'
import { dayKey } from '../lib/scheduler'

const TODAY = 20_787 // 30 nov. 2026
const stat = (o: Partial<DayStat>): DayStat => ({ n: 0, nw: 0, np: 0, ok: 0, xp: 0, sec: 0, ...o })
function history(days: number) {
  const st = emptyState()
  for (let i = days - 1; i >= 0; i--) {
    const d = TODAY - i
    const prog = (days - i) / days // la mémoire progresse de 64 % à 86 %
    st.daily[dayKey(d)] = { phone: stat({ n: 40, ok: Math.round(40 * (0.64 + 0.22 * prog)), nw: 9, sec: 900 + Math.round(600 * prog) }) }
  }
  return st
}

describe('v1.26 — résumé de fin de séance', () => {
  it('les jours se relisent bien (clé → numéro de jour)', () => {
    expect(keyToDay(dayKey(TODAY))).toBe(TODAY)
    expect(shortDate(TODAY)).toMatch(/30 nov/)
  })

  it('courbe des bonnes réponses par semaine, de la 1re semaine à aujourd\'hui', () => {
    const r = buildRecap(history(84), 520, TODAY)
    expect(r.weeks).toHaveLength(12)
    expect(r.weeks[0].acc).toBeLessThan(r.weeks[11].acc!)
    expect(r.accFirst).toBeLessThan(70)
    expect(r.accNow).toBeGreaterThan(80)
    expect(r.weeks[11].known).toBe(520)
    // la courbe des mots retenus ne redescend jamais
    for (let i = 1; i < r.weeks.length; i++) expect(r.weeks[i].known).toBeGreaterThanOrEqual(r.weeks[i - 1].known)
  })

  it('date estimée du N4 solide (1 190 mots) selon le rythme des 14 derniers jours', () => {
    const r = buildRecap(history(84), 520, TODAY)
    expect(r.pace).toBe(9)
    expect(r.target?.label).toBe('N4 solide')
    expect(r.options[0]).toEqual({ perDay: 9, day: TODAY + Math.ceil(670 / 9), mine: true })
    expect(r.options[1].perDay).toBeGreaterThan(9)
    expect(r.options[2].day).toBeLessThan(r.options[1].day)
  })

  it('les relevés « mots retenus » remplacent la reconstitution quand ils existent', () => {
    const st = history(28)
    st.ach[kwKey(TODAY - 10)] = 300
    const r = buildRecap(st, 520, TODAY)
    expect(r.weeks[2].known).toBe(300)
  })

  it('aucun rythme → pas de date inventée ; débutant tout neuf → pas de plantage', () => {
    const st = history(30)
    for (let i = 0; i < 14; i++) st.daily[dayKey(TODAY - i)].phone.nw = 0
    expect(buildRecap(st, 400, TODAY).options).toEqual([])
    const fresh = buildRecap(emptyState(), 0, TODAY)
    expect(fresh.weeks).toHaveLength(1)
    expect(fresh.target?.label).toBe('N4 solide')
  })
})
