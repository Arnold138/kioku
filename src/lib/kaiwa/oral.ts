// v1.53 — Kioku 会話 : juger ce qu'il dit comme de l'oral.
// 1. La transcription met un point quand il cherche ses mots : ce n'est pas une faute, on recolle sa phrase.
// 2. Une phrase lue dans les idées affichées à ce moment-là rapporte très peu ; ses propres phrases comptent en entier.
import type { Hint, Line } from './session'
import { bare } from './struggle'

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
/** ce qui peut vraiment finir une phrase */
const ENDS = /(です|ます|でした|ました|ません|ましょう|ください|さい|だ|だった|か|ね|よ|よね|から|けど|好き|すき|[るたいうくすむぶぬつぐ]|はい|うん|ええ|え|あ|ああ|どうぞ|ありがとう|こんにちは|こんばんは)$/
/** une phrase ne commence jamais par を ; は, が, に, で… seulement s'ils ne sont pas le début d'un autre mot */
const JOIN = /^(を|は(?![いじや])|が(?!ん)|に(?!ほん|く|ち|じ)|へ(?!え|ぇ|や)|の(?![りみ])|で(?!も|は|ん|き)|と(?!て|も|き|け|し|こ)|も(?!う|っ|し|ち)|から(?!い)|まで|より|です|でした)/

/** Sa phrase sans les points de la transcription qui tombent au milieu. Les vraies fins de phrase restent. */
export function oral(text: string): string {
  if (!JP.test(text)) return text
  const parts = text.split(/[。．]+/)
  return parts.reduce((out, p, i) => {
    if (!i) return p
    const next = p.trimStart()
    const prev = out.trimEnd()
    if (!next) return `${out}。${p}`
    if (next.startsWith('を')) return prev.replace(/、$/, '') + next
    if (!JP.test(prev.slice(-1)) || !JP.test(next[0]) || ENDS.test(prev)) return `${out}。${p}`
    return JOIN.test(next) ? prev + next : `${prev}、${next}`
  })
}

// ───────── Phrases reprises des idées ─────────
const HEAD = /^(はい|いいえ|うん|ええ|ああ|あ|えっと|えーと|えー|あの|そうですね|じゃあ|でも|そして|(私|僕|俺|わたし|ぼく)(は|も))+/
/** fins de phrase trop courantes pour prouver qu'il a lu l'idée : 「…が好きです」, 「…たいです」 */
const TAIL = /((が|は)?(大|だい)?(好き|すき)|(が)?(ほし|欲し)い)?(と思い|とおもい)?(です|ます|でした|ました|ません|ませんでした)?(か|ね|よ|から)*$/
const stem = (t: string) => bare(t).replace(HEAD, '').replace(TAIL, '')
const sentences = (t: string) => (t.match(/[^。！？!?\n]+/g) ?? []).filter((s) => JP.test(s) && bare(s))

/** Combien de caractères de `a` se retrouvent dans `b`, par morceaux d'au moins 2 caractères et dans l'ordre. */
function shared(a: string, b: string): number {
  let best = 0, ia = 0, ib = 0
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    let n = 0
    while (i + n < a.length && a[i + n] === b[j + n]) n++
    if (n > best) { best = n; ia = i; ib = j }
  }
  if (best < 2) return 0
  return best + shared(a.slice(0, ia), b.slice(0, ib)) + shared(a.slice(ia + best), b.slice(ib + best))
}

/** Une phrase contre une idée : 1 = la même, 0,5 = l'idée avec un mot changé, 0 = sa phrase à lui. */
function against(said: string, idea: string): number {
  if (bare(said).replace(HEAD, '') === bare(idea).replace(HEAD, '')) return 1
  const a = stem(said)
  if (a.length < 3) return 0
  const b = stem(idea)
  const n = shared(a, b)
  // toute l'idée, avec seulement un petit mot en plus (「あとは、…」)
  if (b.length >= 4 && n / b.length >= 0.95 && a.length - n <= 3 && !/[\u30a1-\u30fa\u4e00-\u9fff]/.test(a.replace(b, ''))) return 1
  const part = n / a.length
  return part >= 0.85 ? 1 : part >= 0.6 ? 0.5 : 0
}

/** v1.61 : sa phrase est-elle, en gros, une de celles-là (entendue ou lue juste avant) ? */
export const near = (said: string, others: string[]) => others.some((o) => against(said, o) > 0)

/** La part de sa réplique reprise des idées qui étaient à l'écran (0 → 1). */
export function copied(text: string, ideas: string[] | undefined): number {
  if (!ideas?.length) return 0
  const mine = sentences(oral(text))
  const all = mine.reduce((n, s) => n + bare(s).length, 0)
  if (!all) return 0
  const whole = ideas.flatMap((x) => [x, ...sentences(x)])
  return mine.reduce((n, s) => n + Math.max(0, ...whole.map((i) => against(s, i))) * bare(s).length, 0) / all
}

export const ideaTexts = (hs: Hint[]): string[] => hs.flatMap((h) => [h.full, h.kana]).filter((x): x is string => !!x)

/** La ligne est-elle une idée lue, plutôt qu'une phrase à lui ? */
export const isCopy = (l: Pick<Line, 'text' | 'ideas'>) => copied(l.text, l.ideas) >= 0.75

/** Sur la conversation : ses phrases japonaises, celles lues dans les idées, et la part qui vient vraiment de lui. */
export interface Aid { t: number; c: number; own: number }
/** Une idée lue rapporte quand même un peu : il l'a prononcée. */
export const COPY_WORTH = 0.15
export function aidOf(lines: Pick<Line, 'who' | 'text' | 'ideas'>[]): Aid {
  // « はい » ou un mot isolé ne pèse ni pour ni contre
  const mine = lines.filter((l) => l.who === 'me' && JP.test(l.text) && bare(l.text).length >= 4)
  if (!mine.length) return { t: 0, c: 0, own: 1 }
  const parts = mine.map((l) => copied(l.text, l.ideas))
  return { t: mine.length, c: parts.filter((p) => p >= 0.75).length, own: 1 - (parts.reduce((a, b) => a + b, 0) * (1 - COPY_WORTH)) / mine.length }
}
