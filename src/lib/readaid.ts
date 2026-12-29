// v1.49 — Aides de lecture des phrases à trous et à remettre en ordre : kana, rōmaji, français, à cocher.
// Le choix est gardé dans les réglages (`readAid`, optionnel). Logique pure (testée) ; les cases sont dans AidChips.tsx.
import type { Block } from './blocks'
import { glossInRange, glossWords, segmentGloss, type Gloss } from './gloss'
import { baseItems, type Item } from './deck'
import { toRomaji } from './romaji'

export interface ReadAid { kana: boolean; ro: boolean; fr: boolean }

let extra: Array<[string, string]> | null = null
const deckWords = () => (extra ??= baseItems.filter((i) => i.kind === 'word').map((i) => [i.jp, i.fr]))

/** Réglage stocké en texte court : « k » kana, « r » rōmaji, « f » français. Absent (jamais touché) = rōmaji. */
export const parseReadAid = (s: string | undefined): ReadAid => {
  const v = s ?? 'r'
  return { kana: v.includes('k'), ro: v.includes('r'), fr: v.includes('f') }
}
export const formatReadAid = (a: ReadAid): string => (a.kana ? 'k' : '') + (a.ro ? 'r' : '') + (a.fr ? 'f' : '')

/**
 * v1.69 — Les mêmes cases sur les cartes de mots (réglage à part, `wordAid`).
 * Jamais touché : `auto`, l'aide qui s'efface selon la carte. Dès qu'une case est touchée, c'est le choix d'Arnold, pour tous les mots.
 */
export const parseWordAid = (s: string | undefined, auto: ReadAid): ReadAid =>
  s === undefined ? auto : { kana: s.includes('k'), ro: s.includes('r'), fr: false }

const spaced = (b: Block) => (b.sp ?? b.kana).replace(/\s+/g, ' ').trim()
const noPunct = (s: string) => s.replace(/[\s、。！？!?，．]/g, '')

/** La lecture en kana, mots séparés. Vide si le bloc est déjà écrit en kana. */
export const kanaLine = (b: Block): string => (noPunct(b.kana) === noPunct(b.jp) ? '' : spaced(b))
export const roLine = (b: Block): string => toRomaji(spaced(b))

