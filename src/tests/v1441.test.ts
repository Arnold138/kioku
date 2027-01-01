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
  it('la note d\'explication donne la correction en français ; s\'il l\'a demandée, jusqu\'à « c\'est bon » (v1.78)', () => {
    const n = explainNote({ heard: '本をかします', explain: 'かします = prêter', correct: '本をかります', fr: "J'emprunte un livre" })
    expect(n).toContain('[Kioku] MODE EXPLICATION')
    expect(n).toContain('本をかります')
    expect(n).toContain('UNIQUEMENT EN FRANÇAIS')
    expect(explainNote({ correct: '本をかります' }, true)).toContain('RESTE EN FRANÇAIS')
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
      expect(p).toContain("tu ne fais pas comme si de rien n'était")
      expect(p).toContain('une phrase **cassée**')
      expect(p).toContain("Tu restes en français tant qu'il n'a pas dit « c'est bon »")
      expect(p).toContain('MODE EXPLICATION')
    })
  }
})

describe('v1.44.1 — correcteur côté serveur', () => {
  it('action check, audio compris, sans réflexion', () => {
    expect(src).toContain("action === 'check'")
    expect(src).toContain('CHECK_SCHEMA')
    expect(src).toMatch(/async function check[\s\S]*?inlineData[\s\S]*?\}, true(, true)?\)/)
  })
})

import { asksHarder, asksEasier, EASY_START } from '../lib/kaiwa/struggle'
import { harderNote } from '../lib/kaiwa/prompt'

describe('v1.44.1 — mode facile par défaut, il monte quand il le demande', () => {
  it('départ en facile', () => {
    expect(EASY_START).toBe(2)
    const p = buildPrompt(ctx({ level: 2 }))
    expect(p).toContain('Tu commences au palier 2 (facile)')
    expect(p).toContain('une seule phrase courte par réplique')
    expect(p).toContain('Tu ne montes jamais de palier de toi-même')
    expect(p).toContain("qui ne va pas avec la situation")
    expect(p).toContain('en restant dans la longueur de son niveau (§0)') // v1.47
  })
  it('« on va un peu plus loin » et « plus simple » à la voix', () => {
    for (const t of ['on va un peu plus loin', 'augmente le niveau', 'plus difficile stp']) expect(asksHarder(t)).toBe(true)
    for (const t of ['plus simple', 'moins vite', "c'est trop dur"]) expect(asksEasier(t)).toBe(true)
    expect(asksHarder('ピザをください')).toBe(false)
    expect(asksEasier("c'est bon")).toBe(false)
  })
  it('Sora confirme en français quand le niveau monte', () => {
    expect(harderNote(3)).toContain("j'augmente un peu le niveau")
    expect(harderNote(3)).toContain('palier 3')
  })
  it('le correcteur reprend aussi une formule hors situation', () => {
    expect(src).toContain('はじめまして à un serveur')
  })
})

import { glossFits } from '../lib/kaiwa/api'

describe('v1.44.1 — toucher un mot de Sora', () => {
  it('les morceaux doivent redonner la phrase, sinon affichage normal', () => {
    expect(glossFits('ピザですね。', [{ s: 'ピザ', r: 'ぴざ' }, { s: 'です', r: 'です' }, { s: 'ね', r: 'ね' }, { s: '。', r: '' }])).toBe(true)
    expect(glossFits('ピザですね。', [{ s: 'ピザ', r: 'ぴざ' }])).toBe(false)
    expect(glossFits('ピザ', [])).toBe(false)
  })
  it('action gloss côté serveur, rapide', () => {
    expect(src).toContain("action === 'gloss'")
    expect(src).toMatch(/async function gloss[\s\S]*?\}, true(, true)?\)/)
  })
})
