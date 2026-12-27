// v1.59 — « Regarde » : une photo d'un menu, d'un panneau ou d'une page, et Kioku montre ce que tu sais déjà lire.
// Une seule demande à Google par photo. La photo n'est ni gardée ni synchronisée ; seuls les mots gardés deviennent des cartes.
import type { Item } from './deck'
import { cardId } from './deck'
import { isKnown } from './scheduler'
import type { AppState } from './state'
import { call } from './kaiwa/api'

/** su = « known », dans Kioku mais pas encore su = « deck », nouveau = « new », rien à savoir (particule, prix) = « none » */
export type Know = 'known' | 'deck' | 'new' | 'none'
export interface LookWord { s: string; r: string; base: string; baseR: string; fr: string }
/** place sur la photo, en % */
export interface Box { top: number; left: number; width: number; height: number }
export interface LookLine { jp: string; kana: string; fr: string; box: Box | null; words: LookWord[] }

const JP = /[\u3040-\u30ff\u4e00-\u9fff々]/
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

function toBox(v: unknown): Box | null {
  if (!Array.isArray(v) || v.length !== 4 || v.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null
  const [y0, x0, y1, x1] = (v as number[]).map((n) => Math.max(0, Math.min(1000, n)) / 10)
  return y1 - y0 < 0.5 || x1 - x0 < 0.5 ? null : { top: y0, left: x0, width: x1 - x0, height: y1 - y0 }
}

/** La réponse de Google, nettoyée : seulement des lignes en japonais, sans doublon exact au même endroit. */
export function toLines(raw: unknown): LookLine[] {
  const list = (raw as { lines?: unknown })?.lines
  if (!Array.isArray(list)) return []
  return list.slice(0, 24).map((l: Record<string, unknown>) => ({
    jp: str(l?.jp), kana: str(l?.kana), fr: str(l?.fr), box: toBox(l?.box),
    words: (Array.isArray(l?.words) ? l.words : []).map((w: Record<string, unknown>) => ({ s: str(w?.s), r: str(w?.r), base: str(w?.base), baseR: str(w?.baseR), fr: str(w?.fr) })).filter((w) => JP.test(w.s)),
  })).filter((l) => JP.test(l.jp))
}

const KANJI = /[\u4e00-\u9fff々]/g
/**
 * Les mots de Kioku, retrouvés par leur écriture (ou une variante : 入り口 = 入口), et par leur lecture quand la photo est en kana.
 * Un kanji seul lu autrement est un autre mot : 生 « なま » n'est pas 生 « せい ».
 */
export function lookup(items: Item[]): (w: LookWord) => Item | undefined {
  const byJp = new Map<string, Item>(), byKana = new Map<string, Item[]>()
  for (const it of items) {
    if (it.kind === 'sentence') continue
    for (const t of [it.jp, ...(it.alt ?? [])]) if (!byJp.has(t)) byJp.set(t, it)
    if (it.kana.length > 1) byKana.set(it.kana, [...(byKana.get(it.kana) ?? []), it])
  }
  const one = (t: string, r: string): Item | undefined => {
    const hit = byJp.get(t)
    if (hit && !(t.length === 1 && r && hit.kana !== r)) return hit
    const ks = t.match(KANJI)
    if (!ks) return byKana.get(t)?.[0]
    return byKana.get(r)?.find((it) => ks.join('') === (it.jp.match(KANJI) ?? []).join(''))
  }
  return (w) => (w.base ? one(w.base, w.baseR) : undefined) ?? one(w.s, w.r)
}

export function knowOf(w: LookWord, find: (w: LookWord) => Item | undefined, cards: AppState['cards']): Know {
  if (!w.fr) return 'none'
  const it = find(w)
  if (!it) return 'new'
  const c = cards[cardId(it.id, 'r')]
  return c && isKnown(c) ? 'known' : 'deck'
}

/** Une ligne se lit déjà si tous ses mots utiles sont sus. null : rien à lire dedans (un prix, un nom). */
export function canRead(l: LookLine, know: (w: LookWord) => Know): boolean | null {
  const ks = l.words.map(know).filter((k) => k !== 'none')
  return ks.length ? ks.every((k) => k === 'known') : null
}

/** La carte à créer pour un mot gardé : la forme du dictionnaire. */
export const asCard = (w: LookWord) => ({ jp: w.base || w.s, kana: (w.base ? w.baseR || w.r : w.r) || w.s, fr: w.fr, note: 'Vu avec Regarde' })

/** La photo, réduite sur l'appareil avant l'envoi (1 400 px, JPEG). */
export async function shrink(file: Blob, max = 1400): Promise<{ url: string; data: string }> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k)
    c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const url = c.toDataURL('image/jpeg', 0.82)
    return { url, data: url.slice(url.indexOf(',') + 1) }
  } finally { URL.revokeObjectURL(src) }
}

export const readPhoto = async (data: string): Promise<LookLine[]> => toLines(await call('look', { image: data, mime: 'image/jpeg' }))
