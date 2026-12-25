import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import kaiwa from '../components/Kaiwa.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { buildPrompt, type PromptCtx } from '../lib/kaiwa/prompt'
import { goalsFor, sceneById } from '../lib/kaiwa/scenes'

const prompt = (id: string, mode: 'fluide' | 'strict' = 'fluide') =>
  buildPrompt({ scene: sceneById(id)!, rep: 1, level: 2, nbWords: 3, known: ['水'], targets: [], errors: [], facts: [], mode, now: 0, jlpt: 'N5' } as PromptCtx)

describe('v1.49.1 — la discussion libre', () => {
  it('version identique partout, copie avant la mise à jour', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.49.1'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP491) ?? safeGet(LS_BACKUP49)')
  })
  it('le bouton est en haut, dit ce qu’on y fait, et n’attend pas le serveur', () => {
    expect(kaiwa).toContain('Raconte ta journée, parle de tout et de rien')
    expect(kaiwa).toContain('const canTalk = canGo || (!p.status && !p.statusErr)')
    expect(kaiwa).toContain('onClick={() => p.talk()} disabled={!canTalk}')
  })
  it('Sora parle en ami, sans rôle, dans les deux modes ; les scènes gardent leur rôle', () => {
    for (const m of ['fluide', 'strict'] as const) {
      const p = prompt('libre', m)
      expect(p).toContain('deux amis au téléphone')
      expect(p).toContain("c'est lui qui choisit le sujet")
      expect(p).toContain('comme un ami qui appelle, au palier')
      expect(p).not.toContain('en jouant ton rôle, au palier')
      expect(prompt('resto-kyoto', m)).toContain('en jouant ton rôle, au palier')
      expect(prompt('resto-kyoto', m)).not.toContain('deux amis au téléphone')
    }
  })
  it('ce qu’il raconte est toujours compté au bilan', () => {
    expect(goalsFor(sceneById('libre')!, 1, 'N5')).toHaveLength(3)
  })
})
