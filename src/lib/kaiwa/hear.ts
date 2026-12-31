// v1.74 — Kioku 会話 : ce que le correcteur a entendu, comparé à la transcription de Google.
// Google écrit souvent la phrase juste : une particule de trop (« を ») ou une mauvaise terminaison disparaît de l'écran.
import { katakanaToHiragana } from '../romaji'

/** Une différence : `del` est écrit par Google mais pas entendu, `ins` est entendu mais pas écrit. */
export interface Hunk { at: number; end: number; del: string; ins: string }
export interface Bit { t: string; d?: '+' | '-' }

const SKIP = /[\s、。！？!?「」『』…・,.]/
const HIRA = /^[ぁ-ゖ]{0,3}$/
/** hésitations : jamais une faute, jamais une différence à montrer */
const FILLER = /^(え|えと|えっと|あ|あの|う|うん|ん|んと|お|っ)$/

/** Les petites différences en hiragana (particules, terminaisons). Rien si les deux phrases ne se ressemblent pas. */
export function hunks(google: string, heard: string): Hunk[] {
  const norm = (t: string) => [...t].map((c, i) => ({ c: katakanaToHiragana(c), raw: c, i })).filter((x) => !SKIP.test(x.raw))
  const a = norm(google), b = norm(heard)
  if (a.length < 4 || b.length < 4 || a.length > 200 || b.length > 200) return []
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i].c === b[j].c ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  if (L[0][0] / Math.max(a.length, b.length) < 0.6) return []
  const out: Hunk[] = []
  let i = 0, j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].c === b[j].c) { i++; j++; continue }
    const i0 = i, j0 = j
    while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && a[i].c === b[j].c)) {
      if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) i++
      else j++
    }
    const del = a.slice(i0, i).map((x) => x.raw).join(''), ins = b.slice(j0, j).map((x) => x.raw).join('')
    // juste après le caractère d'avant : la ponctuation de Google reste derrière
    const at = i > i0 ? a[i0].i : i0 ? a[i0 - 1].i + 1 : 0
    if (HIRA.test(del) && HIRA.test(ins) && !(FILLER.test(ins) && !del) && !(FILLER.test(del) && !ins)) out.push({ at, end: i > i0 ? a[i - 1].i + 1 : at, del, ins })
  }
  return out.length <= 3 ? out : []
}

/** La phrase de Google avec, à ces endroits, ce que le correcteur a entendu. */
export function withHeard(google: string, hs: Hunk[]): string {
  return [...hs].reverse().reduce((t, h) => t.slice(0, h.at) + h.ins + t.slice(h.end), google)
}

/** Pour l'écran : sa phrase, avec ce qui a été entendu en plus (+) et ce qui n'a pas été entendu (-). */
export function bitsOf(text: string, heard?: string): Bit[] {
  const hs = heard ? hunks(text, heard) : []
  const out: Bit[] = []
  let at = 0
  for (const h of hs) {
    if (h.at > at) out.push({ t: text.slice(at, h.at) })
    if (h.del) out.push({ t: text.slice(h.at, h.end), d: '-' })
    if (h.ins) out.push({ t: h.ins, d: '+' })
    at = h.end
  }
  if (at < text.length || !out.length) out.push({ t: text.slice(at) })
  return out
}
