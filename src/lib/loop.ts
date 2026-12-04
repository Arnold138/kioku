// v1.21 — Écoute en boucle : une liste de lecture faite pour toi.
// Tes mots les plus ratés, des mots pas encore vus, des phrases et (v1.22) des blocs. Les mots que tu connais bien n'y sont pas.
import { clampSpeed } from './stretch'
import { isOptIn, type Item } from './deck'
import { isNaturalId } from './natural'
import { misses, type CardState } from './scheduler'
import chunks from '../data/chunks.json'

export type LoopTag = 'miss' | 'new' | 'phrase' | 'block'
/** Ce qu'on écoute : un mot, une phrase, ou (v1.22) un bloc de phrase avec son explication. */
export interface LoopCard { id: string; jp: string; kana: string; fr: string; note?: string }
export interface LoopEntry { it: LoopCard; tag: LoopTag; label: string }

/** v1.22 — Blocs de phrases (« je ne sais pas », « c'est bien ce que je pensais »…) avec la structure expliquée. */
export const BLOCKS: LoopCard[] = (chunks as Array<{ id: number; jp: string; kana: string; fr: string; note: string }>).map((c) => ({ ...c, id: `k${c.id}` }))

/** Format d'écoute : tout mélangé, ou seulement des mots, des phrases ou des blocs. */
export type LoopFormat = 'mix' | 'words' | 'phrases' | 'blocks'
export const LOOP_FORMATS: Array<{ id: LoopFormat; label: string }> = [
  { id: 'mix', label: 'Tout' }, { id: 'words', label: 'Mots' }, { id: 'phrases', label: 'Phrases' }, { id: 'blocks', label: 'Blocs' },
]

export const LOOP_DURATIONS = [5, 10, 15, 20] as const // minutes
export const LOOP_GAPS = [4, 6, 8, 10, 15] as const // secondes pour réfléchir
/** v1.28 : `speed` = vitesse de la voix (1 = telle qu'enregistrée, de 0,7 à 1,3). */
export interface LoopPrefs { dur: number; gap: number; fmt: LoopFormat; speed: number }
export const DEFAULT_LOOP: LoopPrefs = { dur: 10, gap: 6, fmt: 'mix', speed: 1 }
const LS_LOOP = 'kioku:ecoute'

export function loadLoopPrefs(): LoopPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(LS_LOOP) ?? 'null') as Partial<LoopPrefs> | null
    return {
      dur: LOOP_DURATIONS.includes(p?.dur as never) ? (p!.dur as number) : DEFAULT_LOOP.dur,
      gap: LOOP_GAPS.includes(p?.gap as never) ? (p!.gap as number) : DEFAULT_LOOP.gap,
      fmt: LOOP_FORMATS.some((f) => f.id === p?.fmt) ? (p!.fmt as LoopFormat) : DEFAULT_LOOP.fmt,
      speed: clampSpeed(p?.speed),
    }
  } catch {
    return DEFAULT_LOOP
  }
}
export function saveLoopPrefs(p: LoopPrefs) {
  try { localStorage.setItem(LS_LOOP, JSON.stringify(p)) } catch { /* navigation privée */ }
}

// v1.24 — Ce qui est déjà passé dans l'écoute (sur cet appareil) : id → minute du dernier passage.
// La liste suivante commence par ce qui n'est jamais passé, puis ce qui est passé il y a le plus longtemps.
const LS_SEEN = 'kioku:ecoute:vu'
export type LoopSeen = Record<string, number>
export function loadSeen(): LoopSeen {
  try {
    const v = JSON.parse(localStorage.getItem(LS_SEEN) ?? '{}') as unknown
    return v && typeof v === 'object' ? (v as LoopSeen) : {}
  } catch {
    return {}
  }
}
export function markSeen(ids: string[], now = Date.now()) {
  if (!ids.length) return
  const seen = loadSeen()
  const m = Math.floor(now / 60_000)
  for (const id of ids) seen[id] = m
  try { localStorage.setItem(LS_SEEN, JSON.stringify(seen)) } catch { /* plein ou navigation privée */ }
}

// v1.24 — Écoute coupée en route (appel, appli quittée) : on garde ce qui est passé pour demander au retour
// « plutôt dur ou facile ? ».
const LS_PENDING = 'kioku:ecoute:encours'
/**
 * v1.28 : on garde aussi la liste de l'écoute (`list`), où on en était (`idx`) et le temps qui restait (`left`),
 * pour « Reprendre » là où on s'était arrêté ou « Recommencer » la même liste depuis le début.
 * (Une écoute coupée avant la v1.28 n'a pas ces champs : seuls « Dur » et « Facile » sont proposés.)
 */
