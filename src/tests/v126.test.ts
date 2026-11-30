import { describe, expect, it } from 'vitest'
import { frKey, speak, speakFr } from '../lib/tts'
import blocks from '../data/blocks.json'
import gloss from '../data/gloss.json'

const JA_FILES = new Set(Object.keys(import.meta.glob('../../public/ja/*.m4a')).map((p) => p.split('/').pop()!))

describe('v1.26 — Ryūsei partout', () => {
  it('les blocs des phrases, leurs variantes et les mots qu\'on touche ont aussi leur son', () => {
    const texts = new Set<string>()
    for (const sb of Object.values(blocks as Record<string, { b: string[][]; v?: { kana: string } }>)) {
      for (const b of sb.b) texts.add(b[1])
      if (sb.v) texts.add(sb.v.kana)
    }
    for (const ws of Object.values(gloss as Record<string, string[][]>)) for (const w of ws) if (w[1].trim()) texts.add(w[1])
    const missing = [...texts].filter((t) => t.trim() && !JA_FILES.has(`${frKey(t)}.m4a`))
    expect(missing).toEqual([])
  })

  it('sans lecteur audio ni voix (vieux navigateur), la lecture se termine sans erreur', async () => {
    await expect(speak('たべる')).resolves.toBeUndefined()
    await expect(speakFr('manger')).resolves.toBeUndefined()
  })
})
