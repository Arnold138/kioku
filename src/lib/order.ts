// v1.65 — « La commande » : voir un plateau, commander à voix haute avec le bon compteur. Aucune demande à Google :
// la phrase est écrite par la reconnaissance vocale du téléphone, et comparée ici.
// Les plats sont dans src/data/commande.json, les voix viennent de scripts/voix/ja.py (order).
import raw from '../data/commande.json'
import { katakanaToHiragana } from './romaji'

export type Unit = 'hai' | 'hon' | 'mai' | 'tsu'
type AnyUnit = Unit | 'ko'
const READ = raw.lectures as Record<AnyUnit, string[]>
/** 3, 'hon' → さんぼん */
export const reading = (n: number, c: AnyUnit) => READ[c][n - 1] ?? String(n)

export const UNITS: Array<{ id: Unit; what: string; base: string; ex: string }> = [
  { id: 'hai', what: 'Les verres et les tasses', base: 'はい', ex: 'いっぱい, にはい, さんばい' },
  { id: 'hon', what: 'Ce qui est long', base: 'ほん', ex: 'いっぽん, にほん, さんぼん' },
  { id: 'mai', what: 'Ce qui est plat', base: 'まい', ex: 'いちまい, にまい, さんまい' },
  { id: 'tsu', what: 'Le reste', base: 'つ', ex: 'ひとつ, ふたつ, みっつ' },
]
export interface Dish { id: string; c: Unit; jp: string; kana: string; fr: string }
export const DISHES: Dish[] = (raw.plats as string[][]).map(([id, c, jp, kana, fr]) => ({ id, c: c as Unit, jp, kana, fr }))
export interface Line { d: Dish; n: number }
export type Order = Line[]
export const MAX_N = 6
export const ORDER_N = 8
export const ORDER_XP = 2
export const [WELCOME, THANKS] = raw.serveur.map((s) => s[1])
/** ce que dit le serveur pour un plat (c'est aussi la clé du son) */
export const clipOf = ({ d, n }: Line) => `${d.kana}、${reading(n, d.c)}。`

/** Pourquoi ce son-là, en une ligne. */
export function tipOf({ d, n }: Line): string {
  const u = UNITS.find((x) => x.id === d.c)!
  const r = reading(n, d.c)
  const base = `${u.what} : ${u.base}`
  return d.c === 'tsu' || r.endsWith(u.base) ? base : `${base} → ${r.slice(-2)} avec ${n}`
}

// ───────── Ce que le téléphone a compris ─────────
const NUM = '一二三四五六七八九十'
const WRITTEN: Array<[AnyUnit, string]> = [['hai', '杯倍敗'], ['hon', '本'], ['mai', '枚'], ['tsu', 'つ'], ['ko', '個箇']]
// « とお » (10) n'est pas cherché : 「と、お願いします」 le contient. 日本 et ご本 : にほん et ごほん mal écrits.
const SPELLED = [
  ...(Object.keys(READ) as AnyUnit[]).flatMap((c) => READ[c].map((r, i) => ({ r, n: i + 1, c }))).filter((x) => x.r !== 'とお'),
  { r: '日本', n: 2, c: 'hon' as AnyUnit }, { r: 'ご本', n: 5, c: 'hon' as AnyUnit },
]
const TOKEN = new RegExp(`(\\d+|[${NUM}])(?:([杯倍敗本枚つ個箇])|(はい|ばい|ぱい)|(ほん|ぼん|ぽん)|(まい)|(こ))|(${SPELLED.map((x) => x.r).sort((a, b) => b.length - a.length).join('|')})`, 'g')

export interface Count { n: number; c: AnyUnit }
/** Les quantités dites, dans l'ordre : 「ビールを2杯と焼き鳥さんぼん」 → 2 hai, 3 hon. */
export function countsIn(text: string): Count[] {
  const t = katakanaToHiragana(text.normalize('NFKC').replace(/[\s、。，．,.!?！？「」・]/g, ''))
  return [...t.matchAll(TOKEN)].map((m) => {
    if (m[7]) { const { n, c } = SPELLED.find((x) => x.r === m[7])!; return { n, c } }
    const n = /\d/.test(m[1]) ? Number(m[1]) : NUM.indexOf(m[1]) + 1
    const c = m[2] ? WRITTEN.find(([, s]) => s.includes(m[2]))![0] : m[3] ? 'hai' : m[4] ? 'hon' : m[5] ? 'mai' : 'ko'
    return { n, c }
  })
}

export interface Mark { ok: boolean; /** ce qu'il a dit à la place, s'il l'a dit */ said?: string }
/** 個 se dit aussi pour ce qui se compte en つ. */
const fits = (x: Count, l: Line) => x.n === l.n && (x.c === l.d.c || (x.c === 'ko' && l.d.c === 'tsu'))

