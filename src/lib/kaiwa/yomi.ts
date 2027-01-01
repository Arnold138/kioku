// v1.74 — Kioku 会話 : la lecture d'une phrase (kana, rōmaji) trouvée tout de suite sur le téléphone, sans demander à Google.
// Sert aux boutons « かな » et « rōmaji » : l'affichage change au toucher, même sans réseau ou quand la limite du jour est atteinte.
// v1.79 : découpe refaite. Le découpage de l'iPhone coupait au milieu des mots écrits en kana (« ro kuji ni oki ma shita ») ;
// on cherche maintenant la suite de mots connus la plus simple, verbes conjugués compris (« roku ji ni okimashita »).
import wordsJson from '../../data/words.json'
import { verbClass } from '../conjugate'
import { glossRows } from '../gloss'
import { katakanaToHiragana, toRomaji } from '../romaji'
import { countAt } from './nombres'

/** `r` peut contenir une espace : ではない s'affiche « de wa nai », mais se touche en un seul mot. */
export interface Yomi { s: string; r: string }
/** La lecture en kana, sans les espaces du rōmaji. */
export const kanaWord = (w: Yomi) => w.r.replace(/ /g, '')
const KANJI = /[\u3400-\u9fff々]/
const PUNCT = /^[\s、。，．,.！？!?…・「」『』（）()〜~：:\n]$/

/** Une écriture connue : ses lectures, son prix (le plus petit total gagne) et les terminaisons qui peuvent suivre. */
interface Entry { r: string[]; cost: number; ends?: string[] }
type Dict = Map<string, Entry[]>

