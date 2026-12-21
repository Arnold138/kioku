import wordsJson from '../data/words.json'
import sentencesJson from '../data/sentences.json'
import videoJson from '../data/video.json'
import { toRomaji } from './romaji'
import { FESTIVAL_ITEMS } from './festivals'

export type Level = 'N5' | 'N4' | 'N3' | 'Perso' | 'Saison'
export type Kind = 'word' | 'sentence' | 'custom'
export type Dir = 'r' | 'p' | 'c' | 'f' // r = reconnaissance (JP→FR) · p = production (FR→JP) · c = phrase à trous (v1.13) · f = forme d'un verbe / adjectif (v1.14)

export interface Item {
  id: string // w12 · s3 · c-xxxx
  kind: Kind
  jp: string
  kana: string
  romaji: string
  fr: string
  pos: string
  lvl: Level
  deck: string
  order: number
  note?: string
  alt?: string[]
  /** v1.32 : le point clé de la phrase (particule, comparatif, citation…), affiché au verso */
  gram?: string
  /** v1.32 : phrases ajoutées en priorité dans les nouvelles cartes (1 = N5, 2 = N4, 3 = N3) */
  prio?: number
}

export interface CustomCard {
  id: string
  jp: string
  kana: string
  fr: string
  note?: string
  t: number // dernière modification
  del?: boolean
}

export const POS_LABEL: Record<string, string> = {
  n: 'nom', v: 'verbe', i: 'adjectif en い', na: 'adjectif en な', adv: 'adverbe', pron: 'pronom',
  num: 'nombre', conj: 'conjonction', ex: 'expression', adj: 'adjectif', pre: 'préfixe', part: 'particule',
  phrase: 'phrase', perso: 'perso'
}

export interface DeckInfo {
  id: string
  name: string
  sub: string
  emoji: string
  hue: number
  /** deck de phrases (pas de filtre « type de mots » ni de thème) */
  sentences?: boolean
  /** n'entre jamais dans les nouvelles cartes du jour : on ne l'étudie que si on le choisit (Réviser librement) */
  optIn?: boolean
}

export const DECKS: DeckInfo[] = [
  { id: 'N5', name: 'Essentiels N5', sub: 'Les mots de base', emoji: '🌱', hue: 145 },
  { id: 'N4', name: 'Courants N4', sub: 'Vie quotidienne', emoji: '🌿', hue: 175 },
  { id: 'N3', name: 'Fréquents N3', sub: 'Vers l\'intermédiaire', emoji: '🌳', hue: 215 },
  { id: 'phrases', name: 'Phrases', sub: 'Par blocs, à dire de mémoire', emoji: '💬', hue: 280, sentences: true },
  { id: 'vid1', name: 'Vidéo · Shopping', sub: 'Ken, balade à Taipei', emoji: '🛍️', hue: 340, sentences: true, optIn: true },
  { id: 'vid2', name: 'Vidéo · Loisirs', sub: 'Conversation avec Ayano', emoji: '🎧', hue: 195, sentences: true, optIn: true },
  { id: 'vid3', name: 'Vidéo · Seto', sub: 'Ken, balade dans sa ville natale', emoji: '🐱', hue: 20, sentences: true, optIn: true },
  { id: 'fetes', name: 'Fêtes de saison', sub: 'Les mots des fêtes japonaises', emoji: '🎋', hue: 15, optIn: true },
  { id: 'perso', name: 'Mes cartes', sub: 'Vidéos, animés, notes', emoji: '⭐', hue: 35, sentences: true }
]
export const deckInfo = (id: string): DeckInfo | undefined => DECKS.find((d) => d.id === id)
export const isOptIn = (deckId: string): boolean => !!deckInfo(deckId)?.optIn

interface RawWord { id: number; jp: string; kana: string; fr: string; pos: string; lvl: string; o: number; alt?: string[] }
interface RawSentence { id: number; jp: string; kana: string; fr: string; lvl: string; theme: string; g?: string }
interface RawVideo { id: string; jp: string; kana: string; fr: string }

/** v1.32 : les phrases à partir du n° 309 passent avant les nouveaux mots (N5, puis N4, puis N3). */
export const FIRST_V132 = 309
export const PRIO: Record<string, number> = { N5: 1, N4: 2, N3: 3 }

