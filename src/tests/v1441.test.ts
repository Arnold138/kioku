import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, explainNote, resumeNote, type PromptCtx } from '../lib/kaiwa/prompt'
import { asksExplain, saysDone, needsPause } from '../lib/kaiwa/struggle'
import { VOYAGE } from '../lib/kaiwa/scenes'
import src from '../../supabase/functions/kaiwa/index.ts?raw'

const ctx = (p: Partial<PromptCtx> = {}): PromptCtx => ({ scene: VOYAGE[0], rep: 1, level: 3, nbWords: 790, known: ['水'], targets: [], errors: [], facts: [], mode: 'fluide', now: Date.UTC(2026, 11, 22), ...p })

describe('v1.44.1 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(4[4-9]|[5-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.44.1 — le code « explique » / « c\'est bon »', () => {
  it('reconnaît une demande d\'explication', () => {
    for (const t of ['Tu peux me réécrire en français ?', 'explique-moi', 'pourquoi ?', "j'ai pas compris", 'en francais stp']) expect(asksExplain(t)).toBe(true)
    for (const t of ['窓のそばに座りたいです', 'はい、二人です']) expect(asksExplain(t)).toBe(false)
  })
  it('reconnaît « c\'est bon »', () => {
    for (const t of ["C'est bon", "ok j'ai compris", 'on reprend', "d'accord", 'cest bon']) expect(saysDone(t)).toBe(true)
    for (const t of ['窓のそばに座りたいです', 'attends, je réfléchis']) expect(saysDone(t)).toBe(false)
  })
  it('pause seulement pour une vraie erreur en japonais', () => {
    expect(needsPause({ lang: 'ja', verdict: 'big', correct: '本を借ります' })).toBe(true)
    expect(needsPause({ lang: 'ja', verdict: 'small', correct: 'x' })).toBe(false)
    expect(needsPause({ lang: 'fr', verdict: 'big', correct: 'x' })).toBe(false)
    expect(needsPause({ lang: 'ja', verdict: 'big' })).toBe(false)
    expect(needsPause(null)).toBe(false)
  })
})

describe('v1.44.1 — consignes de Sora', () => {
  it('la note d\'explication donne la correction et impose le français jusqu\'à « c\'est bon »', () => {
    const n = explainNote({ heard: '本をかします', explain: 'かします = prêter', correct: '本をかります', fr: "J'emprunte un livre" })
    expect(n).toContain('[Kioku] MODE EXPLICATION')
    expect(n).toContain('本をかります')
    expect(n).toContain('UNIQUEMENT EN FRANÇAIS')
    expect(n).toContain('RESTE EN FRANÇAIS')
    expect(n).toContain("Ne lui dis surtout pas que c'était bon")
    expect(explainNote(undefined, true)).toContain('demande une explication')
  })
  it('la note de reprise ramène au japonais au même moment', () => {
    const n = resumeNote(2)
    expect(n).toContain('Repasse en japonais')
    expect(n).toContain('palier 2')
  })
  for (const mode of ['fluide', 'strict'] as const) {
    it(`le prompt reprend les phrases fausses même comprises (${mode})`, () => {
      const p = buildPrompt(ctx({ mode }))
      expect(p).toContain("même si tu l'as comprise")
      expect(p).toContain('compréhensible mais incorrecte')
      expect(p).toContain("Tu restes en français tant qu'il n'a pas dit « c'est bon »")
      expect(p).toContain('MODE EXPLICATION')
    })
  }
})

describe('v1.44.1 — correcteur côté serveur', () => {
  it('action check, audio compris, sans réflexion', () => {
    expect(src).toContain("action === 'check'")
    expect(src).toContain('CHECK_SCHEMA')
    expect(src).toMatch(/async function check[\s\S]*?inlineData[\s\S]*?\}, true\)/)
  })
})