const MASU = ['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'まして', 'たい', 'たく', 'たくない', 'たくて', 'たかった', 'たくなかった', 'ながら', 'なさい', 'やすい', 'にくい', 'すぎ', 'すぎる', 'すぎた', 'すぎました', 'すぎて', 'そう', 'たがって', '方']
const NAI = ['ない', 'なかった', 'なくて', 'なくちゃ', 'なく', 'なければ', 'なきゃ', 'ないで', 'ず', 'ずに']
const RERU = ['る', 'た', 'て', 'ます', 'ました', 'ません', 'ませんでした', 'ば', 'たら', ...NAI]
/** てしまう dit vite : 食べちゃった */
const CHAU = ['う', 'った', 'って', 'います', 'いました', 'いそう']
const ICHI = [...MASU, ...RERU.filter((e) => e !== 'ば'), 'れば', ...CHAU.map((e) => `ちゃ${e}`), 'とく', 'といて', ...['られ', 'させ'].flatMap((a) => RERU.map((e) => a + e)), 'よう', 'ろ', 'たり', 'てる', 'てた', 'てます', 'てました', 'てません']
const ADJ = ['い', 'く', 'くて', 'くない', 'くなかった', 'くなって', 'かった', 'かったら', 'ければ', 'さ', 'すぎ', 'すぎる', 'すぎます', 'すぎました', 'そう']
const ROW: Record<string, [string, string, string, string, string]> = { う: ['わ', 'い', 'え', 'お', 'っ'], く: ['か', 'き', 'け', 'こ', 'い'], ぐ: ['が', 'ぎ', 'げ', 'ご', 'い'], す: ['さ', 'し', 'せ', 'そ', 'し'], つ: ['た', 'ち', 'て', 'と', 'っ'], ぬ: ['な', 'に', 'ね', 'の', 'ん'], ぶ: ['ば', 'び', 'べ', 'ぼ', 'ん'], む: ['ま', 'み', 'め', 'も', 'ん'], る: ['ら', 'り', 'れ', 'ろ', 'っ'] }
/** Petits mots écrits en kana : particules, « être », mots de liaison. */
const SMALL = 'は が を に で と も の へ や か ね よ な わ から まで より だけ しか など ので のに けど けれど けれども でも し って です でした だ だった じゃ ない なかった なくて でしょう でしょうか だろう ください みたい そう よう ごろ ころ ぐらい くらい ほど ずつ たち さん くん ちゃん さま もう まだ また とても ちょっと すこし もっと いちばん たくさん そして それから それで だから じゃあ ええ うん はい いいえ えっと あの その この どの これ それ あれ どれ ここ そこ あそこ どこ なに なん だれ いつ いくら いくつ どう どうして なぜ どんな こんな そんな あんな いい よく よかった よくない よかったら こと もの とき ところ わけ はず つもり ため とか たら なら ば すごい すごく へえ わあ えっ あっ ああ おお さあ まあ ごめん ごめんね ごめんなさい ありがとう おはよう こんにちは こんばんは おやすみ おやすみなさい すみません お ご かな かも かもしれない かもしれません きっと たぶん やっぱり ほんと ほんとう ほんとに ほんとうに ひとり ふたり'.split(' ')
/** Lectures fixées à la main ; « _ » = une espace en rōmaji. */
const WORDS = 'いちじかん:いちじかん にじかん:にじかん さんじかん:さんじかん よじかん:よじかん ごじかん:ごじかん ろくじかん:ろくじかん しちじかん:しちじかん はちじかん:はちじかん くじかん:くじかん じゅうじかん:じゅうじかん なんじかん:なんじかん くじら:くじら はいく:はいく 会社員:かいしゃいん いちじ:いちじ にじ:にじ さんじ:さんじ よじ:よじ ごじ:ごじ ろくじ:ろくじ しちじ:しちじ はちじ:はちじ くじ:くじ じゅうじ:じゅうじ じゅういちじ:じゅういちじ じゅうにじ:じゅうにじ なんじ:なんじ くるま:くるま くるまで:くるま_で がくるまで:が_くる_まで としょかん:としょかん はなや:はなや ほんや:ほんや パンや:パンや こんばん:こんばん あねは:あね_は あには:あに_は ちちは:ちち_は いもうとは:いもうと_は おとうとは:おとうと_は それはね:それ_は_ね 素敵:すてき 素敵な:すてき_な 寿司:すし すし:すし 何:なに 何で:なんで 何て:なんて 何と:なんと 何の:なんの 何だ:なん_だ 何か:なにか 何も:なにも 何です:なん_です 何でした:なん_でした 何でしょう:なん_でしょう 今日:きょう 昨日:きのう 明日:あした 今年:ことし 今朝:けさ 一昨日:おととい 私:わたし 人:ひと 方:ほう あの方:あの_かた この方:この_かた どの方:どの_かた どなた:どなた ご飯:ごはん 朝ごはん:あさごはん 昼ごはん:ひるごはん 晩ごはん:ばんごはん 朝ご飯:あさごはん 昼ご飯:ひるごはん お腹:おなか ごみ箱:ごみばこ お疲れ様:おつかれさま お客様:おきゃくさま お客さん:おきゃくさん 半:はん 子ども:こども こども:こども 友だち:ともだち ともだち:ともだち お姉ちゃん:おねえちゃん お兄ちゃん:おにいちゃん お姉さん:おねえさん お兄さん:おにいさん お母さん:おかあさん お父さん:おとうさん ご馳走様:ごちそうさま ごちそうさま:ごちそうさま 上手く:うまく 上手に:じょうず_に 一緒に:いっしょ_に いっしょに:いっしょ_に 土日:どにち 世界中:せかいじゅう 一日中:いちにちじゅう 仕事中:しごとちゅう 今日中:きょうじゅう 実は:じつ_は じつは:じつ_は では:で_は それでは:それで_は ように:よう_に なのに:な_のに なの:な_の なので:な_ので なんです:なん_です なんで:なんで 後で:あと_で あとで:あと_で まえに:まえ_に ほんとに:ほんと_に ほんとうに:ほんとう_に 本当に:ほんとう_に ほんとうは:ほんとう_は 本当は:ほんとう_は なんにん:なんにん さんにん:さんにん よにん:よにん ごにん:ごにん ろくにん:ろくにん 辛さ:からさ 生の:なま_の 清水寺:きよみずでら 次の方:つぎ_の_かた わかんない:わかんない 分かんない:わかんない そっか:そっか ううん:ううん ねえ:ねえ いってらっしゃい:いってらっしゃい 行ってらっしゃい:いってらっしゃい いってきます:いってきます 行ってきます:いってきます いらっしゃい:いらっしゃい いらっしゃいませ:いらっしゃいませ かしこまりました:かしこまりました おかげさまで:おかげさま_で ちなみに:ちなみに にわとり:にわとり もも:もも はは:はは ちち:ちち かいもの:かいもの よろしく:よろしく おねがいします:おねがいします お願いします:おねがいします ございます:ございます いただきます:いただきます はじめまして:はじめまして 大丈夫:だいじょうぶ 全然:ぜんぜん 二十歳:はたち'.split(' ')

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
  const both = (s: string, r: string, ends?: string[], kana = r.length > 2 || !KANJI.test(s) ? 1 : 1.8) => {
    if (KANJI.test(s)) add(s, r, 0.8, ends)
    if (/^([似這吐]|流行)/.test(s)) return // en kana, ils se confondraient avec に + 会う, は + います…
    // un mot d'un seul kana (歯, 木, 絵…) se confondrait avec une particule
    if (r.length > 1 || ends) add(r, r, kana, ends)
  }
  const verb = (s: string, r: string) => {
    if (/(する|為る)$/.test(s) || r === 'くる' || s === '行く') return // plus bas
    const c = /^(はいる|かえる|はしる|しる|しゃべる|すべる|まいる)$/.test(s) ? 'godan' : verbClass({ jp: s, kana: r })
    const a = s.slice(0, -1), b = r.slice(0, -1), end = r.slice(-1)
    both(s, r)
    if (!b || s.slice(-1) !== end) return
    if (c === 'ichidan') return both(a, b, ICHI, b.length > 1 ? 1.1 : 1.6)
    const w = ROW[end]
    if (!w) return
    const t = /[ぬぶむぐ]/.test(end) ? 'で' : 'て', d = t === 'で' ? 'だ' : 'た'
    both(a + w[0], b + w[0], [...NAI, ...['れ', 'せ'].flatMap((x) => RERU.map((e) => x + e)), 'される', 'された', 'されて', 'されました', 'されます'])
    both(a + w[1], b + w[1], MASU, b.length ? 1.1 : 1.6)
    both(a + w[2], b + w[2], RERU, 1.2)
    both(a + w[3] + 'う', b + w[3] + 'う')
    for (const x of [t, `${t}る`, `${t}た`, `${t}ます`, `${t}ました`, `${t}ません`, d, `${d}ら`, `${d}り`, ...CHAU.map((e) => (t === 'で' ? 'じゃ' : 'ちゃ') + e), t === 'で' ? 'どく' : 'とく']) both(a + w[4] + x, b + w[4] + x)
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
    // 好きな, 本当に : l'adjectif ou l'adverbe, puis sa particule ; une forme entière de verbe est refaite plus bas
    const tail = /[なに]$/.test(s) && /[なに]$/.test(r) && s.length > 2 && (base === s.slice(0, -1) || map.has(s.slice(0, -1)))
    if (!/^降/.test(s) && !(base && /^はい/.test(s))) both(s, tail ? `${r.slice(0, -1)} ${r.slice(-1)}` : r, undefined, r.length > 2 ? 1 : 1.3)
    if (base && baseR && /[うくぐすつぬぶむる]$/.test(base)) verb(base, baseR)
  }
  for (const w of SMALL) add(w, w, w === 'のに' ? 1.5 : w.length > 1 ? 0.9 : 1)
  add('し', 'し', 1, ['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'たい', 'たく', 'たくない', 'たかった', 'ながら', 'なさい', 'て', 'た', 'たら', 'たり', 'てる', 'てた', 'てます', 'てました', ...CHAU.map((e) => `ちゃ${e}`), 'よう', ...NAI])
  for (const x of ['する', 'すれば', 'しろ', 'される', 'された', 'されました', 'させる', 'できる']) add(x, x, 1)
  for (const [a, b] of [['来', 'き'], ['き', 'き']]) add(a, b, 1, ['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'たい', 'たく', 'たかった', 'て', 'た', 'たら', 'たり', 'てる', 'てた', 'てます', 'てました', ...CHAU.map((e) => `ちゃ${e}`)])
  add('来', 'こ', 1, [...NAI, ...RERU.map((e) => `られ${e}`)]); add('こ', 'こ', 1.4, [...NAI, ...RERU.map((e) => `られ${e}`)])
  for (const [a, b] of [['来る', 'くる'], ['来れば', 'くれば'], ['来よう', 'こよう'], ['行く', 'いく'], ['行こう', 'いこう'], ['行けば', 'いけば'], ...['て', 'てる', 'てた', 'てます', 'てました', 'た', 'たら', 'たり', ...CHAU.map((e) => `ちゃ${e}`)].map((x) => [`行っ${x}`, `いっ${x}`])]) { map.delete(a); add(a, b, 0.8); add(b, b, 1) }
  both('行か', 'いか', [...NAI, ...['れ', 'せ'].flatMap((x) => RERU.map((e) => x + e)), 'される', 'された']); both('行き', 'いき', MASU, 1); both('行け', 'いけ', RERU)
  // « être là », aussi après une forme en て (見ています → mite imasu)
  for (const x of ['います', 'いました', 'いません', 'いませんでした', 'いる', 'いた', 'いて', 'いない', 'いなかった', 'いたら', 'あります', 'ありました', 'ありません', 'ありませんでした', 'ある', 'あった', 'あって', 'みます', 'みました', 'みたい', 'みて', 'しまいました', 'しまった', 'おきます']) add(x, x, 1)
  verb('聴く', 'きく'); verb('観る', 'みる')
  for (const x of WORDS) { const [a, b] = x.split(':'); map.delete(a); add(a, b.replace(/_/g, ' '), 0.75 + (KANJI.test(a) ? 0 : 0.1)) }
  both('美味し', 'おいし', ADJ)
  dict = { size: rows.length, map }
  return map
}

/** Le même genre de caractère d'affilée : un mot en katakana, un nombre, un mot en lettres. */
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
    if (r) go(r.length, r, 1)
    const num = countAt(text.slice(i, i + 16), text.slice(Math.max(0, i - 2), i))
    if (num) go(num.len, num.r, 0.7, num.unsure)
    const prev = text[i - 1] ?? '', start = !prev || PUNCT.test(prev)
    for (let len = Math.min(12, n - i); len > 0; len--) {
      const s = text.slice(i, i + len)
      for (const e of map.get(s) ?? []) {
        const two = e.r.length > 1
        // une particule n'ouvre pas une phrase ; après un kanji, 「は…」 est presque toujours la particule
        const odd = (s === 'はい' && !start ? 3 : 0) + (s === 'こんばんは' && i + len < text.length && !PUNCT.test(text[i + len]) ? 2 : 0) + (start && /^[はがをにのともへ]$/.test(s) ? 0.8 : 0) + (/^[はに]./.test(s) && /[\u3400-\u9fff々ァ-ヺー]/.test(prev) ? 1.6 : 0) + (/^はい(?!$)/.test(s) && !start && (!/[にへをも]/.test(prev) || text.slice(0, i).endsWith('あに')) ? 1.2 : 0)
        if (!e.ends) { go(len, e.r[0], e.cost + odd, two); continue }
        for (const x of e.ends) if (text.startsWith(x, i + len)) go(len + x.length, e.r[0] + (x === '方' ? 'かた' : x), e.cost + odd + 0.05, two)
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
  // ce qui dépend des mots d'avant
  words.forEach((w, i) => {
    const prev = words[i - 1]?.s ?? '', near = words.slice(Math.max(0, i - 3), i).map((x) => x.s).join('')
    if (/^降/.test(w.s) && !/^降ろ/.test(w.s)) { const rain = /[雨雪]/.test(near); w.unsure = !rain && !/を$/.test(near); if (rain) w.r = w.r.replace(/^お/, 'ふ'); else if (/を$/.test(near)) w.r = w.r.replace(/^ふ/, 'お') }
    if (/^空[いかき]/.test(w.s) && /(腹|おなか)/.test(near)) { w.r = w.r.replace(/^あ/, 'す'); w.unsure = false }
    if (/^入れ/.test(w.s) && !/を$/.test(near)) w.unsure = true // いれる ou はいれる
    if (/^辛か/.test(w.s)) w.unsure = true // つらい ou からい
    if (w.s === '方' && prev.endsWith('の') && prev !== 'その') w.unsure = true // ほう ou かた
    if (w.s === '後' && /[間年月分]$/.test(prev)) w.r = 'ご'
    else if (w.s === '中' && KANJI.test(prev.slice(-1))) { w.r = 'ちゅう'; w.unsure = true }
    // un kanji seul collé à un autre (新車…) change souvent de lecture
    else if (w.s.length === 1 && KANJI.test(w.s) && !/[私僕何半]/.test(w.s) && !/[日月年時分間]$/.test(prev) && [prev.slice(-1), words[i + 1]?.s[0]].some((c) => c && KANJI.test(c))) w.unsure = true
  })
  // deux morceaux douteux qui se touchent ne font qu'un mot
  for (let i = words.length - 1; i > 0; i--) if (words[i].unsure && words[i - 1].unsure && KANJI.test(words[i].s[0]) && /^[\u3400-\u9fff々]+$/.test(words[i - 1].s)) { words[i - 1].s += words[i].s; words[i - 1].r += words[i].r; words.splice(i, 1) }
  let sure = !words.some((w) => w.unsure)
  if (kana) {
    const flat = (x: string) => katakanaToHiragana(x).replace(/[^ぁ-ゖーa-z0-9]/gi, '')
    const k = flat(kana)
    // `open` : les mots dont on ignore la lecture ; les autres gardent celle du dictionnaire et servent de repères
    const fit = (open: number[]) => {
      const m = new RegExp(`^${words.map((w, i) => (open.includes(i) ? `(${w.s.replace(/[\u3400-\u9fff々0-9０-９]+/g, '~').replace(/[^ぁ-ゖァ-ヺー~]/g, '').replace(/[ァ-ヺ]/g, (c) => katakanaToHiragana(c)).replace(/~/g, '[ぁ-ゖー]+?')})` : flat(w.r))).join('')}$`, 'i').exec(k)
      if (!m || open.some((_, n) => /^[ぁぃぅぇぉっゃゅょんー]/.test(m[n + 1]))) return false
      open.forEach((i, n) => { if (flat(words[i].r) !== m[n + 1]) words[i].r = m[n + 1] })
      return true
    }
    // deux mots inconnus qui se touchent : rien ne dit où couper, on garde la lecture du dictionnaire
    const real = words.map((_, i) => i).filter((i) => flat(words[i].r) || KANJI.test(words[i].s))
    const apart = (o: number[]) => o.every((i, n) => !n || real.indexOf(i) - real.indexOf(o[n - 1]) > 1)
    const can = real.filter((i) => /[\u3400-\u9fff々0-9０-９]/.test(words[i].s)), doubt = can.filter((i) => words[i].unsure)
    const tries = [[], doubt, ...can.map((i) => [i]), ...(can.length > 20 ? [] : can.flatMap((i) => can.filter((j) => j > i).map((j) => [i, j])))]
    if (k && tries.some((o) => apart(o) && fit(o))) sure = true
  }
  return { words: words.map(({ s, r }) => ({ s, r })), sure }
}

const MARK: Record<string, string> = { '。': '.', '．': '.', '、': ',', '，': ',', '？': '?', '！': '!', '…': '…', '：': ':' }
/** Un mot en rōmaji, avec l'espace qui le sépare du précédent. La ponctuation reste collée au mot d'avant. */
export const roWord = ({ s, r }: Yomi, first: boolean) => {
  if (PUNCT.test(r)) return MARK[r] ?? (/[,.!?:~〜]/.test(r) ? r : '')
  // 歯 se lit « ha » et 絵 « e » : seule la particule は devient « wa »
  return (first ? '' : ' ') + (KANJI.test(s) && r.length === 1 ? toRomaji(r.replace('は', 'ハ').replace('へ', 'ヘ')) : toRomaji(r))
}
/** Une phrase japonaise entière en rōmaji lisible : « kyou wa nani o shimashita ka? » */
export const romajiOf = (text: string, kana?: string) => localReading(text, kana).words.map((w, i) => roWord(w, !i)).join('')

const JP_RUN = /(?:[0-9０-９]+(?=[ぁ-ゖ\u3400-\u9fff]))?[ぁ-ゖァ-ヺー\u3400-\u9fff々〜~]*[ぁ-ゖァ-ヺ\u3400-\u9fff々][ぁ-ゖァ-ヺー\u3400-\u9fff々、。！？]*/g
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
  const sounds = (l: Yomi[]) => l.flatMap((w, i) => (PUNCT.test(w.s) ? [] : [...katakanaToHiragana(kanaWord(w))].map((c) => ({ c, i }))))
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
