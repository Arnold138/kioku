import { describe, expect, it } from 'vitest'
import { APP_VERSION } from '../lib/store'
import pkg from '../../package.json'
import { buildPrompt } from '../lib/kaiwa/prompt'
import { VOYAGE } from '../lib/kaiwa/scenes'
import { clampLevel } from '../lib/kaiwa/level'
import { emptyMemory, sanitizeMemory } from '../lib/kaiwa/memory'
import { applyToMemory } from '../lib/kaiwa/result'
import { shouldSend } from '../components/Kaiwa'
import type { Snapshot } from '../lib/kaiwa/session'

const NOW = Date.UTC(2026, 11, 20, 20)
const base = { scene: VOYAGE[0], rep: 1 as const, level: clampLevel(3), nbWords: 780, known: ['駅'], targets: [], errors: [], facts: [], now: NOW }

describe('v1.37 — 会話 à l\'écrit', () => {
  it('version identique partout', () => {
    expect(pkg.version).toBe('1.37.0')
    expect(APP_VERSION).toBe(pkg.version)
  })

  it('le prompt écrit garde tout le prompt Strict et ajoute les règles de l\'écrit', () => {
    const voice = buildPrompt({ ...base, mode: 'strict' })
    const written = buildPrompt({ ...base, mode: 'strict', written: true })
    expect(written.startsWith(voice)).toBe(true)
    expect(written).toContain("À l'écrit")
    expect(written).toContain('Pas de règle de silence')
    expect(written).toContain('rōmaji')
    expect(voice).not.toContain("### 9. À l'écrit")
  })

  it('Entrée envoie, sauf pendant la conversion du clavier japonais', () => {
    expect(shouldSend({ key: 'Enter', shiftKey: false })).toBe(true)
    expect(shouldSend({ key: 'Enter', shiftKey: false, isComposing: true })).toBe(false)
    expect(shouldSend({ key: 'Enter', shiftKey: false, keyCode: 229 })).toBe(false)
    expect(shouldSend({ key: 'Enter', shiftKey: true })).toBe(false)
    expect(shouldSend({ key: 'a', shiftKey: false })).toBe(false)
  })

  it('une séance écrite est notée « ecrit » dans la mémoire du tuteur', () => {
    const snap: Snapshot = { status: 'ended', lines: [{ id: 1, who: 'me', text: '二人です' }], level: 3, goals: [1], errors: [{ type: 'particule', point: 'に/で', said: 'x', correct: 'y', fr: 'z', explain: 'w', line: 1 }], successes: [], facts: [], newWord: null, elapsed: 400, maxSec: 2700, hearing: false, peak: 0, sceneEnded: false }
    const m = applyToMemory(emptyMemory(), snap, VOYAGE[0].id, 'ecrit', NOW)
    expect(m.sessions[0].mode).toBe('ecrit')
    expect(m.reps[VOYAGE[0].id]).toBe(1)
    expect(sanitizeMemory(JSON.parse(JSON.stringify(m))).sessions[0].mode).toBe('ecrit')
  })
})
