// « Mot en contexte » : pour un mot, retrouve des phrases réelles (phrases du deck, vidéos) qui l'utilisent.
// Les phrases des vidéos (japonais parlé par un natif) passent en premier.
import type { Item } from './deck'
import { hasKanji } from './aid'
import { verbClass } from './conjugate'
import { toRomaji } from './romaji'
import examplesJson from '../data/examples.json'

/** Phrases d'exemple écrites pour les mots qui n'apparaissent dans aucune phrase réelle (src/data/examples.json). */
const EXAMPLES = examplesJson as Record<string, { jp: string; kana: string; fr: string }>
export function exampleFor(wordId: string): Item | undefined {
  const e = EXAMPLES[wordId]
  if (!e) return undefined
  return { id: `ex:${wordId}`, kind: 'sentence', jp: e.jp, kana: e.kana, romaji: toRomaji(e.kana), fr: e.fr, pos: 'phrase', lvl: 'N5', deck: 'exemples', order: 0, note: 'Exemple' }
}

const isKanji = (ch: string | undefined) => !!ch && /[一-鿿]/.test(ch)

/** `needle` apparaît dans `hay` sans être collé à un autre kanji (évite « 行 » dans « 銀行 »). */
export function includesStandalone(hay: string, needle: string): boolean {
  let from = 0
  for (;;) {
    const i = hay.indexOf(needle, from)
    if (i < 0) return false
    const before = hay[i - 1]
    const after = hay[i + needle.length]
    const edgeKanji = isKanji(needle[0]) || isKanji(needle[needle.length - 1])
    if (!edgeKanji || ((!isKanji(needle[0]) || !isKanji(before)) && (!isKanji(needle[needle.length - 1]) || !isKanji(after)))) return true
    from = i + 1
  }
}

const VERB_LIKE = new Set(['v', 'i'])

export function stemOf(it: Item): { jp: string; kana: string } {
  // verbes et adjectifs en い : on retire la dernière syllabe (mot de dictionnaire → radical)
  if (VERB_LIKE.has(it.pos) && it.jp.length > 1) return { jp: it.jp.slice(0, -1), kana: it.kana.slice(0, -1) }
  return { jp: it.jp, kana: it.kana }
}

/** v1.43 : les mots de chaque phrase, découpés une seule fois (sinon la première carte met plusieurs secondes à s'afficher). */
const tokenCache = new WeakMap<Item, string[]>()
function tokensOf(sentence: Item): string[] {
  let tokens = tokenCache.get(sentence)
  if (!tokens) tokenCache.set(sentence, (tokens = sentence.kana.split(/\s+/).filter(Boolean)))
  return tokens
}

/** Les 5 kana de la rangée d'un verbe en う (く → か き く け こ), plus le son de la forme en て (書いて, 飲んで, 待って). */
const GODAN_NEXT: Record<string, string> = {
  う: 'わいうえおっ', く: 'かきくけこいっ', ぐ: 'がぎぐげごい', す: 'さしすせそ', つ: 'たちつてとっ',
  ぬ: 'なにぬねのん', ぶ: 'ばびぶべぼん', む: 'まみむめもん', る: 'らりるれろっ',
}
const ICHIDAN_NEXT = 'るたてなまれらよちとずそすつに'
const ADJ_NEXT = 'いくかけさそすめ'

/** v1.72 : ce qui peut suivre le radical. Sans ça, 通す recevait 通る, et 赤い recevait 開かない (« あか »). */
function nextKana(word: Item): string | null {
  if (!VERB_LIKE.has(word.pos) || word.jp.length < 2) return null
  if (word.pos === 'i') return ADJ_NEXT
  const cls = verbClass(word)
  if (cls === 'ichidan') return ICHIDAN_NEXT
  return cls === 'godan' ? (GODAN_NEXT[word.kana.slice(-1)] ?? null) : null
}

/** `text` contient-il `stem` suivi d'une terminaison possible ? */
function followed(text: string, stem: string, next: string | null): boolean {
  for (let i = text.indexOf(stem); i >= 0; i = text.indexOf(stem, i + 1)) {
    if (!next || next.includes(text[i + stem.length] ?? '?')) return true
  }
  return false
}