/** Chaque plat est-il commandé, avec le bon nombre et le bon compteur ? On garde la meilleure proposition du téléphone. */
export function grade(order: Order, alts: string[]): Mark[] {
  let best: Mark[] = order.map(() => ({ ok: false }))
  let score = -1
  for (const a of alts) {
    const left = countsIn(a)
    const marks: Mark[] = order.map((l) => {
      const i = left.findIndex((x) => fits(x, l))
      if (i < 0) return { ok: false }
      left.splice(i, 1)
      return { ok: true }
    })
    // ce qui reste va au plat manqué : même compteur d'abord, puis même nombre, puis dans l'ordre
    for (const near of [(x: Count, l: Line) => x.c === l.d.c, (x: Count, l: Line) => x.n === l.n, () => true]) {
      marks.forEach((m, k) => {
        if (m.ok || m.said) return
        const i = left.findIndex((x) => near(x, order[k]))
        if (i >= 0) { const [x] = left.splice(i, 1); m.said = reading(x.n, x.c) }
      })
    }
    const s = marks.reduce((t, m) => t + (m.ok ? 10 : m.said ? 1 : 0), 0)
    if (s > score) { score = s; best = marks }
  }
  return best
}

// ───────── Où en est chaque compteur, rangé dans `ach` (synchronisé, fusion par union) ─────────
// `co:<compteur>:<ms>` = bonnes réponses × 100 + questions
const LAST = 5
export type Skill = 'new' | 'soon' | 'known'
/** Acquis : au moins 4 bonnes réponses sur 5 dans les dernières parties. */
export function skills(ach: Record<string, number>): Record<Unit, Skill> {
  const rounds: Record<string, Array<[number, number]>> = {}
  for (const [key, v] of Object.entries(ach)) {
    const m = /^co:([a-z]+):(\d+)$/.exec(key)
    if (m && v > 0) (rounds[m[1]] ??= []).push([Number(m[2]), v])
  }
  return Object.fromEntries(UNITS.map(({ id }) => {
    let ok = 0, n = 0
    for (const [, v] of (rounds[id] ?? []).sort((a, b) => b[0] - a[0])) { if (n >= LAST) break; ok += Math.floor(v / 100); n += v % 100 }
    return [id, !n ? 'new' : n >= LAST && ok / n >= 0.8 ? 'known' : 'soon']
  })) as Record<Unit, Skill>
}
export function orderEntries(answers: Array<{ c: Unit; ok: boolean }>, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const { id } of UNITS) {
    const mine = answers.filter((a) => a.c === id)
    if (mine.length) out[`co:${id}:${now}`] = mine.filter((a) => a.ok).length * 100 + mine.length
  }
  return out
}

const mix = <T,>(l: T[], rnd: () => number): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
/** Une partie : trois commandes d'un seul plat, puis deux plats à la fois. Les compteurs pas encore acquis reviennent plus souvent. */
export function drawOrders(state: Record<Unit, Skill>, rnd: () => number = Math.random): Order[] {
  const used: Record<string, number> = {}
  const line = (not?: Unit): Line => {
    // はい et ほん changent de son : ils comptent double
    const weight = (u: Unit) => (state[u] === 'known' ? 1 : 2) * (u === 'hai' || u === 'hon' ? 2 : 1) / (1 + (used[u] ?? 0))
    const units = mix(UNITS.map((u) => u.id).filter((u) => u !== not), rnd).sort((a, b) => weight(b) - weight(a))
    const c = units[0]
    used[c] = (used[c] ?? 0) + 1
    const d = mix(DISHES.filter((x) => x.c === c), rnd).sort((a, b) => (used[a.id] ?? 0) - (used[b.id] ?? 0))[0]
    used[d.id] = (used[d.id] ?? 0) + 1
    // les nombres qui changent le son (1, 3, 6) d'abord, sans redonner le même pour ce compteur
    const hard = c === 'hai' || c === 'hon' ? [1, 3, 6] : []
    const n = mix(Array.from({ length: MAX_N }, (_, i) => i + 1), rnd).sort((a, b) => (used[c + a] ?? 0) * 2 - (hard.includes(a) ? 1 : 0) - ((used[c + b] ?? 0) * 2 - (hard.includes(b) ? 1 : 0)))[0]
    used[c + n] = (used[c + n] ?? 0) + 1
    return { d, n }
  }
  return Array.from({ length: ORDER_N }, (_, i) => { const a = line(); return i < 3 ? [a] : [a, line(a.d.c)] })
}
