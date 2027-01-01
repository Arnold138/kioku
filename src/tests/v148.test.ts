import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import home from '../components/Home.tsx?raw'
import kaiwa from '../components/Kaiwa.tsx?raw'
import prompt from '../lib/kaiwa/prompt.ts?raw'
import { APP_VERSION } from '../lib/store'
import { DEFAULT_SETTINGS } from '../lib/state'
import { bayHello, bayLight } from '../lib/bay'
import { ALL_SCENES, goalForYou, goalsFor, needFor, type Rep } from '../lib/kaiwa/scenes'

describe('v1.48 — version et sauvegarde', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.48'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP48) ?? safeGet(LS_BACKUP472)')
  })
  it('aucun nouveau réglage dans la sauvegarde (un ancien appareil ne perd rien)', () => {
    expect(Object.keys(DEFAULT_SETTINGS).some((k) => /bay|baie/i.test(k))).toBe(false)
  })
})

describe("v1.48 — la lumière de l'accueil", () => {
  it("suit l'heure", () => {
    expect([0, 4, 5, 8, 9, 16, 17, 19, 20, 23].map((h) => bayLight('auto', h))).toEqual(['nuit', 'nuit', 'aube', 'aube', 'jour', 'jour', 'soir', 'soir', 'nuit', 'nuit'])
    expect(bayLight(undefined, 12)).toBe('jour')
  })
  it('respecte le réglage Ciel', () => {
    expect(bayLight('nuit', 12)).toBe('nuit')
    expect(bayLight('aube', 23)).toBe('aube')
  })
  it('dit bonjour en japonais', () => {
    expect([3, 7, 13, 18].map(bayHello)).toEqual(['こんばんは', 'おはよう', 'こんにちは', 'こんばんは'])
  })
})

describe("v1.48 — l'accueil", () => {
  it("Sora d'abord, Réviser ensuite", () => {
    const sora = home.indexOf('Parler avec Sora'), rev = home.indexOf('className="bay-rev"')
    expect(sora).toBeGreaterThan(0)
    expect(rev).toBeGreaterThan(sora)
  })
  it("la chambre n'est montée que quand on l'ouvre", () => {
    expect(home).toContain("useState<'off' | 'on' | 'out'>('off')")
    expect(home.indexOf('<RoomScene')).toBeGreaterThan(home.indexOf("{room !== 'off' && ("))
  })
})

describe("v1.48 — l'écran Sora", () => {
  // v1.76 : Arnold a choisi trois boutons (Voyage, Discuter, Jouer) à la place des trois titres
  it('discuter, puis les thèmes', () => {
    const at = ['<b>Discussion libre</b>', 'className="sp-fam"', "family === 'voyage' && <div", "family === 'jeux' && <div"].map((t) => kaiwa.lastIndexOf(t))
    expect(at[0]).toBeGreaterThan(0)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })
  it('les objectifs affichés disent « tu », ceux donnés à Sora ne changent pas', () => {
    const learner = /qu'il (?!y a)|\b(son|sa|ses) |\bil (a|est|peut|doit|l'a) /
    const allowed = new Set(['Dire où il est', "Dire ce qu'il fait"]) // le personnage de l'histoire, pas Arnold
    for (const s of ALL_SCENES) for (const j of ['N5', 'N4', 'N3'] as const) for (const r of [1, 2, 3, 4, 5, 6] as Rep[]) for (const g of goalsFor(s, r, j)) {
      if (!allowed.has(g)) expect(goalForYou(g)).not.toMatch(learner)
    }
    expect(goalForYou('Raconter sa journée')).toBe('Raconter ta journée')
    expect(goalForYou('Payer par carte')).toBe('Payer par carte')
    expect(needFor('Raconter sa journée')).toBe(3)
    expect(prompt).not.toContain('goalForYou')
  })
})
