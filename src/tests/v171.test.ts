import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import studySrc from '../components/Study.tsx?raw'
import words from '../data/words.json'
import voices from '../../public/ja2/index.json'
import { APP_VERSION } from '../lib/store'
import { emptyState, mergeStates, sanitize } from '../lib/state'
import { frKey } from '../lib/tts'
import { TWINS, twinLine, twinsOf } from '../lib/twins'

const have = new Set(voices as string[])
const byId = new Map((words as Array<{ id: number; jp: string; kana: string; pos: string }>).map((w) => [`w${w.id}`, w]))

describe('v1.71 — Les verbes jumeaux', () => {
  it('chaque paire : が puis を, deux verbes différents, une voix pour chaque phrase', () => {
    expect(TWINS.length).toBeGreaterThan(45)
    for (const { sides: [a, b] } of TWINS) {
      expect([a.p, b.p]).toEqual(['が', 'を'])
      expect(a.noun).toBe(b.noun)
      expect(a.verb).not.toBe(b.verb)
      for (const s of [a, b]) {
        expect(s.kana).toMatch(/^[\u3041-\u3096\u30a1-\u30fc]+$/)
        expect([s.kana, have.has(frKey(twinLine(s)))]).toEqual([s.kana, true])
        // tient sur une ligne dans une demi-carte
        expect([s.kana, (s.noun + s.p + s.verb).length <= 8]).toEqual([s.kana, true])
      }
    }
  })
  it('chaque carte montre bien son propre verbe', () => {
    for (const t of TWINS) t.ids.forEach((ids, i) => {
      for (const id of ids) {
        const w = byId.get(id)!
        // même début en kana (つく → ついた), sans la dernière syllabe qui change
        const stem = w.kana.slice(0, -1)
        expect([id, w.jp, t.sides[i].kana.split(t.sides[i].p).slice(1).join(t.sides[i].p).startsWith(stem)]).toEqual([id, w.jp, true])
        expect(twinsOf(id)?.side).toBe(i)
      }
    })
  })
  it('une carte n’a qu’une paire, et les autres mots n’en ont pas', () => {
    const ids = TWINS.flatMap((t) => t.ids.flat())
    expect(new Set(ids).size).toBe(ids.length)
    expect(twinsOf('w1')).toBeUndefined()
    expect(twinsOf('s10')).toBeUndefined()
    expect(twinsOf('c-abc')).toBeUndefined()
  })
  it('affiché au dos seulement, dans les deux sens', () => {
    expect(studySrc.match(/<TwinVerbs /g)).toHaveLength(2)
    expect(studySrc.indexOf('<TwinVerbs ')).toBeGreaterThan(studySrc.indexOf('function Back('))
  })
})

describe('v1.71 — sécurité de la progression', () => {
  it('version et copie avant v1.71', () => {
    expect(pkg.version).toBe(APP_VERSION)
    expect(storeSrc).toContain('!safeGet(LS_BACKUP71)) safeSet(LS_BACKUP71, raw)')
    expect(storeSrc).toMatch(/getBackup = .*safeGet\(LS_BACKUP71\) \?\? safeGet\(LS_BACKUP701\)/)
  })
  it('une ancienne sauvegarde et la fusion gardent les cartes des verbes', () => {
    const card = (t: number, r: number) => ({ p: 'r', s: 'r', i: 6, iv: 6, e: 2.5, ease: 2.5, r, reps: r, l: 0, lapses: 0, t, d: t + 1, due: t + 1, st: 'review' })
    const old = sanitize({ ...emptyState(), cards: { 'w1210:r': card(1000, 3) }, ach: { 'qp:x': 5 } } as never)
    const pc = sanitize({ ...emptyState(), cards: { 'w1210:r': card(2000, 4), 'w2805:r': card(1500, 1) } } as never)
    for (const m of [mergeStates(old, pc), mergeStates(pc, old)]) {
      expect(Object.keys(m.cards).sort()).toEqual(['w1210:r', 'w2805:r'])
      expect(m.cards['w1210:r'].t).toBe(2000)
      expect(m.ach['qp:x']).toBe(5)
    }
  })
})
