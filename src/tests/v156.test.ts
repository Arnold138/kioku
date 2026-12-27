import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
// @ts-expect-error : pas de types Node dans le projet, et « ?raw » rend un texte vide pour le CSS
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import exo from '../components/ExoScreen.tsx?raw'
import kaiwa from '../components/Kaiwa.tsx?raw'
import loop from '../components/LoopPlayer.tsx?raw'
import recap from '../components/Recap.tsx?raw'
import study from '../components/Study.tsx?raw'
import storeSrc from '../lib/store.ts?raw'
import { BayBackdrop } from '../components/Bay'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'

const css: string = readFileSync('src/styles.css', 'utf8')

describe('v1.56 — la baie derrière les cartes et les phrases', () => {
  it('chaque écran de révision a le fond, avec les couleurs qui vont avec', () => {
    for (const [src, n] of [[study, 3], [exo, 1], [recap, 1]] as const) {
      expect(src.match(/className="study neon[^"]*on-bay"/g)).toHaveLength(n)
      expect(src.match(/<BayBackdrop \/>/g)).toHaveLength(n)
    }
  })
  it('Sora et l’écoute en boucle ne changent pas', () => {
    for (const src of [kaiwa, loop]) expect(src).not.toMatch(/on-bay|BayBackdrop/)
  })
  it('le décor est fixe : ni animation, ni flou, ni image à charger', () => {
    const html = renderToStaticMarkup(createElement(BayBackdrop))
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toMatch(/<animate|<image|<filter|href=/)
    const rules = css.match(/\.bay-back[^{]*\{[^}]*\}/g)!.join()
    expect(rules).not.toMatch(/animation|filter|url\(/)
  })
  it('il ne prend pas les touchers', () => {
    expect(css).toMatch(/\.bay-back \{[^}]*pointer-events: none/)
  })
})

describe('v1.56 — données', () => {
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("LS_BACKUP56 = 'kioku:backup:avant-v1.56'")
    expect(storeSrc).toContain('!safeGet(LS_BACKUP56)) safeSet(LS_BACKUP56, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP56\) \?\? safeGet\(LS_BACKUP55\)/)
  })
  it('ancienne sauvegarde et fusion entre appareils : rien ne se perd', () => {
    const s = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'm:test': 42 } })))
    expect(s.v).toBe(1)
    expect(s.ach['m:test']).toBe(42)
    expect(mergeStates(s, emptyState()).ach['m:test']).toBe(42)
    expect(mergeStates(emptyState(), s).ach['m:test']).toBe(42)
    expect(Object.keys(s)).toEqual(Object.keys(sanitize(emptyState())))
  })
})
