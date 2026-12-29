import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import homeSrc from '../components/Home.tsx?raw'
import kaiwaSrc from '../components/Kaiwa.tsx?raw'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { VOYAGE } from '../lib/kaiwa/scenes'
import { errandOf, mouthOf, PERSONAS, personaOf } from '../lib/kaiwa/persona'
import { drawScene } from '../components/personaArt'
import { Persona } from '../components/Persona'

describe('v1.67 — Sora au comptoir', () => {
  it('cinq thèmes qui existent ; la bulle partout ailleurs', () => {
    const ids = new Set(VOYAGE.map((s) => s.id))
    expect(Object.keys(PERSONAS)).toHaveLength(5)
    for (const id of Object.keys(PERSONAS)) expect([id, ids.has(id)]).toEqual([id, true])
    for (const id of ['libre', 'taxi', 'constructor']) expect(personaOf(id)).toBeNull()
  })
  it('il se retourne pour apporter ou pour encaisser', () => {
    for (const t of ['かしこまりました。少々お待ちください。', 'お水ですね。今、お持ちします！', 'では、お弁当を温めますね。', 'お待たせしました。ラーメンです。', 'こちらが鍵です。']) expect([t, errandOf(t)]).toEqual([t, 'bring'])
    for (const t of ['五百二十円です。', '520円になります。', 'お会計は千円です。', '千円、お預かりします。', 'レシートです。']) expect([t, errandOf(t)]).toEqual([t, 'pay'])
  })
  it('une question, une explication ou un simple mot ne le font pas se retourner', () => {
    for (const t of ['', 'いらっしゃいませ。何名様ですか。', 'お会計は別々ですか？', 'お弁当は温めますか。', '袋をお持ちしますか？', 'おすすめは豚骨です。', "Pour dire « un instant », dis ça."]) expect([t, errandOf(t)]).toEqual([t, null])
  })
  it('la bouche suit le volume', () => {
    expect([0, 0.1, 0.3].map((v) => mouthOf(v, 7))).toEqual([0, 1, 2])
    for (let i = 0; i < 9; i++) expect([3, 4, 5]).toContain(mouthOf(0.8, i))
  })
  it('les dessins : complets, légers, sans image ni script', () => {
    for (const p of ['resto', 'konbini', 'ryokan'] as const) {
      const d = drawScene(p, 'やきとり')
      expect(d).not.toMatch(/undefined|NaN|[①②③④]|<script|<image|href|https?:/)
      expect(d.match(/<svg/g)!.length).toBe(d.match(/<\/svg>/g)!.length)
      expect(d.length).toBeLessThan(30_000)
      if (p === 'resto') for (const c of 'やきとり') expect(d).toContain(`>${c}</text>`)
      const ids = [...d.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
      expect(new Set(ids).size).toBe(ids.length)
      for (const [, u] of d.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(u)
    }
  })
  it('se dessine, et devient un petit portrait quand il faut de la place', () => {
    const draw = (small: boolean) => renderToStaticMarkup(createElement(Persona, { place: 'konbini', status: 'speaking', small, voice: () => 0 }))
    expect(draw(false)).toContain('data-mood="speaking"')
    expect(draw(false)).not.toContain('data-small')
    expect(draw(true)).toContain('data-small')
  })
  it('ne pèse ni sur le démarrage, ni sur les autres thèmes', () => {
    expect(storeSrc + homeSrc).not.toMatch(/ersona/)
    expect(kaiwaSrc).toContain("lazy(() => import('./Persona')")
    expect(kaiwaSrc).not.toMatch(/from '\.\/(Persona|personaArt)'/)
  })
})

describe('v1.67 — la sauvegarde', () => {
  it('version et copie de sécurité', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP67)) safeSet(LS_BACKUP67, raw)')
    expect(storeSrc).toMatch(/getBackup = .*=> safeGet\(LS_BACKUP67\) \?\? safeGet\(LS_BACKUP661\)/)
  })
  it('ancienne sauvegarde et fusion entre appareils : rien ne change', () => {
    const old = sanitize(JSON.parse(JSON.stringify({ ...emptyState(), ach: { 'an:1': 5 } })))
    expect(old.v).toBe(1)
    expect(mergeStates(old, emptyState()).ach['an:1']).toBe(5)
    expect(mergeStates(emptyState(), old).ach['an:1']).toBe(5)
  })
})
