// v1.74 — Kioku 会話 : la lecture d'une phrase (kana, rōmaji) trouvée tout de suite sur le téléphone, sans demander à Google.
// Sert aux boutons « かな » et « rōmaji » : l'affichage change au toucher, même sans réseau ou quand la limite du jour est atteinte.
// v1.79 : découpe refaite. Le découpage de l'iPhone coupait au milieu des mots écrits en kana (« ro kuji ni oki ma shita ») ;
// on cherche maintenant la suite de mots connus la plus simple, verbes conjugués compris (« roku ji ni okimashita »).
import wordsJson from '../../data/words.json'
import { verbClass } from '../conjugate'
import { glossRows } from '../gloss'
import { katakanaToHiragana, toRomaji } from '../romaji'

export interface Yomi { s: string; r: string }
const KANJI = /[\u3400-\u9fff々]/
const PUNCT = /^[\s、。，．,.！？!?…・「」『』（）()〜~：:\n]$/

/** Une écriture connue : ses lectures, son prix (le plus petit total gagne) et les terminaisons qui peuvent suivre. */
interface Entry { r: string[]; cost: number; ends?: string[] }
type Dict = Map<string, Entry[]>

const MASU = ['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'まして', 'たい', 'たく', 'たくない', 'たくて', 'たかった', 'たくなかった', 'ながら', 'なさい', 'やすい', 'にくい', 'すぎ', 'すぎる', 'すぎた', 'すぎました', 'すぎて', 'そう', 'たがって', '方']
const NAI = ['ない', 'なかった', 'なくて', 'なく', 'なければ', 'なきゃ', 'ないで', 'ず', 'ずに']
const RERU = ['る', 'た', 'て', 'ます', 'ました', 'ません', 'ませんでした', 'ば', 'たら', ...NAI]
const ICHI = [...MASU, ...RERU, ...['られ', 'させ'].flatMap((a) => RERU.map((e) => a + e)), 'よう', 'ろ', 'たり', 'てる', 'てた', 'てます', 'てました', 'てません']
const ADJ = ['い', 'く', 'くて', 'くない', 'くなかった', 'くなって', 'かった', 'かったら', 'ければ', 'さ', 'すぎ', 'すぎる', 'すぎます', 'すぎました', 'そう']
const ROW: Record<string, [string, string, string, string, string]> = { う: ['わ', 'い', 'え', 'お', 'っ'], く: ['か', 'き', 'け', 'こ', 'い'], ぐ: ['が', 'ぎ', 'げ', 'ご', 'い'], す: ['さ', 'し', 'せ', 'そ', 'し'], つ: ['た', 'ち', 'て', 'と', 'っ'], ぬ: ['な', 'に', 'ね', 'の', 'ん'], ぶ: ['ば', 'び', 'べ', 'ぼ', 'ん'], む: ['ま', 'み', 'め', 'も', 'ん'], る: ['ら', 'り', 'れ', 'ろ', 'っ'] }
/** Petits mots écrits en kana : particules, « être », mots de liaison. */
const SMALL = 'は が を に で と も の へ や か ね よ な わ から まで より だけ しか など ので のに けど けれど けれども でも し って です でした だ だった じゃ ない なかった なくて でしょう でしょうか だろう ください みたい そう よう ごろ ころ ぐらい くらい ほど ずつ たち さん くん ちゃん さま もう まだ また とても ちょっと すこし もっと いちばん たくさん そして それから それで だから じゃあ ええ うん はい いいえ えっと あの その この どの これ それ あれ どれ ここ そこ あそこ どこ なに なん だれ いつ いくら いくつ どう どうして なぜ どんな こんな そんな あんな いい よく よかった よくない よかったら こと もの とき ところ わけ はず つもり ため とか たら なら ば すごい すごく へえ わあ えっ あっ ああ おお さあ まあ ごめん ごめんね ごめんなさい ありがとう おはよう こんにちは こんばんは おやすみ おやすみなさい すみません お ご かな かも かもしれない かもしれません きっと たぶん やっぱり ほんと ほんとう ほんとに ほんとうに ひとり ふたり'.split(' ')
const COUNT: Array<[string, string]> = [['一', 'いち'], ['二', 'に'], ['三', 'さん'], ['四', 'よん'], ['五', 'ご'], ['六', 'ろく'], ['七', 'なな'], ['八', 'はち'], ['九', 'きゅう'], ['十', 'じゅう'], ['百', 'ひゃく'], ['千', 'せん'], ['万', 'まん']]
const HOURS: Array<[string, string]> = [['一', 'いち'], ['二', 'に'], ['三', 'さん'], ['四', 'よ'], ['五', 'ご'], ['六', 'ろく'], ['七', 'しち'], ['八', 'はち'], ['九', 'く'], ['十', 'じゅう'], ['十一', 'じゅういち'], ['十二', 'じゅうに'], ['何', 'なん']]

let dict: { size: number; map: Dict } | null = null
function lexicon(): Dict {
  const rows = glossRows()
  if (dict?.size === rows.length) return dict.map
  const map: Dict = new Map()
  const add = (s: string, r: string, cost: number, ends?: string[]) => {
    if (!s || !r || KANJI.test(r)) return
    const l = map.get(s) ?? map.set(s, []).get(s)!
    const same = l.find((e) => e.ends === ends)
    if (!same) l.push({ r: [r], cost, ends })
    else { same.cost = Math.min(same.cost, cost); if (!same.r.includes(r)) same.r.push(r) }
  }
  /** la même chose en kanji et tout en kana */
  const both = (s: string, r: string, ends?: string[], kana = r.length > 2 ? 1 : 1.3) => {
    if (KANJI.test(s)) add(s, r, 0.8, ends)
    if (s.startsWith('似合')) return // en kana, il se confondrait avec に + 会う (ともだちにあいました)
    // un mot d'un seul kana (歯, 木, 絵…) se confondrait avec une particule
    if (r.length > 1 || ends) add(r, r, kana, ends)
  }
  const verb = (s: string, r: string) => {
    if (/(する|為る)$/.test(s) || r === 'くる' || s === '行く') return // plus bas
    const c = verbClass({ jp: s, kana: r })
    const a = s.slice(0, -1), b = r.slice(0, -1), end = r.slice(-1)
    both(s, r)
    if (!b || s.slice(-1) !== end) return
    if (c === 'ichidan') return both(a, b, ICHI, b.length > 1 ? 1.1 : 1.6)
    const w = ROW[end]
    if (!w) return
    const t = /[ぬぶむぐ]/.test(end) ? 'で' : 'て', d = t === 'で' ? 'だ' : 'た'
    both(a + w[0], b + w[0], [...NAI, ...['れ', 'せ'].flatMap((x) => RERU.map((e) => x + e))])
    both(a + w[1], b + w[1], MASU, 1.1)
    both(a + w[2], b + w[2], RERU, 1.2)
    both(a + w[3] + 'う', b + w[3] + 'う')
    for (const x of [t, `${t}る`, `${t}た`, `${t}ます`, `${t}ました`, `${t}ません`, d, `${d}ら`, `${d}り`]) both(a + w[4] + x, b + w[4] + x)
  }
  for (const w of wordsJson as Array<{ jp: string; kana: string; alt?: string[]; pos?: string }>) {
    for (const s of [w.jp, ...(w.alt ?? [])]) {
      if (w.pos === 'v') verb(s, w.kana)
      else {
        both(s, w.kana)
        if (w.pos === 'i' && s.length > 1 && s.endsWith('い') && w.kana.endsWith('い')) both(s.slice(0, -1), w.kana.slice(0, -1), ADJ)
      }
    }
  }
  for (const [s, r, base, baseR] of rows) {
    if (!r || PUNCT.test(s)) continue
    both(s, r)
    if (base && baseR && /[うくぐすつぬぶむる]$/.test(base)) verb(base, baseR)
  }
  for (const w of SMALL) add(w, w, w.length > 1 ? 0.9 : 1)
  add('し', 'し', 1, ['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'たい', 'たく', 'たくない', 'たかった', 'ながら', 'なさい', 'て', 'た', 'たら', 'たり', 'てる', 'てた', 'てました', 'よう', ...NAI])
  for (const x of ['する', 'すれば', 'しろ', 'される', 'された', 'されました', 'させる', 'できる']) add(x, x, 1)
  for (const [a, b] of [['来', 'き'], ['き', 'き']]) add(a, b, 1, ['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'たい', 'たく', 'たかった', 'て', 'た', 'たら', 'たり', 'てる', 'てた', 'てました'])
  for (const [a, b] of [['来る', 'くる'], ['来れば', 'くれば'], ['来ない', 'こない'], ['来なかった', 'こなかった'], ['来なくて', 'こなくて'], ['来られる', 'こられる'], ['来られます', 'こられます'], ['来よう', 'こよう'], ['行く', 'いく'], ['行こう', 'いこう'], ['行けば', 'いけば'], ...['て', 'てる', 'てた', 'てました', 'た', 'たら', 'たり'].map((x) => [`行っ${x}`, `いっ${x}`])]) { map.delete(a); add(a, b, 0.8); add(b, b, 1) }
  both('行か', 'いか', NAI); both('行き', 'いき', MASU, 1); both('行け', 'いけ', RERU)
  // « être là », aussi après une forme en て (見ています → mite imasu)
  for (const x of ['います', 'いました', 'いません', 'いませんでした', 'いる', 'いた', 'いて', 'いない', 'いなかった', 'いたら', 'あります', 'ありました', 'ありません', 'ありませんでした', 'ある', 'あった', 'あって', 'みます', 'みました', 'みたい', 'みて', 'しまいました', 'しまった', 'おきます']) add(x, x, 1)
  for (const [n, r] of COUNT) { add(n, r, 1); add(`${r}にん`, `${r}にん`, 1); add(`${n}人`, `${r}にん`, 0.75) }
  for (const [n, r] of HOURS) { add(`${n}時`, `${r}じ`, 0.7); add(`${r}じ`, `${r}じ`, 1) }
  for (const [a, b] of [['寿司', 'すし'], ['すし', 'すし'], ['一人', 'ひとり'], ['二人', 'ふたり'], ['四人', 'よにん'], ['七人', 'しちにん'], ['四月', 'しがつ'], ['七月', 'しちがつ'], ['九月', 'くがつ'], ['今日', 'きょう'], ['昨日', 'きのう'], ['明日', 'あした'], ['何', 'なに'], ['何で', 'なんで'], ['何て', 'なんて'], ['何と', 'なんと'], ['何の', 'なんの'], ['何だ', 'なんだ'], ['何か', 'なにか'], ['何も', 'なにも'], ['何です', 'なんです'], ['何でした', 'なんでした'], ['何人', 'なんにん'], ['私', 'わたし'], ['人', 'ひと'], ['ご飯', 'ごはん'], ['お腹', 'おなか'], ['ごみ箱', 'ごみばこ'], ['お疲れ様', 'おつかれさま'], ['お客様', 'おきゃくさま'], ['お客さん', 'おきゃくさん'], ['半', 'はん'], ['分', 'ふん']]) { map.delete(a); add(a, b, 0.75) }
  both('美味し', 'おいし', ADJ)
  dict = { size: rows.length, map }
  return map
}

/** Le même genre de caractère d'affilée : un mot en katakana, un nombre, un mot en lettres. */
const AFTER: Record<string, string> = { 時: 'じ', 分: 'ふん', 人: 'にん', 月: 'がつ', 日: 'にち', 年: 'ねん', 円: 'えん', 歳: 'さい', 回: 'かい', 番: 'ばん' }
const run = (t: string, i: number): string => /^(?:[ァ-ヺー]+|[0-9０-９]+|[A-Za-zÀ-ÿ'’-]+)/.exec(t.slice(i))?.[0] ?? ''

/**
 * La phrase mot par mot, avec sa lecture. `sure` : tout est lu, sans hésitation ; sinon l'écran montre quand même ce
 * résultat, puis le remplace par la lecture de Google si elle arrive. Un kanji inconnu reste tel quel.
 * `kana` : la lecture donnée avec la phrase ; elle tranche quand un kanji se lit de plusieurs façons.
 */
export function localReading(text: string, kana?: string): { words: Yomi[]; sure: boolean } {
  const map = lexicon()
  const n = text.length
  interface Step { cost: number; from: number; r: string; unsure: boolean; lost: boolean }
  const best: Array<Step | undefined> = Array(n + 1)
  best[0] = { cost: 0, from: 0, r: '', unsure: false, lost: false }
  for (let i = 0; i < n; i++) {
    const at = best[i]
    if (!at) continue
    const go = (len: number, r: string, cost: number, unsure = false, lost = false) => {
      const c = at.cost + cost, old = best[i + len]
      if (!old || c < old.cost - 1e-9) best[i + len] = { cost: c, from: i, r, unsure, lost }
      // 降ります : ふります ou おります, autant l'un que l'autre
      else if (old.from === i && Math.abs(c - old.cost) < 1e-9 && old.r !== r && KANJI.test(text[i])) old.unsure = true
    }
    if (PUNCT.test(text[i])) { go(1, text[i], 0); continue }
    const r = run(text, i)
    if (r) {
      go(r.length, r, 1)
      const c = /\d$/.test(r) ? AFTER[text[i + r.length]] : undefined // 3時, 20分
      if (c) go(r.length + 1, r + c, 1)
    }
    for (let len = Math.min(12, n - i); len > 0; len--) {
      const s = text.slice(i, i + len)
      for (const e of map.get(s) ?? []) {
        const two = e.r.length > 1
        if (!e.ends) { go(len, e.r[0], e.cost, two); continue }
        for (const x of e.ends) if (text.startsWith(x, i + len)) go(len + x.length, e.r[0] + (x === '方' ? 'かた' : x), e.cost + 0.05, two)
      }
    }
    // rien de connu : le caractère seul, regroupé ensuite avec ses voisins inconnus
    go(1, text[i], at.lost ? 1.6 : 3, KANJI.test(text[i]), true)
  }
  const steps: Array<Yomi & { unsure: boolean; lost: boolean }> = []
  for (let i = n; i > 0; i = best[i]!.from) steps.unshift({ s: text.slice(best[i]!.from, i), r: best[i]!.r, unsure: best[i]!.unsure, lost: best[i]!.lost })
  const words: typeof steps = []
  for (const w of steps) {
    const last = words[words.length - 1]
    if (w.lost && last?.lost) { last.s += w.s; last.r += w.r; last.unsure ||= w.unsure }
    else words.push({ ...w })
  }
  // un kanji seul collé à un autre (新車…) change souvent de lecture
  words.forEach((w, i) => { if (w.s.length === 1 && KANJI.test(w.s) && !/[私僕何]/.test(w.s) && [words[i - 1]?.s.slice(-1), words[i + 1]?.s[0]].some((c) => c && KANJI.test(c))) w.unsure = true })
  let sure = !words.some((w) => w.unsure)
  if (!sure && kana) {
    const flat = (x: string) => katakanaToHiragana(x).replace(/[^ぁ-ゖーa-z0-9]/gi, '')
    const m = new RegExp(`^${words.map((w) => (w.unsure ? '([ぁ-ゖー]+?)' : flat(w.r))).join('')}$`, 'i').exec(flat(kana))
    if (m) { let k = 0; for (const w of words) if (w.unsure) w.r = m[++k]; sure = true }
  }
  return { words: words.map(({ s, r }) => ({ s, r })), sure }
}

const MARK: Record<string, string> = { '。': '.', '．': '.', '、': ',', '，': ',', '？': '?', '！': '!', '…': '…', '：': ':' }
/** Un mot en rōmaji, avec l'espace qui le sépare du précédent. La ponctuation reste collée au mot d'avant. */
export const roWord = (r: string, first: boolean) => {
  if (PUNCT.test(r)) return MARK[r] ?? (/[,.!?:~〜]/.test(r) ? r : '')
  return (first ? '' : ' ') + toRomaji(r)
}
/** Une phrase japonaise entière en rōmaji lisible : « kyou wa nani o shimashita ka? » */
export const romajiOf = (text: string, kana?: string) => localReading(text, kana).words.map((w, i) => roWord(w.r, !i)).join('')

const JP_RUN = /[ぁ-ゖァ-ヺー\u3400-\u9fff々〜~]*[ぁ-ゖァ-ヺ\u3400-\u9fff々][ぁ-ゖァ-ヺー\u3400-\u9fff々、。！？]*/g
/** Une explication en français qui cite du japonais : chaque morceau japonais avec son rōmaji. */
export function quoted(text: string): Array<{ t: string; ro?: string }> {
  const out: Array<{ t: string; ro?: string }> = []
  let i = 0
  for (const m of text.matchAll(JP_RUN)) {
    if (m.index > i) out.push({ t: text.slice(i, m.index) })
    const ro = romajiOf(m[0].replace(/[〜~]/g, '')).replace(/[.,]$/, '')
    out.push({ t: m[0], ro: KANJI.test(ro) ? undefined : ro })
    i = m.index + m[0].length
  }
  if (i < text.length) out.push({ t: text.slice(i) })
  return out
}

/** Deux phrases comparées son par son, puis montrées mot par mot : `ok` = tout le mot est aussi dans l'autre phrase. */
export function compare(said: string, correct: string, kana?: string): { said: Array<Yomi & { ok: boolean; /** un mot manque juste avant */ gap?: boolean }>; correct: Array<Yomi & { ok: boolean }> } {
  // un texte dicté arrive parfois avec des espaces au milieu des mots
  const split = (t: string, k?: string) => localReading(t.replace(/(?<=[^\x00-\x7f])[ \u3000]+(?=[^\x00-\x7f])/g, ''), k).words
  const a = split(said), b = split(correct, kana)
  const sounds = (l: Yomi[]) => l.flatMap((w, i) => (PUNCT.test(w.s) ? [] : [...katakanaToHiragana(w.r)].map((c) => ({ c, i }))))
  const x = sounds(a), y = sounds(b)
  const t = Array.from({ length: x.length + 1 }, () => Array<number>(y.length + 1).fill(0))
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i].c === y[j].c ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  const A: Array<Yomi & { ok: boolean; gap?: boolean }> = a.map((w) => ({ ...w, ok: true })), B = b.map((w) => ({ ...w, ok: true }))
  const holes: Array<{ at: number; b: number }> = []
  let i = 0, j = 0
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i].c === y[j].c) { i++; j++ } else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) A[x[i++].i].ok = false
    else { B[y[j].i].ok = false; holes.push({ at: x[i]?.i ?? a.length, b: y[j++].i }) }
  }
  // un mot entier de la bonne phrase n'est nulle part dans la sienne : un trou, sauf si le mot d'à côté est déjà marqué faux
  for (const { at, b: k } of holes) {
    const all = y.filter((v) => v.i === k).length
    if (holes.filter((v) => v.b === k).length < all || A[at - 1]?.ok === false || A[at]?.ok === false) continue
    if (A[at]) A[at].gap = true
  }
  return { said: A, correct: B }
}
