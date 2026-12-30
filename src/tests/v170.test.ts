// @ts-expect-error : pas de types Node dans le projet, et « ?raw » rend un texte vide pour le CSS
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import homeSrc from '../components/Home.tsx?raw'
import voices from '../../public/ja2/index.json'
import { APP_VERSION, useStore } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { mixActs } from '../lib/rounds'
import { drawMoves, FEELS, MOVE_N, moveEases, moveEntries, MOVING } from '../lib/moves'
import { askLines, ASKS, drawAsks, markOf, passes, WHO, WHOM_N, whomEases, whomEntries } from '../lib/whom'
import { signEases } from '../lib/signs'
import { GAMES } from '../components/ModeSheet'

const css: string = readFileSync('src/styles.css', 'utf8')
const KANA = /^[\u3041-\u3096\u30a1-\u30fc、。？ ]+$/
const have = new Set(voices as string[])

describe('v1.70 — Les mots qui bougent', () => {
  it('24 mots, 6 par famille, chacun avec son mouvement, sa phrase et sa voix', () => {
    expect(new Set(MOVING.map((m) => m.word)).size).toBe(24)
    for (const f of FEELS) expect(MOVING.filter((m) => m.p === f.id)).toHaveLength(6)
    for (const m of MOVING) {
      expect(m.kana).toMatch(KANA)
      expect([m.word, m.kana.includes(m.word), m.jp.includes(m.word)]).toEqual([m.word, true, true])
      expect(new Set(m.acts).size).toBe(3)
      expect([m.word, have.has(frKey(m.kana))]).toEqual([m.word, true])
      const anim = m.move === 'jitter' ? 'mv-shake' : `mv-${m.move}`
      expect([m.move, css.includes(`.mv-${m.move} i { animation-name: ${anim};`), css.includes(`@keyframes ${anim} `)]).toEqual([m.move, true, true])
    }
  })
  it('les mouvements ne touchent que transform et opacity, et s’arrêtent si on réduit les animations', () => {
    for (const l of css.split('\n').filter((x) => x.startsWith('@keyframes mv-'))) {
      expect([...l.slice(l.indexOf('{')).matchAll(/([a-z-]+):/g)].map((m) => m[1]).filter((p) => p !== 'transform' && p !== 'opacity')).toEqual([])
    }
    expect(css).toContain('@media (prefers-reduced-motion: reduce) { .mq-word i { animation: none; } }')
  })
  it('une partie : deux par famille, une seule bonne réponse', () => {
    for (let i = 0; i < 50; i++) {
      const g = drawMoves(moveEases({}))
      expect(new Set(g).size).toBe(MOVE_N)
      for (const f of FEELS) expect(g.filter((m) => m.p === f.id)).toHaveLength(2)
    }
    expect(mixActs(MOVING[0].acts).filter((a) => a.ok).map((a) => a.t)).toEqual([MOVING[0].acts[0]])
  })
})

describe('v1.70 — À qui tu parles ?', () => {
  it('15 situations, trois phrases différentes, chacune avec sa voix', () => {
    expect(ASKS).toHaveLength(45)
    for (const a of ASKS) {
      expect(a.lines.map((l) => l.who)).toEqual(WHO.map((w) => w.id))
      expect(new Set(a.lines.map((l) => l.kana)).size).toBe(3)
      for (const l of a.lines) { expect(l.kana).toMatch(KANA); expect([l.jp, have.has(frKey(l.kana))]).toEqual([l.jp, true]) }
      // l'ami en forme courte, les deux autres en forme polie
      expect(a.lines[0].kana).not.toMatch(/です|ます|ました|ません|ください/)
      for (const l of a.lines.slice(1)) expect([l.kana, /です|ます|ました|ません|ください/.test(l.kana)]).toEqual([l.kana, true])
    }
  })
  it('trop poli avec une inconnue passe, trop distant avec un ami ou trop direct ne passe pas', () => {
    expect(WHO.map((w) => markOf(w.id, w.id))).toEqual(['ok', 'ok', 'ok'])
    expect(markOf('inconnu', 'patron')).toBe('plus')
    expect(markOf('ami', 'inconnu')).toBe('distant')
    expect(markOf('ami', 'patron')).toBe('distant')
    expect(markOf('patron', 'inconnu')).toBe('direct')
    expect(markOf('inconnu', 'ami')).toBe('direct')
    expect((['ok', 'plus', 'distant', 'direct'] as const).map(passes)).toEqual([true, true, false, false])
  })
  it('une partie : huit situations différentes, et les trois personnes', () => {
    for (let i = 0; i < 2000; i++) {
      const g = drawAsks(whomEases({}))
      expect(new Set(g.map((a) => a.ctx)).size).toBe(WHOM_N)
      for (const w of WHO) expect(g.filter((a) => a.p === w.id).length).toBeGreaterThanOrEqual(2)
    }
    expect(askLines(ASKS[0])).toHaveLength(3)
  })
})

describe('v1.70 — rangement et sauvegarde', () => {
  beforeEach(() => { useStore.setState({ state: emptyState() }) })
  it('dans Jeux, chargés seulement à l’ouverture', () => {
    expect(GAMES.slice(0, 2).map((g) => g.id)).toEqual(['whom', 'moves'])
    expect(homeSrc).toContain("lazy(() => import('./WhomGame')")
    expect(homeSrc).toContain("lazy(() => import('./MoveGame')")
    expect(storeSrc).not.toMatch(/(bougent|aqui)\.json|from '\.\/(moves|whom|rounds)'/)
  })
  it('une partie finie : historique à part, cartes intactes', () => {
    const { cards } = useStore.getState().state
    useStore.getState().recordGame(whomEntries([{ p: 'ami', ok: true }, { p: 'patron', ok: false }], 7), 2, 50)
    useStore.getState().recordGame(moveEntries([{ p: 'corps', ok: true }], 8), 2, 50)
    const s = useStore.getState().state
    expect(s.cards).toEqual(cards)
    expect(s.ach).toMatchObject({ 'qp:ami:7': 101, 'qp:patron:7': 1, 'mq:corps:8': 101 })
    expect(Object.values(signEases(s.ach)).every((e) => e === 'new')).toBe(true)
  })
  it('version, copie, ancienne sauvegarde, et fusion entre appareils', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP70)) safeSet(LS_BACKUP70, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP70\) \?\? safeGet\(LS_BACKUP691\)/)
    const old = sanitize(JSON.parse(JSON.stringify(emptyState())))
    expect(old.v).toBe(1)
    expect(Object.values(moveEases(old.ach)).every((e) => e === 'new')).toBe(true)
    const phone = sanitize({ ...old, ach: { 'qp:ami:5': 505, 'pn:porte:5': 505 } }), pc = { ...old, ach: { 'mq:gens:6': 505 } }
    for (const m of [mergeStates(phone, pc), mergeStates(pc, phone)]) {
      expect(whomEases(m.ach)).toEqual({ ami: 'known', inconnu: 'new', patron: 'new' })
      expect(moveEases(m.ach).gens).toBe('known')
      expect(signEases(m.ach).porte).toBe('known')
    }
  })
})
