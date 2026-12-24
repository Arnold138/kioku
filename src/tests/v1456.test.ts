import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { APP_VERSION } from '../lib/store'
import storeSrc from '../lib/store.ts?raw'
import sessionSrc from '../lib/kaiwa/session.ts?raw'
import serverSrc from '../../supabase/functions/kaiwa/index.ts?raw'
import { addError, addSuccess, emptyMemory, frequentErrors, precisePoint, sanitizeMemory, type KaiwaMemory } from '../lib/kaiwa/memory'
import { applyToMemory } from '../lib/kaiwa/result'
import type { ErrorRec, Snapshot } from '../lib/kaiwa/session'

const NOW = Date.UTC(2026, 11, 24, 9)
const old = (type: string, point: string, n = 1, last = NOW - 1000) => ({ [`${type}:${point}`]: { type, point, n, ok: 0, last } })
const mem = (...e: Array<ReturnType<typeof old>>): KaiwaMemory => ({ ...emptyMemory(), errs: Object.assign({}, ...e) })
const err = (type: string, point: string, x: Partial<ErrorRec> = {}): ErrorRec => ({ type, point, said: '', correct: '', fr: '', explain: '', ...x })
const snap = (errors: ErrorRec[], successes: string[]): Snapshot => ({ status: 'ended', lines: [], level: 2, goals: [], errors, successes, facts: [], newWord: null, elapsed: 200, maxSec: 840, hearing: false, peak: 0, sceneEnded: false, jlpt: 'N5', speed: 'lent' })

describe('v1.45.6 — version et sauvegarde', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain("'kioku:backup:avant-v1.45.6'")
    expect(storeSrc).toContain('safeGet(LS_BACKUP456) ?? safeGet(LS_BACKUP455)')
  })
})

describe('v1.45.6 — fautes précises', () => {
  it('le mot japonais, jamais la catégorie', () => {
    expect(precisePoint({ point: 'Particule が' })).toBe('が')
    expect(precisePoint({ point: 'いる/ある' })).toBe('いる/ある')
    expect(precisePoint({ point: 'forme polie' })).toBe('です/ます')
    expect(precisePoint({ point: 'vocabulaire', correct: '本を借ります', correct_kana: 'ほんをかります', explain: 'Tu as dit かします (prêter) ; emprunter, c\'est かります.' })).toBe('かります')
    expect(precisePoint({ point: 'vocabulaire', explain: 'mauvais mot' })).toBe('')
  })
  it('ses anciennes fautes : doublons regroupés, catégories vagues ignorées mais pas effacées', () => {
    const m = mem(old('vocabulaire', 'vocabulaire', 7), old('particule', 'Particule が'), old('particule', 'particule が'), old('particule', 'に/で'), old('conjugaison', 'Conjugaison'))
    expect(frequentErrors(m, NOW).map((e) => [e.point, e.n])).toEqual([['が', 2], ['に/で', 1]])
    expect(Object.keys(applyToMemory(m, snap([], []), 'libre', 'fluide', NOW).errs)).toHaveLength(5)
  })
  it('une nouvelle faute rejoint l\'ancienne, sans créer de doublon', () => {
    const m = addError(mem(old('particule', 'Particule が')), { type: 'particule', point: 'が' }, NOW)
    expect(Object.values(m.errs)).toHaveLength(1)
    expect(Object.values(m.errs)[0].n).toBe(2)
    expect(addError(mem(), { type: 'vocabulaire', point: 'vocabulaire' }, NOW).errs).toEqual({})
  })
  it('une réussite fait avancer tous les doublons ; une particule seule ne touche pas un autre point', () => {
    const m = addSuccess(mem(old('particule', 'Particule が'), old('particule', 'particule が'), old('particule', 'が見えます')), 'が', NOW)
    expect(Object.values(m.errs).map((e) => e.ok)).toEqual([1, 1, 0])
  })
  it('3 conversations réussies → maîtrisé ; une faute dans la conversation annule la réussite', () => {
    let m = mem(old('particule', 'に/で', 2))
    m = applyToMemory(m, snap([err('particule', 'に/で')], ['に/で']), 'libre', 'fluide', NOW)
    expect(m.errs['particule:に/で'].ok).toBe(0)
    m = applyToMemory(m, snap([], ['に/で', 'に/で']), 'libre', 'fluide', NOW)
    expect(m.errs['particule:に/で'].ok).toBe(1)
    for (let i = 0; i < 2; i++) m = applyToMemory(m, snap([], ['に/で']), 'libre', 'fluide', NOW)
    expect(frequentErrors(m, NOW)).toEqual([])
    expect(sanitizeMemory(JSON.parse(JSON.stringify(m)))).toEqual(m)
  })
  it('le correcteur reçoit les points faibles et renvoie les réussites, sans appel de plus', () => {
    expect(sessionSrc.match(/weak: this\.o\.weak/g)).toHaveLength(2)
    expect(sessionSrc).toContain('c.used ?? []')
    expect(serverSrc).toContain('Ses points à surveiller : ${weak}')
  })
})
