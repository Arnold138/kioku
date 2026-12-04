import { describe, expect, it } from 'vitest'
import { BLOCKS, SECOND_READ_AT, readsTwice, thinkTime } from '../lib/loop'
import { frKey } from '../lib/tts'
import words from '../data/words.json'
import sentences from '../data/sentences.json'

const JA_FILES = new Set(Object.keys(import.meta.glob('../../public/ja2/*.m4a')).map((p) => p.split('/').pop()!))

describe('v1.25 — phrases lues 2 fois', () => {
  it('phrases et blocs oui, mots non', () => {
    expect(readsTwice('phrase')).toBe(true)
    expect(readsTwice('block')).toBe(true)
    expect(readsTwice('miss')).toBe(false)
    expect(readsTwice('new')).toBe(false)
  })
  it('le décompte laisse la place à la 2e lecture (4 s + lecture + 1 s), sans descendre sous le réglage', () => {
    expect(SECOND_READ_AT).toBe(4)
    expect(thinkTime(6, 1.2)).toBe(7) // phrase courte : 4 + 2 + 1
    expect(thinkTime(10, 1.2)).toBe(10) // le réglage choisi reste le minimum
    expect(thinkTime(4, 6.5)).toBe(12) // phrase longue → 12 s
    expect(thinkTime(4, 9.1)).toBe(15)
    expect(thinkTime(4, 40)).toBe(20) // plafond
  })
})

describe('v1.25 — voix japonaise enregistrée', () => {
  it('chaque mot, phrase et bloc a son fichier (clé = ce que l\'app lit : kana, sinon japonais)', () => {
    const texts = [
      ...(words as Array<{ jp: string; kana: string }>).map((w) => w.kana || w.jp),
      ...(sentences as Array<{ jp: string; kana?: string }>).map((s) => s.kana || s.jp),
      ...BLOCKS.map((b) => b.kana),
    ]
    expect(texts.filter((t) => !JA_FILES.has(`${frKey(t)}.m4a`))).toEqual([])
  })
})
