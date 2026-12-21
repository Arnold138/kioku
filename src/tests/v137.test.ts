import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import { cleanVoice } from '../lib/kaiwa/audio'
import { hintToCard } from '../lib/kaiwa/result'
import { buildPrompt } from '../lib/kaiwa/prompt'
import { VOYAGE } from '../lib/kaiwa/scenes'
import type { CustomCard } from '../lib/deck'

const RATE = 24000
/** 1 s de « voix » (sinus fort) suivie de 0,6 s de souffle (bruit faible) */
function voiceWithBreath(): ArrayBuffer {
  const n = Math.round(RATE * 1.6)
  const a = new Int16Array(n)
  let seed = 1
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (let i = 0; i < n; i++) {
    a[i] = i < RATE ? Math.round(Math.sin((2 * Math.PI * 220 * i) / RATE) * 0.6 * 0x7fff) : Math.round(rnd() * 0.04 * 0x7fff)
  }
  return a.buffer
}

describe('v1.37 — version', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(3[7-9]|[4-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })
})

describe('v1.37 — plus de souffle en fin de phrase', () => {
  it('coupe le souffle après la dernière syllabe et finit en silence', () => {
    const y = cleanVoice(voiceWithBreath(), RATE)
    expect(y.length).toBeLessThan(RATE * 1.15)
    expect(y.length).toBeGreaterThan(RATE * 0.95)
    expect(Math.abs(y[y.length - 1])).toBeLessThan(0.01)
    expect(Math.abs(y[0])).toBeLessThan(0.01)
  })

  it('ralentit sans perdre la phrase (ゆっくり)', () => {
    const y = cleanVoice(voiceWithBreath(), RATE, 0.82)
    expect(y.length).toBeGreaterThan(RATE * 1.15)
  })

  it('ne casse pas un son très court ou vide', () => {
    expect(cleanVoice(new Int16Array(10).buffer, RATE).length).toBe(10)
    expect(cleanVoice(new ArrayBuffer(0), RATE).length).toBe(0)
  })
})

describe('v1.37 — idées de début de phrase → cartes', () => {
  const h = { start: '僕は東京より…', full: '僕は東京より京都のほうが好きです。', kana: 'ぼくはとうきょうよりきょうとのほうがすきです。', fr: 'Je préfère Kyoto à Tokyo.', point: 'より' }
  it('devient une carte perso normale, avec la phrase complète', () => {
    const c = hintToCard(h, {})!
    expect(c.jp).toBe(h.full)
    expect(c.kana).toBe(h.kana)
    expect(c.fr).toBe(h.fr)
    expect(c.note).toContain('会話')
    expect(c.note).toContain('より')
  })
  it("pas de doublon avec une carte qu'il a déjà", () => {
    const have: Record<string, CustomCard> = { c1: { id: 'c1', jp: '僕は東京より京都のほうが好きです', kana: '', fr: '', t: 1 } }
    expect(hintToCard(h, have)).toBeNull()
  })
  it('idée incomplète ignorée', () => {
    expect(hintToCard({ ...h, full: '' }, {})).toBeNull()
  })
})

describe('v1.37 — Sora plus vivant, consignes jamais dites', () => {
  const p = buildPrompt({ scene: VOYAGE[0], rep: 1, level: 3, nbWords: 780, known: ['水'], targets: [], errors: [], facts: [], mode: 'strict', now: Date.UTC(2026, 11, 20) })
  it('réagir, ne pas répéter sa phrase, relancer', () => {
    expect(p).toContain('Réagis d\'abord')
    expect(p).toContain('Ne répète jamais sa phrase')
  })
  it('ne jamais lire les consignes à voix haute', () => {
    expect(p).toContain('Tu ne les lis jamais')
    expect(p).toContain('reply ne contient que ce que Sora dit à voix haute')
  })
})
