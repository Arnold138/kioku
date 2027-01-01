// v1.79 — la lecture des nombres et de leurs compteurs : 三時 → さんじ, 20分 → にじゅっぷん, 1人 → ひとり.
const D = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう']
const HYAKU = ['', 'ひゃく', 'にひゃく', 'さんびゃく', 'よんひゃく', 'ごひゃく', 'ろっぴゃく', 'ななひゃく', 'はっぴゃく', 'きゅうひゃく']
const SEN = ['', 'せん', 'にせん', 'さんぜん', 'よんせん', 'ごせん', 'ろくせん', 'ななせん', 'はっせん', 'きゅうせん']
const KAN = '〇一二三四五六七八九'

export function numKana(n: number): string {
  if (n >= 10000) return numKana(Math.floor(n / 10000)) + 'まん' + (n % 10000 ? numKana(n % 10000) : '')
  if (!n) return 'ゼロ'
  const t = Math.floor(n / 10) % 10
  return SEN[Math.floor(n / 1000)] + HYAKU[Math.floor(n / 100) % 10] + (t ? (t > 1 ? D[t] : '') + 'じゅう' : '') + D[n % 10]
}

/** « 二十五 », « 25 », « ２５ » → 25 ; null si ce n'est pas un nombre bien formé (jusqu'à 99 999 999). */
export function parseNum(s: string): number | null {
  if (/^[0-9０-９]+$/.test(s)) return s.length > 8 ? null : Number(s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)))
  const m = /^(?:(.*)万)?(.*)$/.exec(s)!
  const part = (x: string): number | null => {
    const p = /^(?:([二三四五六七八九]?)千)?(?:([二三四五六七八九]?)百)?(?:([二三四五六七八九]?)十)?([一二三四五六七八九]?)$/.exec(x)
    if (!p) return null
    const d = (i: number, u: string, k: number) => (x.includes(u) ? (p[i] ? KAN.indexOf(p[i]) : 1) * k : 0)
    return d(1, '千', 1000) + d(2, '百', 100) + d(3, '十', 10) + (p[4] ? KAN.indexOf(p[4]) : 0)
  }
  const hi = m[1] === undefined ? 0 : part(m[1]), lo = part(m[2])
  return hi == null || lo == null || !(hi * 10000 + lo) ? null : hi * 10000 + lo
}