export interface LoopPending { entries: LoopEntry[]; sec: number; at: number; list?: LoopEntry[]; idx?: number; left?: number }
/** Ce qu'on garde de la liste : de quoi tenir une écoute de 20 min, sans remplir le téléphone. */
export const PENDING_LIST_MAX = 150
/** Peut-on reprendre / recommencer cette écoute ? */
export const canResume = (p: LoopPending | null): boolean => !!p?.list?.length
/** Où reprendre : la carte où on était (bornée à la liste) et le temps qui restait (au moins 30 s). */
export function resumePoint(p: LoopPending, dur: number): { idx: number; left: number } {
  const n = p.list?.length ?? 0
  const idx = n ? Math.min(Math.max(0, Math.floor(p.idx ?? 0)), n - 1) : 0
  const left = Math.min(dur * 60, Math.max(30, Math.round(p.left ?? dur * 60)))
  return { idx, left }
}
export function loadPending(): LoopPending | null {
  try {
    const p = JSON.parse(localStorage.getItem(LS_PENDING) ?? 'null') as LoopPending | null
    return p && Array.isArray(p.entries) && p.entries.length ? p : null
  } catch {
    return null
  }
}
export function savePending(p: LoopPending | null) {
  try {
    if (p && p.entries.length) localStorage.setItem(LS_PENDING, JSON.stringify(p))
    else localStorage.removeItem(LS_PENDING)
  } catch { /* navigation privée */ }
}

/** Un mot « bien connu » : intervalle long et réussi 2 fois de suite, ou très long. Il ne passe pas dans l'écoute. */
export const wellKnown = (c: CardState | undefined): boolean => !!c && c.s === 'review' && (c.i >= 60 || (c.i >= 21 && (c.ok ?? 0) >= 2))

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }

/**
 * Construit la liste : on alterne raté → nouveau → phrase → bloc (selon le format choisi). Les ratés d'abord les plus ratés,
 * les mots nouveaux dans l'ordre où tu vas les apprendre, les phrases mélangées (autrement chaque jour).
 */
export function buildLoop(cards: Record<string, CardState>, items: Item[], day: number, max = 400, fmt: LoopFormat = 'mix', heard: LoopSeen = {}): LoopEntry[] {
  // v1.24 : jamais passé d'abord, puis le plus ancien passage (à égalité, l'ordre habituel)
  const last = (id: string) => heard[id] ?? 0
  const seenIds = new Set(Object.keys(cards).map((k) => k.slice(0, k.lastIndexOf(':'))))
  const seen = (it: Item) => seenIds.has(it.id)
  const words = items.filter((it) => it.kind === 'word' && !isOptIn(it.deck))
  const missed = words
    .map((it) => ({ it, n: Math.max(misses(cards[`${it.id}:r`]), misses(cards[`${it.id}:p`])) }))
    .filter((x) => x.n > 0 && !wellKnown(cards[`${x.it.id}:r`]))
    .sort((a, b) => last(a.it.id) - last(b.it.id) || b.n - a.n || a.it.order - b.it.order)
  const fresh = words.filter((it) => !seen(it)).sort((a, b) => last(a.id) - last(b.id) || a.order - b.order)
  const phrases = items
    .filter((it) => it.kind === 'sentence' && !isNaturalId(it.id) && !isOptIn(it.deck) && !wellKnown(cards[`${it.id}:r`]))
    .sort((a, b) => last(a.id) - last(b.id) || hash(a.id + day) - hash(b.id + day))

  const out: LoopEntry[] = []
  const blocks = [...BLOCKS].sort((a, b) => last(a.id) - last(b.id) || hash(a.id + day) - hash(b.id + day))
  const all: Record<LoopTag, LoopEntry[]> = {
    miss: missed.map(({ it, n }) => ({ it, tag: 'miss', label: `mot difficile · raté ${n} fois` })),
    new: fresh.map((it) => ({ it, tag: 'new', label: 'nouveau mot' })),
    phrase: phrases.map((it) => ({ it, tag: 'phrase', label: 'phrase' })),
    block: blocks.map((it) => ({ it, tag: 'block', label: 'bloc' })),
  }
  const tags: LoopTag[] = fmt === 'words' ? ['miss', 'new'] : fmt === 'phrases' ? ['phrase'] : fmt === 'blocks' ? ['block'] : ['miss', 'new', 'phrase', 'block']
  const lists: Array<[LoopEntry[], number]> = tags.map((t) => [all[t], 0])
  while (out.length < max && lists.some(([l, i]) => i < l.length)) {
    for (const slot of lists) {
      if (out.length >= max) break
      const [l, i] = slot
      if (i < l.length) { out.push(l[i]); slot[1] = i + 1 }
    }
  }
  return out
}

/**
 * v1.25 — Phrases et blocs sont lus 2 fois : tout de suite, puis 4 s après le début du décompte.
 * Le décompte s'allonge pour que la 2e lecture se termine avant la traduction (phrase longue → 12 à 15 s).
 * `said` = durée de la 1re lecture en secondes.
 */
export const SECOND_READ_AT = 4
export const readsTwice = (tag: LoopTag): boolean => tag === 'phrase' || tag === 'block'
export const thinkTime = (gap: number, said: number): number => Math.min(20, Math.max(gap, SECOND_READ_AT + Math.ceil(said) + 1))
