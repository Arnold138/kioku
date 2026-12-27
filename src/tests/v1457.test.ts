import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import storeSrc from '../lib/store.ts?raw'
import { buildPrompt } from '../lib/kaiwa/prompt'
import { emptyMemory, sanitizeMemory } from '../lib/kaiwa/memory'
import { ALL_SCENES, goalsFor, repLabel, repOf, twistFor, VOYAGE, type Rep } from '../lib/kaiwa/scenes'

const ALL: Rep[] = [1, 2, 3, 4, 5, 6]
const prompt = (played: number) => buildPrompt({ scene: VOYAGE[0], rep: repOf(played), played, level: 2, nbWords: 10, known: [], targets: [], errors: [], facts: [], mode: 'fluide', now: Date.UTC(2026, 11, 24) } as unknown as Parameters<typeof buildPrompt>[0])

describe('v1.45.7 — version et sauvegarde', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("safeGet(LS_BACKUP457) ?? safeGet(LS_BACKUP456)")
  })
  it('une ancienne mémoire garde ses parties jouées', () => {
    expect(sanitizeMemory({ ...emptyMemory(), reps: { 'resto-kyoto': 5 } }).reps['resto-kyoto']).toBe(5)
  })
})

describe('v1.45.7 — missions', () => {
  it('39 scènes de voyage (8 + 16 en v1.50 + 15 en v1.54), 6 missions de 3 objectifs et 6 imprévus, tous différents', () => {
    expect(VOYAGE).toHaveLength(39)
    for (const s of VOYAGE) {
      const goals = ALL.flatMap((r) => goalsFor(s, r))
      expect(new Set(goals).size, s.id).toBe(18)
      expect(new Set(ALL.map((r) => twistFor(s, r))).size, s.id).toBe(6)
    }
  })
  it('les autres séances ont toujours leurs objectifs, quelle que soit la partie', () => {
    for (const s of ALL_SCENES) for (const r of ALL) expect(goalsFor(s, r)).toHaveLength(3)
  })
  it('1, 2, 3, puis du nouveau, jamais deux fois de suite la même', () => {
    const seq = Array.from({ length: 14 }, (_, i) => repOf(i))
    expect(seq).toEqual([1, 2, 3, 4, 5, 6, 4, 5, 6, 1, 2, 3, 4, 5])
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1])
    expect([repOf(-1), repOf(NaN)]).toEqual([1, 1])
  })
  it('étiquette à l’écran', () => {
    expect([0, 2, 3, 9].map(repLabel)).toEqual(['Répétition 1 / 3', 'Répétition 3 / 3', 'Nouvelle mission', 'Nouvelle mission'])
  })
  it('Sora sait que la mission a changé', () => {
    expect(prompt(0)).toContain('première fois')
    expect(prompt(1)).toContain('mêmes moments-clés')
    const p = prompt(5)
    expect(p).toContain('déjà joué cette scène 5 fois')
    expect(p).not.toContain('mêmes moments-clés')
    for (const g of goalsFor(VOYAGE[0], 6)) expect(p).toContain(g)
    expect(p).toContain(twistFor(VOYAGE[0], 6)!)
  })
})
