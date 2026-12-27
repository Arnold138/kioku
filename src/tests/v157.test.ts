import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../../package.json'
import sessionSrc from '../lib/kaiwa/session.ts?raw'
import storeSrc from '../lib/store.ts?raw'
import { BayBackdrop } from '../components/Bay'
import { seasonOf } from '../lib/bay'
import { activityOf, LIES, LieWatch, watchOf, type Lies } from '../lib/kaiwa/activities'
import { emptyMemory } from '../lib/kaiwa/memory'
import { goalForYou, goalsFor, needFor, sceneById } from '../lib/kaiwa/scenes'
import { jpLength, MAX_LEN } from '../lib/kaiwa/vocab'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'

describe('v1.57 — le décor suit la saison', () => {
  it('trois mois par saison', () => {
    expect(Array.from({ length: 12 }, (_, m) => seasonOf(m))).toEqual([
      'hiver', 'hiver', 'printemps', 'printemps', 'printemps', 'ete', 'ete', 'ete', 'automne', 'automne', 'automne', 'hiver',
    ])
  })
  it('chaque saison a son dessin, fixe et sans image à charger', () => {
    const html = (['hiver', 'printemps', 'ete', 'automne'] as const).map((season) => renderToStaticMarkup(createElement(BayBackdrop, { season })))
    expect(new Set(html).size).toBe(4)
    for (const h of html) expect(h).not.toMatch(/<animate|<image|<filter|href=|NaN|undefined/)
    expect(html[0]).toContain('bb-snow')
    expect(html[1]).toContain('bb-t0')
    expect(html[2]).toContain('bb-fire')
    expect(html[3]).toContain('bb-fall')
  })
  describe('la date du téléphone choisit', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })
    it('28 décembre : la neige ; 10 avril : les cerisiers', () => {
      vi.setSystemTime(new Date(2026, 11, 28))
      expect(renderToStaticMarkup(createElement(BayBackdrop))).toContain('data-s="hiver"')
      vi.setSystemTime(new Date(2027, 3, 10))
      expect(renderToStaticMarkup(createElement(BayBackdrop))).toContain('data-s="printemps"')
    })
  })
})

describe('v1.57 — « Deux vrais, un faux »', () => {
  const s = sceneById('mensonge')!
  const act = (seed: number, jlpt: 'N5' | 'N4' = 'N5') => activityOf(s, { rep: 1, jlpt, errors: [], seed })!

  it('des phrases assez courtes pour le N5, un seul mensonge, à toutes les places', () => {
    for (const g of LIES) {
      for (const t of [...g.says, g.truth]) expect(jpLength(t), t).toBeLessThanOrEqual(MAX_LEN[2])
      expect(jpLength(`ゲームです！${g.says[0]}`), g.says[0]).toBeLessThanOrEqual(MAX_LEN[2])
      g.more.forEach((m, i) => expect(m.startsWith('tu inventes'), m).toBe(i === g.lie))
      g.keys.forEach((k, i) => expect(g.says[i + 1]).toMatch(k))
    }
    expect(new Set(LIES.map((g) => g.lie)).size).toBe(3)
  })
  it('l’ouverture ne donne pas la réponse, le déroulé la donne à Sora', () => {
    LIES.forEach((g, i) => {
      expect(act(i).start).toContain(g.says[0])
      expect(act(i).start).not.toMatch(/MENSONGE|mensonge/)
      expect(act(i).how).toContain(`「${g.says[g.lie]}」 **← LE MENSONGE**`)
      expect(act(i).game).toBe(g)
    })
  })
  it('l’ancien jeu garde ses devinettes', () => {
    const old = activityOf(sceneById('jeux')!, { rep: 1, jlpt: 'N5', errors: [], seed: 0 })!
    expect(old.how).toContain('Un vrai jeu en 3 manches')
    expect(watchOf(old.game!)).not.toBeInstanceOf(LieWatch)
  })
  it('objectifs : 3 questions en N5, 5 ensuite, et « toi » à l’écran', () => {
    expect(needFor(goalsFor(s, 1, 'N5')[0])).toBe(3)
    expect(needFor(goalsFor(s, 1, 'N4')[0])).toBe(5)
    expect(goalForYou(goalsFor(s, 1, 'N5')[2])).toContain('sur toi')
  })

  const g: Lies = LIES[0]
  it('Kioku suit les phrases, écrites en kana ou en kanji, et ne laisse pas Sora avouer trop tôt', () => {
    const w = new LieWatch(g)
    expect(w.rule()).toContain(g.says[1])
    expect(w.after('22歳です。')).toBeNull()
    expect(w.said).toBe(1)
    expect(w.after('犬を飼っています。')).toContain(g.says[2])
    w.after('次は、自転車が好きです。')
    expect(w.said).toBe(3)
    expect(w.rule()).toContain('うそは どれですか？')
    expect(w.rule()).toContain("ne le révèle pas avant qu'il ait choisi")
    expect(w.stage).toBe(1)
    expect(w.after('せいかい！いぬは いません！')).toContain('Manche 2')
    w.after('つぎは アーノルドさん！')
    expect(w.rule()).toContain("c'est TOI qui cherches")
    expect(w.rule()).not.toContain(g.says[0])
  })
  it('il donne sa langue au chat : la manche 2 commence quand Sora lui passe la main', () => {
    const w = new LieWatch(g)
    w.after('うそは どれですか？')
    w.after('ざんねん！いぬは いません。')
    expect(w.stage).toBe(1)
    w.after('次は、アーノルドさん！')
    expect(w.stage).toBe(2)
  })
  it('ce qu’Arnold invente n’entre jamais dans la mémoire', () => {
    expect(sessionSrc).toContain("if (str('fact') && !(this.o.game && 'says' in this.o.game))")
    expect(act(0).how).toContain("n'appelle jamais remember")
    expect(emptyMemory().facts).toEqual([])
  })
})

describe('v1.57 — données', () => {
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("LS_BACKUP57 = 'kioku:backup:avant-v1.57'")
    expect(storeSrc).toContain('!safeGet(LS_BACKUP57)) safeSet(LS_BACKUP57, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP57\) \?\? safeGet\(LS_BACKUP56\)/)
  })
  it('ancienne sauvegarde et fusion entre appareils : rien ne se perd', () => {
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'm:test': 42 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['m:test']).toBe(42)
    expect(mergeStates(emptyState(), old).ach['m:test']).toBe(42)
    expect(Object.keys(old)).toEqual(Object.keys(sanitize(emptyState())))
  })
})