// Les phrases sont réparties parmi les mots (N5 avec N5, N4 avec N4) pour varier les séances.
const SENT_RANGE: Record<string, [number, number]> = { N5: [0, 677], N4: [677, 638] }
const sentByLvl: Record<string, number> = {}
;(sentencesJson as RawSentence[]).forEach((s) => { if (s.id < FIRST_V132) sentByLvl[s.lvl] = (sentByLvl[s.lvl] ?? 0) + 1 })
const sentSeen: Record<string, number> = {}
let v132Seen = 0
const sentenceOrder = (s: RawSentence): number => {
  // v1.32 : les nouvelles phrases ont leur propre plage (les anciennes gardent leur place)
  if (s.id >= FIRST_V132) return 5000 + (PRIO[s.lvl] ?? 3) * 1000 + v132Seen++
  const [base, size] = SENT_RANGE[s.lvl] ?? [1315, 685]
  const k = (sentSeen[s.lvl] = (sentSeen[s.lvl] ?? -1) + 1)
  return base + ((k + 0.5) / sentByLvl[s.lvl]) * size
}

const BASE_ITEMS: Item[] = [
  ...(wordsJson as RawWord[]).map<Item>((w) => ({
    id: `w${w.id}`,
    kind: 'word',
    jp: w.jp,
    kana: w.kana,
    romaji: toRomaji(w.kana),
    fr: w.fr,
    pos: w.pos,
    lvl: w.lvl as Level,
    deck: w.lvl,
    order: w.o,
    alt: w.alt
  })),
  ...(sentencesJson as RawSentence[]).map<Item>((s) => ({
    id: `s${s.id}`,
    kind: 'sentence',
    jp: s.jp,
    kana: s.kana,
    romaji: toRomaji(s.kana),
    fr: s.fr,
    pos: 'phrase',
    lvl: s.lvl as Level,
    deck: 'phrases',
    order: sentenceOrder(s),
    note: s.theme,
    ...(s.g ? { gram: s.g } : {}),
    ...(s.id >= FIRST_V132 ? { prio: PRIO[s.lvl] ?? 3 } : {})
  }))
]

// Phrases tirées des vidéos : dans l'ordre de la vidéo (v1 = Shopping, v2 = Loisirs, v3 = Seto).
const VIDEOS: Record<string, { deck: string; lvl: Level; note: string; offset: number }> = {
  v1: { deck: 'vid1', lvl: 'N4', note: 'Vidéo Shopping', offset: 0 },
  v2: { deck: 'vid2', lvl: 'N3', note: 'Vidéo Loisirs', offset: 1000 },
  v3: { deck: 'vid3', lvl: 'N4', note: 'Vidéo Seto', offset: 2000 }
}
const VIDEO_ITEMS: Item[] = (videoJson as RawVideo[]).map<Item>((v) => {
  const meta = VIDEOS[v.id.split('-')[0]]
  const n = Number(v.id.split('-')[1])
  return {
    id: v.id,
    kind: 'sentence',
    jp: v.jp,
    kana: v.kana,
    romaji: toRomaji(v.kana),
    fr: v.fr,
    pos: 'phrase',
    lvl: meta.lvl,
    deck: meta.deck,
    order: 400000 + meta.offset + n,
    note: meta.note
  }
})
BASE_ITEMS.push(...VIDEO_ITEMS)
// v1.12 : les mots des fêtes de saison (deck « fetes », à la demande)
BASE_ITEMS.push(...FESTIVAL_ITEMS)

const baseById = new Map(BASE_ITEMS.map((i) => [i.id, i]))

export function customToItem(c: CustomCard, index: number): Item {
  return {
    id: c.id,
    kind: 'custom',
    jp: c.jp,
    kana: c.kana,
    romaji: toRomaji(c.kana || c.jp),
    fr: c.fr,
    pos: 'perso',
    lvl: 'Perso',
    deck: 'perso',
    order: 200000 + index,
    note: c.note
  }
}

export function buildCatalog(custom: Record<string, CustomCard>): { items: Item[]; byId: Map<string, Item> } {
  const customItems = Object.values(custom)
    .filter((c) => !c.del)
    .sort((a, b) => a.t - b.t)
    .map(customToItem)
  const items = [...BASE_ITEMS, ...customItems]
  const byId = new Map(baseById)
  customItems.forEach((c) => byId.set(c.id, c))
  return { items, byId }
}

export const baseItems = BASE_ITEMS
export const cardId = (itemId: string, dir: Dir) => `${itemId}:${dir}`
export const parseCardId = (id: string): { itemId: string; dir: Dir } => {
  const [itemId, dir] = id.split(':')
  return { itemId, dir: dir as Dir }
}

export function matchesSearch(it: Item, q: string): boolean {
  const s = q.trim().toLowerCase()
  if (!s) return true
  return (
    it.jp.toLowerCase().includes(s) ||
    it.kana.includes(s) ||
    it.romaji.includes(s.replace(/\s+/g, ' ')) ||
    it.fr.toLowerCase().includes(s)
  )
}