/** Le mot est-il écrit tel quel (kanji du mot ou de ses autres écritures) dans la phrase, avec sa lecture ? */
function writtenIn(word: Item, sentence: Item, stem: { jp: string; kana: string }, tokens: string[]): boolean {
  const next = nextKana(word)
  const verb = VERB_LIKE.has(word.pos)
  const forms = [word.jp, ...(word.alt ?? [])].filter(hasKanji).map((f) => (verb && f.length > 1 ? f.slice(0, -1) : f))
  // collé à un autre kanji (国際免許, 一番人気) : accepté si la phrase le lit bien comme un mot à part
  if (word.kana.length >= 3 && tokens.includes(word.kana) && forms.some((f) => sentence.jp.includes(f))) return true
  if (!forms.some((f) => hasKanji(f) && includesStandalone(sentence.jp, f) && followed(sentence.jp, f, next))) return false
  // 来る change de lecture (くる, きます, こない) : le kanji suffit. 開く se lit あく ou ひらく : la lecture doit suivre.
  if (word.jp === '来る') return true
  if (word.jp === '来') return false // préfixe (来週) : 来た et 来ない sont le verbe 来る
  if (stem.kana.length >= 3) return followed(sentence.kana.replace(/\s+/g, ''), stem.kana, next)
  return tokens.some((t) => (stem.kana.length >= 2 || t.startsWith(stem.kana)) && followed(t, stem.kana, next))
}

/** Ces mots s'écrivent en kanji : en kana dans une phrase, c'est toujours autre chose (きた = « venu », いつか = « un jour »). */
const KANJI_ONLY = new Set(['北', '五日', '以内', '法', '増す', '板', '沖', '来'])

/**
 * v1.72 : `twin` = un autre mot du deck se prononce pareil (早い et 速い, 橋 et 箸). Avant, la prononciation suffisait :
 * 速い recevait une phrase écrite avec 早い. Maintenant, un mot qui a des kanji doit être écrit avec les siens ;
 * en kana dans la phrase, il n'est accepté que si aucun autre mot ne se prononce pareil.
 */
export function matchesWord(word: Item, sentence: Item, twin = false): boolean {
  const tokens = tokensOf(sentence)
  const stem = stemOf(word)
  const kanji = hasKanji(word.jp)
  if (kanji && writtenIn(word, sentence, stem, tokens)) return true
  if (kanji && (twin || KANJI_ONLY.has(word.jp))) return false
  // Écrit en kana dans la phrase. Une carte en kana (りっぱ) peut aussi y être en kanji (立派) si rien d'autre ne se prononce pareil.
  const literal = (k: string) => sentence.jp.includes(k) || (!kanji && !twin)
  if (word.kana.length >= 2 && tokens.includes(word.kana) && literal(word.kana)) return true
  // forme conjuguée : un radical de 2 kana (ある, いき…) est trop court pour être sûr quand le mot a des kanji
  const next = nextKana(word)
  if (!VERB_LIKE.has(word.pos) || stem.kana.length < (kanji ? 3 : 2) || !literal(stem.kana)) return false
  return tokens.some((t) => t.startsWith(stem.kana) && t.length <= stem.kana.length + 6 && (next ? next.includes(t[stem.kana.length] ?? '?') : t.length > stem.kana.length))
}

const SOURCE_RANK: Record<string, number> = { vid3: 0, vid1: 0, vid2: 0, phrases: 1, perso: 2 }

/** Index mot → phrases (max 2), calculé une fois par catalogue. */
export function buildContextIndex(items: Item[]): Map<string, Item[]> {
  const sentences = items.filter((i) => i.kind === 'sentence' || (i.kind === 'custom' && i.jp.length > 6))
  const flats = sentences.filter((s) => s.jp.length <= 60).map((s) => [s, s.kana.replace(/\s+/g, '')] as const)
  const out = new Map<string, Item[]>()
  const same = new Map<string, Set<string>>()
  for (const w of items) if (w.kind === 'word') same.set(w.kana, (same.get(w.kana) ?? new Set()).add(w.jp))
  for (const w of items) {
    if (w.kind !== 'word') continue
    const twin = (same.get(w.kana)?.size ?? 0) > 1
    const hits: Item[] = []
    // sa prononciation n'est nulle part dans la phrase : inutile de regarder de plus près (くる devient き ou こ)
    const sound = w.jp === '来る' ? '' : stemOf(w).kana
    for (const [s, flat] of flats) {
      if (flat.includes(sound) && matchesWord(w, s, twin)) hits.push(s)
    }
    hits.sort((a, b) => (SOURCE_RANK[a.deck] ?? 3) - (SOURCE_RANK[b.deck] ?? 3) || Math.abs(a.jp.length - 16) - Math.abs(b.jp.length - 16))
    const ex = exampleFor(w.id)
    const picked = hits.slice(0, 2)
    // un exemple écrit complète seulement s'il reste de la place (les vraies phrases passent d'abord)
    if (ex && picked.length < 2) picked.push(ex)
    if (picked.length) out.set(w.id, picked)
  }
  return out
}

export function contextIndex(items: Item[]): Map<string, Item[]> {
  if (!cache || cache.key !== items.length) cache = { key: items.length, idx: buildContextIndex(items) }
  return cache.idx
}

let cache: { key: number; idx: Map<string, Item[]> } | null = null
export function contextFor(word: Item, items: Item[]): Item[] {
  if (word.kind !== 'word') return []
  return contextIndex(items).get(word.id) ?? []
}