/** Mots dont le sens du dictionnaire, seul, trompe dans une phrase. */
const FIXED: Record<string, string> = {
  お願い: "s'il vous plaît", ください: "s'il vous plaît", すみません: 'excusez-moi', いくら: 'combien', 何時: 'quelle heure',
  高い: 'cher / haut', もう: 'déjà / encore', 前: 'avant / devant', 時: 'quand', すごく: 'très', ばかり: 'tout juste',
  かも: 'peut-être', しれません: '', しれない: '', なさい: '', おかえり: 'bon retour', おやすみ: 'bonne nuit',
  みたいな: 'comme', みたいに: 'comme', なんです: '', なんですが: '', ほう: 'plutôt', せい: 'à cause de', くれる: 'pour moi', くれます: 'pour moi', よろしく: "merci d'avance"
}
/** Blocs entiers dont le sens n'est pas la somme de leurs mots. */
const WHOLE: Record<string, string> = {
  それから: 'ensuite', かも: 'peut-être', かもしれない: 'peut-être', かもしれません: 'peut-être', ごちそうさまでした: 'merci pour le repas', 実は: 'en fait', でも: 'mais', 何か: 'quelque chose', だったら: 'dans ce cas'
}
const TAIL = /[、。！？!?，．]+$/
const de = (s: string) => (/^[aeiouhéèêâîô]/i.test(s) ? `d'${s}` : `de ${s}`)
/** Verbes d'appui après 〜て : « être », « finir » ou « voir » n'y veulent plus rien dire. */
const HELPERS: Array<[RegExp, string]> = [
  [/^(い[るたな]|いま|いれ)/, 'en train de'], [/^(しま|しまっ|ある|あり|く[るれ]|き[たてま]|来)/, ''], [/^み(る|ま|た|て|れ)/, 'essayer'],
  [/^もらえ/, 'pourriez-vous'], [/^(いい|いけ)/, '']
]
const DIGITS: Record<string, string> = { 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9', 十: '10', 何: 'combien' }

/** Le sens court d'un mot. Vide pour les particules et « です » : c'est justement ce qu'il faut trouver. */
export function shortFr(w: Gloss, prev?: Gloss): string {
  if (prev && /[てで]$/.test(prev.s) && prev.g?.includes('forme en て')) {
    const h = HELPERS.find(([re]) => re.test(w.s))
    if (h) return h[1]
  }
  if (w.s === '日' && prev?.s.endsWith('曜')) return ''
  if (w.s === 'から') return prev?.g?.includes('forme en て') ? 'après' : prev && /[いうくすつぬむるただん]$/.test(prev.s) ? 'parce que' : 'depuis'
  if (FIXED[w.s] !== undefined) return FIXED[w.s]
  const fr = w.fr ?? ''
  if (!fr || /^(particule|fin de phrase|explication|familier|\()/.test(fr) || /^«\s*(c'(est|était)|ce n'est)/.test(fr)) return ''
  const num = fr.match(/^(\S+) \(nombre\) \+ (\S+) : ([^(]+)/)
  if (num) {
    const n = DIGITS[num[1]] ?? num[1]
    return /^(objets|compteur)/.test(num[3]) ? n : `${n} ${num[1] === '何' ? de(num[3].trim()) : num[3].trim()}`
  }
  const quoted = fr.match(/^«\s*([^»,]+?)…?\s*[»,]/)
  const base = (quoted ? quoted[1] : fr.split(/[;,(…]/)[0]).trim()
  if (!base) return ''
  const g = w.g ?? ''
  if (g.includes('négatif')) return /^(ne |il n'y a pas)/.test(base) ? base : `ne pas ${base}`
  if (g.includes('avoir envie de') && w.base !== 'みる') return `envie ${de(base)}`
  // « passé » est aussi écrit, à tort, sur 有名な ou 着いたら : on ne le garde que pour une vraie forme en た
  return /passé/.test(g) && /[ただ]$/.test(w.s) ? `${base} (passé)` : base
}

/** Suivi de か, un mot de question veut dire « quelque… ». */
const INDEFINITE: Record<string, string> = { 誰: "quelqu'un", だれ: "quelqu'un", どこ: 'quelque part', いつ: 'un jour' }
const join = (ws: Gloss[], before?: Gloss) => {
  const out: string[] = []
  ws.forEach((w, i) => {
    if (i > 0 && w.s.startsWith('そう')) return // 眠そう : « avoir l'air », pas « c'est ça »
    const t = ws[i + 1]?.s === 'か' && INDEFINITE[w.s] ? INDEFINITE[w.s] : shortFr(w, ws[i - 1] ?? before)
    if (t && !out.includes(t)) out.push(t)
  })
  return out.join(' · ')
}

/** Le français de chaque bloc d'une phrase, d'après ses propres mots. */
export function blocksFr(id: string, jp: string, blocks: Block[]): string[] {
  let pos = 0
  let before: Gloss | undefined
  return blocks.map((b) => {
    const core = b.jp.replace(TAIL, '')
    const at = jp.indexOf(core, pos)
    if (at < 0) return pieceFr(b.jp)
    pos = at + core.length
    const ws = glossInRange(id, jp, at, pos)
    const prev = before
    before = ws[ws.length - 1] ?? before
    // mots connus de la phrase : on s'y fie, même s'il n'y a rien à dire (particule, « です »)
    return WHOLE[core] ?? (ws.length ? join(ws, prev) : pieceFr(b.jp))
  })
}

/** Le français d'un bloc intrus (il n'est pas dans la phrase) : ses mots sont retrouvés dans les autres phrases. */
export const pieceFr = (jp: string): string => WHOLE[jp.replace(TAIL, '')] ?? join(segmentGloss(jp, deckWords()))

/** Un mot du deck retrouvé dans la phrase : même lecture, et écrit pareil (はし « pont » n'est pas はし « baguettes »). */
function deckWordFr(tok: string, jp: string): string {
  if (tok.length < 2) return ''
  let best: Item | null = null
  for (const w of baseItems) {
    if (w.kind !== 'word') continue
    const verb = (w.pos === 'v' || w.pos === 'i') && w.kana.length > 2
    const hit = w.kana === tok ? jp.includes(w.jp) : verb && tok.startsWith(w.kana.slice(0, -1)) && jp.includes(w.jp.slice(0, -1))
    if (hit && (!best || w.kana.length > best.kana.length)) best = w
  }
  return best ? shortFr({ s: best.jp, r: best.kana, fr: best.fr }) : ''
}

/** Le français de chaque mot d'une carte à trous en kana : les mots sont recalés sur leur lecture. */
export function tokensFr(id: string, tokens: string[], jp = ''): string[] {
  const words = glossWords(id) ?? []
  const reads = words.map((w) => noPunct(w.r))
  const toks = tokens.map(noPunct)
  if (!words.length || reads.join('') !== toks.join(''))
    return toks.map((t) => { const i = reads.indexOf(t); return i >= 0 ? shortFr(words[i], words[i - 1]) : deckWordFr(t, jp) })
  const starts: number[] = []
  reads.reduce((p, r, i) => { starts[i] = p; return p + r.length }, 0)
  let a = 0
  return toks.map((t) => {
    const b = a + t.length
    const mine = words.filter((_, i) => starts[i] >= a && starts[i] < b)
    a = b
    return join(mine)
  })
}