/** La fin du nombre qui se resserre devant un compteur : いち → いっ, ろく → ろっ, はち → はっ, じゅう → じゅっ. */
const tight = (n: number, six = true): string => {
  const k = numKana(n)
  if (n % 10 === 1) return k.replace(/いち$/, 'いっ')
  if (six && n % 10 === 6) return k.replace(/ろく$/, 'ろっ')
  if (n % 10 === 8) return k.replace(/はち$/, 'はっ')
  if (n % 100 && n % 10 === 0) return k.replace(/じゅう$/, 'じゅっ')
  if (six && n % 1000 && n % 100 === 0) return k.replace(/く$/, 'っ')
  return k
}
/** はひふへほ : ぽん après un son resserré, ぼん après さん (et 何), sinon ほん */
const h = (n: number, a: string, p: string, b: string) => { const t = tight(n); return t + (t.endsWith('っ') ? p : n % 10 === 3 ? b : a) }
const plain = (c: string) => (n: number) => numKana(n) + c
const k = (c: string) => (n: number) => tight(n) + c
const s = (c: string) => (n: number) => tight(n, false) + c
const four = (n: number, seven: string, nine: string) => numKana(n).replace(/よん$/, 'よ').replace(/なな$/, seven).replace(/きゅう$/, nine)
const TSU = ['', 'ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いつつ', 'むっつ', 'ななつ', 'やっつ', 'ここのつ']
const DAY: Record<number, string> = { 1: 'いちにち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか', 14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか' }
const day = (n: number) => DAY[n] ?? numKana(n).replace(/なな$/, 'しち').replace(/きゅう$/, 'く') + 'にち'
const people = (n: number) => (n === 1 ? 'ひとり' : n === 2 ? 'ふたり' : four(n, 'なな', 'きゅう') + 'にん')
const month = (n: number) => (n > 12 ? null : n === 4 ? 'しがつ' : four(n, 'しち', 'く') + 'がつ')
const clock = (n: number) => four(n, 'しち', 'く') + 'じ'

/** Compteur → sa lecture avec un nombre, puis avec 何. Les plus longs d'abord. */
const COUNTERS: Array<[string, (n: number) => string | null, string]> = [
  ['時間', (n) => clock(n) + 'かん', 'なんじかん'], ['日間', (n) => (n === 1 ? 'いちにちかん' : day(n) + 'かん'), 'なんにちかん'], ['週間', s('しゅうかん'), 'なんしゅうかん'], ['年間', (n) => four(n, 'なな', 'きゅう') + 'ねんかん', 'なんねんかん'], ['分間', (n) => h(n, 'ふん', 'ぷん', 'ぷん') + 'かん', 'なんぷんかん'],
  ...['ヶ月間', 'か月間', 'カ月間'].map((c): [string, (n: number) => string, string] => [c, k('かげつかん'), 'なんかげつかん']),
  ['年生', (n) => four(n, 'なな', 'きゅう') + 'ねんせい', 'なんねんせい'], ['回目', k('かいめ'), 'なんかいめ'], ['番目', plain('ばんめ'), 'なんばんめ'],
  ...['ヶ月', 'か月', 'カ月', 'ヵ月', 'ケ月', '箇月'].map((c): [string, (n: number) => string, string] => [c, k('かげつ'), 'なんかげつ']),
  ['名様', plain('めいさま'), 'なんめいさま'], ['人前', (n) => four(n, 'なな', 'きゅう') + 'にんまえ', 'なんにんまえ'],
  ['時', clock, 'なんじ'], ['分', (n) => (n % 10 === 4 ? numKana(n) + 'ぷん' : h(n, 'ふん', 'ぷん', 'ぷん')), 'なんぷん'], ['秒', plain('びょう'), 'なんびょう'],
  ['人', people, 'なんにん'], ['名', plain('めい'), 'なんめい'], ['月', month, 'なんがつ'], ['日', day, 'なんにち'], ['年', (n) => four(n, 'なな', 'きゅう') + 'ねん', 'なんねん'],
  ['つ', (n) => TSU[n] ?? null, ''], ['円', (n) => four(n, 'なな', 'きゅう') + 'えん', 'なんえん'],
  ['歳', (n) => (n === 20 ? 'はたち' : s('さい')(n)), 'なんさい'], ['才', (n) => (n === 20 ? 'はたち' : s('さい')(n)), 'なんさい'],
  ['回', k('かい'), 'なんかい'], ['階', (n) => (n % 10 === 3 ? numKana(n) + 'がい' : k('かい')(n)), 'なんがい'], ['個', k('こ'), 'なんこ'], ['冊', s('さつ'), 'なんさつ'],
  ['本', (n) => h(n, 'ほん', 'ぽん', 'ぼん'), 'なんぼん'], ['匹', (n) => h(n, 'ひき', 'ぴき', 'びき'), 'なんびき'], ['杯', (n) => h(n, 'はい', 'ぱい', 'ばい'), 'なんばい'], ['泊', (n) => (n % 10 === 4 ? numKana(n) + 'ぱく' : h(n, 'はく', 'ぱく', 'ぱく')), 'なんぱく'],
  ['枚', plain('まい'), 'なんまい'], ['台', plain('だい'), 'なんだい'], ['番', plain('ばん'), 'なんばん'], ['度', plain('ど'), 'なんど'], ['倍', plain('ばい'), 'なんばい'], ['曜日', () => null, 'なんようび'],
]

/** Le nombre et son compteur au début de `t`. `unsure` : se lit de deux façons (一日, 十分). */
export function countAt(t: string, before: string): { len: number; r: string; unsure: boolean } | null {
  const m = /^(?:何|[0-9０-９]+|[一二三四五六七八九十百千万]+)/.exec(t)
  if (!m || /[0-9０-９一二三四五六七八九十百千万]$/.test(before)) return null
  const n = m[0] === '何' ? null : parseNum(m[0])
  if (m[0] !== '何' && !n) return null
  const rest = t.slice(m[0].length)
  for (const [c, read, what] of COUNTERS) {
    if (!rest.startsWith(c)) continue
    const r = n === null ? what : read(n)
    if (!r) continue
    const len = m[0].length + c.length
    if (c === '日' && n === 1) return /月$/.test(before) ? { len, r: 'ついたち', unsure: false } : { len, r, unsure: true }
    // 十分 : dix minutes après une heure ou 歩いて, sinon « assez »
    return t.startsWith('十分') && !/([時て]|あと)$/.test(before) && !/^(後|前|ぐらい|くらい|か[かけ]|待|遅|ほど|間)/.test(rest.slice(1)) ? { len, r: 'じゅうぶん', unsure: true } : { len, r, unsure: false }
  }
  // un nombre seul : en chiffres, il reste en chiffres
  return n !== null && !/^[0-9０-９]/.test(m[0]) ? { len: m[0].length, r: numKana(n), unsure: false } : null
}
