import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { drillCards } from '../lib/kaiwa/cardrill'
import { sanitizeMemory } from '../lib/kaiwa/memory'
import { castOf, GROUPS, PLACES, withPlace } from '../lib/kaiwa/places'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { ALL_SCENES, needFor, sceneById, sceneOfDay, VOYAGE, type Rep } from '../lib/kaiwa/scenes'
import { checkReply, jpLength, MAX_LEN } from '../lib/kaiwa/vocab'
import { isKana } from '../lib/romaji'

const prompt = (id: string, rep: Rep = 1, mode: 'fluide' | 'strict' = 'fluide') =>
  buildPrompt({ scene: sceneById(id)!, rep, played: rep - 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode, now: 0, jlpt: 'N5' } as PromptCtx)

describe('v1.50 — version et sauvegarde', () => {
  it('version identique partout, copie avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.50'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP50) ?? safeGet(LS_BACKUP491)')
  })
  it('les 8 anciennes scènes gardent leur identifiant : la progression reste', () => {
    expect(VOYAGE.slice(0, 8).map((s) => s.id)).toEqual(['resto-kyoto', 'ryokan-hakone', 'gare-shinkansen', 'konbini', 'chemin-kyoto', 'pharmacie', 'objet-perdu', 'osaka-takoyaki'])
    const m = sanitizeMemory({ v: 1, t: 1, reps: { libre: 5, 'resto-kyoto': 5, 'gare-shinkansen': 1 }, errs: {}, facts: [], sessions: [] })
    expect(m.reps).toEqual({ libre: 5, 'resto-kyoto': 5, 'gare-shinkansen': 1 })
    expect(sceneOfDay(m.reps).id).toBe('gare-shinkansen')
  })
})

describe('v1.50 — chaque lieu est complet', () => {
  it('un lieu par scène de voyage, un groupe connu, aucun groupe vide', () => {
    expect(Object.keys(PLACES).sort()).toEqual(VOYAGE.map((s) => s.id).sort())
    expect(new Set(ALL_SCENES.map((s) => s.id)).size).toBe(ALL_SCENES.length)
    for (const g of GROUPS) expect(Object.values(PLACES).some((p) => p.group === g.id), g.id).toBe(true)
    for (const p of Object.values(PLACES)) expect(GROUPS.map((g) => g.id)).toContain(p.group)
  })
  it('4 vraies phrases par lieu, assez courtes pour le N5, avec une lecture en kana', () => {
    for (const [id, p] of Object.entries(PLACES)) {
      expect(p.hear, id).toHaveLength(4)
      for (const [jp, kana, fr] of p.hear) {
        expect(jpLength(jp), jp).toBeLessThanOrEqual(MAX_LEN[2])
        expect(isKana(kana.replace(/[、！\s]/g, '')), kana).toBe(true)
        expect(fr.length).toBeGreaterThan(2)
      }
    }
  })
  it("une phrase du lieu n'est jamais signalée à Sora comme trop difficile", () => {
    for (const [id, p] of Object.entries(PLACES)) for (const [jp] of p.hear) expect(checkReply(jp, 2, withPlace(new Set(), id)).ok, jp).toBe(true)
    const runs = new Set(['水'])
    withPlace(runs, 'ramen')
    expect([...runs]).toEqual(['水'])
    expect(withPlace(runs, 'libre')).toBe(runs)
  })
  it('sans réseau en voiture, chaque lieu a des phrases à réviser', () => {
    for (const s of VOYAGE) expect(drillCards(s.id).length, s.id).toBeGreaterThan(10)
  })
})

describe('v1.50 — Sora y est', () => {
  it('personnage, déroulé, prix et vraies phrases sont dans le prompt, dans les deux modes', () => {
    for (const s of VOYAGE) for (const m of ['fluide', 'strict'] as const) {
      const p = prompt(s.id, 1, m), pl = PLACES[s.id]
      for (const t of [pl.who[0], pl.steps, pl.facts, pl.hear[0][0], 'Tu restes dans cette scène']) expect(p).toContain(t)
      expect(p).not.toContain('undefined')
    }
  })
  it('le personnage change à la mission suivante', () => {
    const p = PLACES.ramen
    expect(castOf(p, 1)).not.toBe(castOf(p, 2))
    expect(castOf(p, 3)).toBe(castOf(p, 1))
    expect(prompt('ramen', 2)).toContain(p.who[1])
    expect(prompt('ramen', 2)).not.toContain(p.who[0])
  })
  it('parler de soi est permis dans une rencontre, pas au guichet', () => {
    expect(prompt('bar')).toContain("C'est une rencontre")
    expect(prompt('bar')).not.toContain('Pas de météo')
    expect(prompt('gare-shinkansen')).toContain('Pas de météo')
    expect(needFor("Raconter ce qu'on a visité")).toBe(3)
  })
  it('les autres séances ne reçoivent aucun lieu', () => {
    for (const id of ['libre', 'debat', 'jeux', 'particules', 'histoire']) expect(prompt(id)).not.toContain("Fais-lui croire qu'il y est")
  })
})
