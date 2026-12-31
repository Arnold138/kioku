// v1.74 — Kioku 会話 : la lecture d'une phrase (kana, rōmaji) trouvée tout de suite sur le téléphone, sans demander à Google.
// Sert aux boutons « かな » et « rōmaji » : l'affichage change au toucher, même sans réseau ou quand la limite du jour est atteinte.
import wordsJson from '../../data/words.json'
import { glossRows } from '../gloss'

export interface Yomi { s: string; r: string }
const KANJI = /[\u3400-\u9fff々]/
const KANJI_ONLY = /^[\u3400-\u9fff々]$/
const NUM = /[0-9０-９一二三四五六七八九十百千万何数]/

let dict: { size: number; map: Map<string, Set<string>> } | null = null
/** Écriture → lectures connues. Les verbes et adjectifs y sont aussi sans leur terminaison (食べる → 食べ). */
function readings(): Map<string, Set<string>> {
  const rows = glossRows()
  if (dict?.size === rows.length) return dict.map
  const map = new Map<string, Set<string>>()
  const add = (s: string, r: string) => {
    if (!s || !r || !KANJI.test(s) || KANJI.test(r)) return
    map.set(s, (map.get(s) ?? new Set()).add(r))
  }
  const word = (s: string, r: string) => {
    add(s, r)
    if (s.length > 1 && s.slice(-1) === r.slice(-1) && /[うくぐすつぬぶむるい]$/.test(s) && s !== '来る') add(s.slice(0, -1), r.slice(0, -1))
  }
  for (const w of wordsJson as Array<{ jp: string; kana: string; alt?: string[] }>) for (const s of [w.jp, ...(w.alt ?? [])]) word(s, w.kana)
  for (const [s, r, base, baseR] of rows) { add(s, r); if (base && baseR) word(base, baseR) }
  for (const [s, r] of [['来ま', 'きま'], ['来た', 'きた'], ['来て', 'きて'], ['来な', 'こな'], ['来ら', 'こら'], ['来る', 'くる'], ['来れ', 'くれ'], ['行った', 'いった'], ['行って', 'いって'], ['行か', 'いか'], ['行き', 'いき'], ['行く', 'いく'], ['行け', 'いけ'], ['行こ', 'いこ'], ['何で', 'なんで'], ['何の', 'なんの'], ['何と', 'なんと'], ['何を', 'なにを'], ['何が', 'なにが'], ['何か', 'なにか'], ['何も', 'なにも'], ['ご飯', 'ごはん'], ['お腹', 'おなか'], ['ごみ箱', 'ごみばこ'], ['お疲れ様', 'おつかれさま'], ['お客様', 'おきゃくさま'], ['お客さん', 'おきゃくさん']]) map.set(s, new Set([r]))
  dict = { size: rows.length, map }
  return map
}

/** une terminaison colle au mot d'avant : 食べ + まし + た → « tabemashita » */
const TAIL = /^(ます|まし|ませ|ましょ|た|て|だっ|ない|なかっ|なく|なけれ|たい|たく|たかっ|ん|う|よう|れ|れる|られ|られる|せ|せる|させ|させる|ちゃっ?|っ|ば|そう|る|い|く|かっ|けれ)$/
const SPLIT: Record<string, string[]> = { では: ['で', 'は'], には: ['に', 'は'], とは: ['と', 'は'], へは: ['へ', 'は'], からは: ['から', 'は'], までは: ['まで', 'は'] }

function cut(text: string): string[] {
  const S = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter
  return S ? [...new S('ja', { granularity: 'word' }).segment(text)].map((x) => x.segment) : [...text]
}

/**
 * La phrase mot par mot, avec sa lecture. `sure` : tout est lu, sans hésitation ; sinon l'écran montre quand même ce
 * résultat, puis le remplace par la lecture de Google si elle arrive. Un kanji inconnu reste tel quel.
 */
export function localReading(text: string): { words: Yomi[]; sure: boolean } {
  const map = readings()
  const segs = cut(text)
  const words: Yomi[] = []
  let sure = true
  const push = (s: string, r: string) => {
    const last = words[words.length - 1]
    if (last && (TAIL.test(s) && /[ぁ-ゖ\u3400-\u9fff々]$/.test(last.s) && (KANJI.test(last.s) || /^(でし|だっ|し|い|でしょ)/.test(last.s)))) { last.s += s; last.r += r }
    else words.push({ s, r })
  }
  /** un morceau que le dictionnaire ne connaît pas en entier : le plus long mot d'abord */
  const spell = (s: string, before: string): string => {
    const whole = map.get(s)
    if (whole?.size === 1 && s.length > 1) return [...whole][0]
    let r = ''
    for (let i = 0; i < s.length;) {
      if (!KANJI.test(s[i])) { r += s[i++]; continue }
      let n = Math.min(8, s.length - i)
      while (n > 0 && !map.has(s.slice(i, i + n))) n--
      if (!n) { sure = false; r += s[i++]; continue }
      const part = s.slice(i, i + n)
      const all = [...map.get(part)!]
      // un kanji seul collé à un autre (三人, 毎朝…) change souvent de lecture
      if (all.length > 1 || (KANJI_ONLY.test(part) && (/[\u3400-\u9fff々ァ-ヺーおご0-9０-９]/.test(s[i - 1] ?? before) || KANJI.test(s[i + n] ?? '')))) sure = false
      r += all[0]
      i += n
    }
    return r
  }
  for (let i = 0; i < segs.length;) {
    const seg = segs[i]
    if (SPLIT[seg]) { for (const x of SPLIT[seg]) words.push({ s: x, r: x }); i++; continue }
    // le plus long mot connu qui commence ici ; il peut finir au milieu d'un morceau suivant (食 + べられ, お + 腹)
    const rest = segs.slice(i, i + 5).join('')
    let len = Math.min(8, rest.length)
    while (len > 0 && !map.has(rest.slice(0, len))) len--
    if (!KANJI.test(seg) && len <= seg.length) { push(seg, seg); i++; continue }
    let n = 1
    for (let l = seg.length; l < len && i + n < segs.length; n++) l += segs[i + n].length
    const s = segs.slice(i, i + n).join('')
    const before = segs[i - 1]?.slice(-1) ?? ''
    if (NUM.test(before) && KANJI_ONLY.test(s[0]) && !map.has(segs[i - 1] + s)) sure = false // 3 + 時 : la lecture dépend du nombre
    const y = spell(s, before)
    if (/^何[をがもとの]$/.test(s)) words.push({ s: '何', r: y.slice(0, -1) }, { s: s[1], r: s[1] })
    else words.push({ s, r: y })
    i += n
  }
  return { words, sure }
}
