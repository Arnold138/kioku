import { describe, expect, it } from 'vitest'
import jaIndex from '../../public/ja2/index.json'
import frIndex from '../../public/fr/index.json'
import { cachedClip, downloadVoices, fetchClip } from '../lib/voicecache'
import { speak } from '../lib/tts'

const files = (lang: 'ja' | 'fr') => Object.keys(lang === 'ja' ? import.meta.glob('../../public/ja2/*.m4a') : import.meta.glob('../../public/fr/*.m4a')).map((p) => p.split('/').pop()!.slice(0, -4)).sort()

describe('v1.27 — voix sans réseau', () => {
  it('la liste des sons correspond exactement aux fichiers (tout sera téléchargé)', () => {
    expect([...(jaIndex as string[])].sort()).toEqual(files('ja'))
    expect([...(frIndex as string[])].sort()).toEqual(files('fr'))
    expect((jaIndex as string[]).length).toBeGreaterThan(4400)
  })

  it('sans cache ni réseau, rien ne bloque : on répond vite « pas de son »', async () => {
    const t0 = Date.now()
    expect(await cachedClip('ja', 'ja/x.m4a')).toBeNull()
    expect(await fetchClip('ja', 'http://127.0.0.1:9/ja/x.m4a', 500)).toBeNull()
    await speak('たべる')
    expect(Date.now() - t0).toBeLessThan(4000)
  })

  it('le téléchargement des voix ne plante pas sur un appareil sans cache', async () => {
    const p = await downloadVoices()
    expect(p.running).toBe(false)
  })
})
