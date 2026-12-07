import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOOP, PENDING_LIST_MAX, buildLoop, canResume, loadLoopPrefs, loadPending, resumePoint, saveLoopPrefs, savePending } from '../lib/loop'
import { SPEED_MAX, SPEED_MIN, clampSpeed, speedLabel, timeStretch } from '../lib/stretch'
import { OLD_VOICE_CACHES, VOICE_CACHE, clipUrl } from '../lib/voicecache'
import { lastMode } from '../components/ModeSheet'
import { APP_VERSION } from '../lib/store'
import { baseItems } from '../lib/deck'
import { dayNumber } from '../lib/scheduler'
import pkg from '../../package.json'

const NOW = Date.UTC(2026, 11, 4, 8)
const today = dayNumber(NOW)
let store: Record<string, string>
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } })
})

/** Un son de test : une voyelle « a » de 1 s (fondamentale 120 Hz + harmoniques). */
const voice = (sr: number, sec = 1) => {
  const x = new Float32Array(Math.round(sr * sec))
  for (let i = 0; i < x.length; i++) {
    const t = i / sr
    x[i] = 0.5 * Math.sin(2 * Math.PI * 120 * t) + 0.25 * Math.sin(2 * Math.PI * 240 * t) + 0.1 * Math.sin(2 * Math.PI * 720 * t)
  }
  return x
}
/** Hauteur estimée par autocorrélation (Hz). */
const pitch = (x: Float32Array, sr: number) => {
  const seg = x.subarray(Math.floor(x.length / 3), Math.floor(x.length / 3) + 4096)
  let best = 0, lag = 0
  for (let l = Math.floor(sr / 400); l < Math.floor(sr / 60); l++) {
    let c = 0
    for (let i = 0; i + l < seg.length; i++) c += seg[i] * seg[i + l]
    if (c > best) { best = c; lag = l }
  }
  return sr / lag
}

describe('v1.28 — vitesse de la voix', () => {
  it('plus lent = plus long, plus rapide = plus court, sans changer la hauteur', () => {
    const sr = 24000
    const x = voice(sr)
    const slow = timeStretch(x, sr, 0.8)
    const fast = timeStretch(x, sr, 1.25)
    expect(slow.length).toBe(Math.round(x.length / 0.8))
    expect(fast.length).toBe(Math.round(x.length / 1.25))
    expect(Math.abs(pitch(slow, sr) - 120)).toBeLessThan(4)
    expect(Math.abs(pitch(fast, sr) - 120)).toBeLessThan(4)
    expect(Math.max(...slow.map(Math.abs))).toBeLessThan(1) // pas de saturation
  })

  it('vitesse normale ou son trop court : le son est rendu tel quel', () => {
    const x = voice(24000)
    expect(timeStretch(x, 24000, 1)).toBe(x)
    const tiny = new Float32Array(100)
    expect(timeStretch(tiny, 24000, 0.8)).toBe(tiny)
  })

  it('le réglage reste entre 0,7 et 1,3 (par pas de 0,05), 1 par défaut', () => {
    expect(clampSpeed(undefined)).toBe(1)
    expect(clampSpeed('vite')).toBe(1)
    expect(clampSpeed(3)).toBe(SPEED_MAX)
    expect(clampSpeed(0.1)).toBe(SPEED_MIN)
    expect(clampSpeed(0.87)).toBe(0.85)
    expect(speedLabel(1)).toBe('normale')
    expect(speedLabel(0.85)).toBe('plus lente · ×0,85')
  })

  it('la vitesse est gardée avec les autres réglages de l\'écoute ; un ancien réglage sans vitesse → normale', () => {
    store['kioku:ecoute'] = JSON.stringify({ dur: 15, gap: 8, fmt: 'words' })
    expect(loadLoopPrefs()).toEqual({ dur: 15, gap: 8, fmt: 'words', speed: 1 })
    saveLoopPrefs({ ...DEFAULT_LOOP, speed: 0.8 })
    expect(loadLoopPrefs().speed).toBe(0.8)
  })
})

describe('v1.28 — retour après une écoute coupée', () => {
  const list = buildLoop({}, baseItems, today, 400, 'mix', {})

  it('on garde la liste, la place et le temps restant → Reprendre / Recommencer', () => {
    savePending({ entries: list.slice(0, 12), sec: 200, at: NOW, list: list.slice(0, PENDING_LIST_MAX), idx: 11, left: 400 })
    const p = loadPending()!
    expect(canResume(p)).toBe(true)
    expect(p.list!.map((e) => e.it.id)).toEqual(list.slice(0, PENDING_LIST_MAX).map((e) => e.it.id))
    expect(resumePoint(p, 10)).toEqual({ idx: 11, left: 400 })
  })

  it('une écoute coupée avant la mise à jour (sans liste) propose seulement Dur / Facile', () => {
    savePending({ entries: list.slice(0, 3), sec: 60, at: NOW })
    expect(canResume(loadPending())).toBe(false)
    expect(canResume(null)).toBe(false)
  })

  it('valeurs abîmées : la place et le temps restent dans les bornes', () => {
    const p = { entries: list.slice(0, 2), sec: 5, at: NOW, list: list.slice(0, 20), idx: 99, left: 99999 }
    expect(resumePoint(p, 10)).toEqual({ idx: 19, left: 600 })
    expect(resumePoint({ ...p, idx: -3, left: 2 }, 10)).toEqual({ idx: 0, left: 30 })
  })
})

describe('v1.28 — nouvelle voix et mode voiture retiré', () => {
  it('la voix japonaise vient du nouveau dossier, dans un nouveau cache ; l\'ancien est supprimé', () => {
    expect(clipUrl('ja', 'abc')).toMatch(/ja2\/abc\.m4a$/)
    expect(clipUrl('fr', 'abc')).toMatch(/\/fr\/abc\.m4a$/)
    expect(VOICE_CACHE.ja).not.toBe('kioku-voix-ja')
    expect(OLD_VOICE_CACHES).toContain('kioku-voix-ja')
  })

  it('un ancien choix « voiture » redevient « normal » ; « boucle » est gardé', () => {
    store['kioku:mode'] = 'car'
    expect(lastMode()).toBe('normal')
    store['kioku:mode'] = 'loop'
    expect(lastMode()).toBe('loop')
  })

  it('version au moins 1.28', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(Number(APP_VERSION.split('.')[1])).toBeGreaterThanOrEqual(28)
  })
})
