// v1.73 — « Mon vrai niveau » : ce qu'Arnold sait vraiment faire, d'après tout ce que l'app a mesuré.
// Règle : rien d'inventé. Chaque chiffre vient de ses cartes, de ses conversations ou de ses jours de pratique,
// et ce qui n'est pas mesuré (kanji seuls, écoute de vrais Japonais) est dit comme tel.
// Rien n'est ajouté à la progression : tout est recalculé à l'ouverture.
//
// Repères : une langue se reconnaît avant de se dire (vocabulaire réceptif plus grand que productif, Webb 2008) ; à l'oral,
// la longueur des phrases et la part de phrases sans faute vont avec le niveau (Purdue, 170 apprenants de japonais, OPI) ;
// la régularité compte dans les résultats (Li et al. 2018) ; le JLPT ne mesure ni parler ni écrire (Fondation du Japon).
import tips from '../data/conseils.json'
import type { Item } from './deck'
import { retrievability } from './fsrs'
import { dayKey, dayNumber, HARD_CREDIT, isKnown, isMature, memoryOf, type CardState } from './scheduler'
import { dayTotal, type AppState } from './state'
import { daySum, type Talk } from './bilan'
import { KW_PREFIX, keyToDay } from './recap'
import type { TalkDetail, TalkError } from './talks'
import { GOOD, type Evaluation } from './kaiwa/estimate'
import { FORM_TALKS, type OralLevel } from './kaiwa/oralLevel'
import { SLIP_COST } from './kaiwa/result'
import { bare } from './kaiwa/struggle'
import { JLPTS, type Jlpt } from './kaiwa/level'
import { FORMS, type Form } from './kaiwa/forms'

const DAYS = 28
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null)

// ───────── Les mots : reconnus, retrouvés, dits ─────────
/** Chance de se souvenir de cette carte aujourd'hui (0 à 1), d'après FSRS. */
export function recallNow(c: CardState | undefined, today: number): number {
  if (!c || c.s === 'new') return 0
  const m = memoryOf(c)
  if (!m) return 0
  return retrievability(today - (c.s === 'review' ? c.d - c.i : dayNumber(c.t)), m.s)
}

export interface WordSteps { j: Jlpt | 'all'; total: number; see: number; find: number; say: number }

/**
 * La prévision de FSRS est souvent optimiste : on la ramène à ses vraies réponses du mois
 * (77 % justes pour 90 % visés → on compte 86 % de la prévision). Jamais au-dessus de la prévision.
 */
export function honesty(state: AppState, today: number): number {
  const a = accuracy(state, today - DAYS + 1, today)
  return a.n >= 100 && a.pct !== null ? Math.min(1, a.pct / (state.settings.retention ?? 0.9)) : 1
}

/** Reconnaître (japonais → français), retrouver (français → japonais), dire avec Sora. Les oublis probables sont retirés. */
export function wordSteps(state: AppState, items: Item[], talks: Talk[], today: number): WordSteps[] {
  const said = new Set(talks.flatMap((t) => t.g?.own ?? []))
  const words = items.filter((i) => i.kind === 'word' && JLPTS.includes(i.lvl as Jlpt))
  const h = honesty(state, today)
  const step = (j: WordSteps['j'], list: Item[]): WordSteps => ({
    j,
    total: list.length,
    see: Math.round(h * sum(list.map((w) => recallNow(state.cards[`${w.id}:r`], today)))),
    find: Math.round(h * sum(list.map((w) => recallNow(state.cards[`${w.id}:p`], today)))),
    say: list.filter((w) => said.has(w.id)).length,
  })
  return [step('all', words), ...JLPTS.map((j) => step(j, words.filter((w) => w.lvl === j)))]
}

/** Des mots bien sus en cartes, jamais sortis avec Sora. La liste tourne chaque jour. */
export function unsaidWords(state: AppState, items: Item[], talks: Talk[], today: number, max = 6): Item[] {
  const said = new Set(talks.flatMap((t) => t.g?.own ?? []))
  const pool = items.filter((i) => {
    const c = state.cards[`${i.id}:p`]
    return i.kind === 'word' && JLPTS.includes(i.lvl as Jlpt) && !said.has(i.id) && !!c && isMature(c) && /[\u4e00-\u9fff]|^[\u30a1-\u30ffー]{3,}$/.test(i.jp)
  })
  return Array.from({ length: Math.min(max, pool.length) }, (_, k) => pool[(today * max + k) % pool.length])
}

// ───────── La mémoire ─────────
/** Part de réponses justes sur ces jours (« Difficile » compte pour 35 %, comme partout). */
export function accuracy(state: AppState, from: number, to: number): { n: number; pct: number | null; forgot: number; hard: number } {
  let n = 0, ok = 0, hd = 0
  for (let dn = from; dn <= to; dn++) {
    for (const d of Object.values(state.daily[dayKey(dn)] ?? {})) { n += d.n; ok += d.ok; hd += d.hd ?? 0 }
  }
  return { n, pct: n >= 10 ? Math.min(1, (ok + hd * HARD_CREDIT) / n) : null, forgot: Math.max(0, n - ok - hd), hard: hd }
}

export interface MemoryPart { now: number | null; before: number | null; answers: number; stable: number; known: number; fragile: number; see: number | null; find: number | null }

export function memoryPart(state: AppState, today: number): MemoryPart {
  const cur = accuracy(state, today - DAYS + 1, today)
  const old = accuracy(state, today - 2 * DAYS + 1, today - DAYS)
  const seen = Object.entries(state.cards).filter(([, c]) => c.s !== 'new')
  const avg = (dir: string) => mean(seen.filter(([k]) => k.endsWith(dir)).map(([, c]) => recallNow(c, today)))
  return {
    now: cur.pct, before: old.pct, answers: cur.n,
    stable: seen.filter(([, c]) => isMature(c)).length,
    known: seen.filter(([, c]) => isKnown(c)).length,
    fragile: seen.filter(([, c]) => recallNow(c, today) < 0.8).length,
    see: avg(':r'), find: avg(':p'),
  }
}

// ───────── L'oral ─────────
export interface TalkStats {
  talks: number
  /** phrases dites en japonais */
  jp: number
  /** part de phrases sans correction */
  right: number
  /** longueur habituelle d'une phrase, en signes */
  len: number
  /** part de répliques en français */
  fr: number
  /** phrases en japonais par minute de conversation */
  pace: number
  /** moyenne des notes sur 20, et des 5 critères sur 4 */
  note: number | null
  marks: number[] | null
}

type Told = Talk & { g: { x: TalkDetail } }
/** Les conversations assez longues pour dire quelque chose. */
export const told = (talks: Talk[]): Told[] => talks.filter((t): t is Told => (t.g?.x?.jp ?? 0) >= 5)

export function talkStats(list: Talk[]): TalkStats | null {
  const xs = told(list)
  const jp = sum(xs.map((t) => t.g.x.jp))
  if (!jp) return null
  const evs = xs.map((t) => t.ev).filter((e): e is Evaluation => !!e)
  const sized = xs.filter((t) => t.g.x.len > 0)
  const fr = sum(xs.map((t) => t.g.x.fr))
  return {
    talks: xs.length,
    jp,
    right: Math.max(0, 1 - sum(xs.map((t) => Math.min(t.g.x.jp, t.g.x.errs.length - (1 - SLIP_COST) * (t.g.x.light ?? 0)))) / jp),
    len: sized.length ? sum(sized.map((t) => t.g.x.len * t.g.x.jp)) / sum(sized.map((t) => t.g.x.jp)) : 0,
    fr: fr / (fr + jp),
    pace: jp / Math.max(1, sum(xs.map((t) => t.sec)) / 60),
    note: mean(evs.map((e) => e.n)),
    marks: evs.length ? [0, 1, 2, 3, 4].map((i) => mean(evs.map((e) => e.s[i] ?? 0))!) : null,
  }
}

/** Les 10 dernières conversations, et les 10 d'avant. */
export const SPAN = 10
export const spans = (talks: Talk[]): [Told[], Told[]] => { const t = told(talks); return [t.slice(-SPAN), t.slice(-2 * SPAN, -SPAN)] }

// ───────── Les fautes ─────────
export type Tip = { title: string; rule: string; bad: string; good: string }
const TIPS = tips as unknown as Record<string, [string, string, string, string]>
export const tipOf = (k: string): Tip | null => { const t = TIPS[k]; return t ? { title: t[0], rule: t[1], bad: t[2], good: t[3] } : null }

const TYPE_NAME: Record<string, string> = { particule: 'Autres particules', conjugaison: 'Autres formes de verbes', vocabulaire: 'Le mot juste', prononciation: 'La prononciation', ordre: "L'ordre des mots" }

/** À quelle habitude cette faute appartient : d'abord les cas précis, puis la particule en cause, sinon le type. */
export function habitOf(e: TalkError): string {
  const why = e.why
  if (/の/.test(e.said + e.p) && /entre un adjectif|pas .{0,14}の.{0,30}adjectif|「?の」? est inutile|entre .{1,12} et .{1,12}, ce n'est pas nécessaire/i.test(why)) return 'の+'
  if (/する[をお]/.test(e.said) || ((e.t === 'conjugaison' || /する/.test(why)) && /déjà un verbe/i.test(why))) return 'する'
  if (e.t === 'conjugaison') {
    if (/adjectif/i.test(why) && /(かった|くな|[^なた]い)です/.test(e.ok)) return 'い'
    if (/passé/i.test(why) && !/ながら/.test(e.ok)) return 'temps'
  }
  if (e.t === 'particule') { const p = e.p.replace(/[「」\s]/g, ''); return TIPS[p] ? p : 'type:particule' }
  return `type:${TYPE_NAME[e.t] ? e.t : 'vocabulaire'}`
}
export const habitName = (k: string) => tipOf(k)?.title ?? TYPE_NAME[k.replace('type:', '')] ?? 'Autres'

export type Way = 'up' | 'same' | 'down'
export interface Habit { k: string; title: string; tip: Tip | null; n: number; talks: number; last: number; ex: TalkError; now: number; before: number; trend: 'more' | 'same' | 'less' | 'gone' | 'new' }

/** Ses fautes regroupées par habitude, les plus fréquentes d'abord. La tendance se lit pour 100 phrases. */
export function habits(talks: Talk[]): Habit[] {
  const [recent, before] = spans(talks)
  const jpOf = (l: Told[]) => sum(l.map((t) => t.g.x.jp))
  const by = new Map<string, Array<{ e: TalkError; t: Talk }>>()
  for (const t of talks) for (const e of t.g?.x?.errs ?? []) { const k = habitOf(e); by.set(k, [...(by.get(k) ?? []), { e, t }]) }
  const rate = (k: string, l: Told[]) => (jpOf(l) ? (100 * l.reduce((n, t) => n + t.g.x.errs.filter((e) => habitOf(e) === k).length, 0)) / jpOf(l) : 0)
  return [...by].map(([k, list]): Habit => {
    const last = list[list.length - 1]
    // un exemple lisible : une vraie phrase plutôt qu'une particule seule, la plus récente
    const ex = [...list].reverse().find((x) => x.e.said.length >= 4 && x.e.ok.length <= 24) ?? [...list].reverse().find((x) => x.e.ok.length <= 24) ?? last
    const now = rate(k, recent), old = rate(k, before)
    const enough = before.length >= 5 && list.length >= 4
    const trend = !enough ? 'same' : !now && old ? 'gone' : now && !old ? (list.some((x) => x.t.at < before[0].at) ? 'more' : 'new') : now > old * 1.4 ? 'more' : now < old * 0.7 ? 'less' : 'same'
    return { k, title: habitName(k), tip: tipOf(k), n: list.length, talks: new Set(list.map((x) => x.t.at)).size, last: last.t.at, ex: ex.e, now, before: old, trend }
  }).sort((a, b) => b.n - a.n || b.last - a.last)
}

export interface Particle { p: string; uses: number; errs: number; pct: number }
/** Pour chaque particule : combien de fois elle sort, et la part sans faute (environ). Il faut l'avoir dite 10 fois pour juger. */
export function particles(talks: Talk[]): Particle[] {
  const uses: Record<string, number> = {}, errs: Record<string, number> = {}
  for (const t of talks) {
    for (const [p, n] of Object.entries(t.g?.x?.use ?? {})) uses[p] = (uses[p] ?? 0) + n
    for (const e of t.g?.x?.errs ?? []) if (e.t === 'particule') { const p = e.p.replace(/[「」\s]/g, ''); errs[p] = (errs[p] ?? 0) + 1 }
  }
  return Object.entries(uses).map(([p, n]) => ({ p, uses: n, errs: errs[p] ?? 0, pct: n / (n + (errs[p] ?? 0)) })).filter((x) => x.uses >= 10).sort((a, b) => b.pct - a.pct)
}

/** Ce qu'il fait bien : les tournures sorties toutes seules dans 3 conversations au moins. */
export function ownForms(talks: Talk[]): Array<{ form: Form; n: number }> {
  return FORMS.map((form) => ({ form, n: talks.filter((t) => t.g?.f?.includes(form.id)).length })).filter((x) => x.n >= FORM_TALKS).sort((a, b) => b.n - a.n)
}

// ───────── La motivation : ce qui se voit dans ses jours, pas ce qu'il ressent ─────────
export interface Drive {
  /** jours avec Kioku sur les 28 derniers, et les 28 d'avant */
  days: number; daysBefore: number
  /** minutes par jour, jours sans rien compris */
  min: number; minBefore: number
  /** jours d'affilée jusqu'à aujourd'hui (ou hier) */
  run: number
  /** la plus longue pause des 28 derniers jours */
  gap: number
  /** cartes nouvelles par semaine */
  fresh: number; freshBefore: number
  talks: number
  /** part de discussion libre dans les 15 dernières conversations */
  free: number | null
  themes: number
  exams: number
  word: string
}

const FREE = 'libre'
export function drive(state: AppState, talks: Talk[], today: number): Drive {
  // l'immersion ajoutée à la main n'entre pas ici : elle est déclarée, pas mesurée
  const min = new Map<number, number>()
  for (let dn = today - 60; dn <= today; dn++) { const d = daySum(state, talks, dn); min.set(dn, d.sora + d.cards) }
  const on = (dn: number) => (min.get(dn) ?? 0) >= 1 || dayTotal(state, dayKey(dn)).n > 0
  const span = (end: number) => Array.from({ length: DAYS }, (_, i) => end - DAYS + 1 + i)
  const cur = span(today), old = span(today - DAYS)
  const fresh = (l: number[]) => sum(l.map((dn) => dayTotal(state, dayKey(dn)).nw)) / 4
  let run = 0
  for (let dn = on(today) ? today : today - 1; dn >= today - 60 && on(dn); dn--) run++
  let gap = 0, g = 0
  // aujourd'hui n'est pas fini : il ne compte pas comme une pause
  for (const dn of cur.slice(0, -1)) { g = on(dn) ? 0 : g + 1; gap = Math.max(gap, g) }
  const last = talks.slice(-15)
  const days = cur.filter(on).length
  const daysBefore = old.filter(on).length
  const m = sum(cur.map((d) => min.get(d)!)) / DAYS, mb = sum(old.map((d) => min.get(d)!)) / DAYS
  const word = days >= 24 ? (m >= mb * 0.9 ? 'Très solide' : 'Solide, un peu moins de temps') : days >= 18 ? (m >= mb * 0.9 ? 'Solide' : 'Solide, mais en baisse') : days >= 10 ? 'En dents de scie' : 'Fragile en ce moment'
  return {
    days, daysBefore, min: m, minBefore: mb, run, gap,
    fresh: fresh(cur), freshBefore: fresh(old),
    talks: talks.filter((t) => t.sec >= 60 && dayNumber(t.at) > today - DAYS).length,
    free: last.length >= 5 ? last.filter((t) => t.scene === FREE).length / last.length : null,
    themes: new Set(talks.map((t) => t.scene).filter(Boolean)).size,
    exams: Object.keys(state.ach).filter((k) => k.startsWith('x:')).length,
    word,
  }
}

// ───────── Le verdict ─────────
/** 0 à 1 par niveau : comprendre (mots reconnus) et parler (niveau oral). Le vrai niveau est celui du point le plus faible. */
export interface Rung { j: Jlpt; see: number; find: number; talk: number; low: number }
export const rungs = (steps: WordSteps[], oral: Record<Jlpt, OralLevel>): Rung[] => JLPTS.map((j) => {
  const s = steps.find((x) => x.j === j)!
  const see = s.total ? s.see / s.total : 0
  const talk = oral[j].pct / 100
  return { j, see, find: s.total ? s.find / s.total : 0, talk, low: Math.min(see, talk) }
})

const stage = (p: number) => (p >= 0.8 ? 3 : p >= 0.6 ? 2 : p >= 0.35 ? 1 : 0)
export function verdict(rs: Rung[]): { title: string; j: Jlpt; next: Jlpt | null } {
  let at = 0
  while (at < rs.length - 1 && stage(rs[at].low) === 3 && stage(rs[at + 1].low) >= 1) at++
  const r = rs[at], n = rs[at + 1]
  const title = [`Tu débutes le ${r.j}`, `${r.j} en cours`, `Un bon ${r.j}, pas encore complet`, `${r.j} solide`][stage(r.low)]
  const more = n && stage(r.low) >= 2 && Math.max(n.see, n.talk) >= 0.05 ? `. Le ${n.j} ne fait que commencer` : ''
  return { title: title + more, j: r.j, next: n?.j ?? null }
}

// ───────── Ce qui avance, ce qui n'avance pas ─────────
export interface Move { k: string; label: string; before: string; now: string; way: Way }
const pct = (x: number) => `${Math.round(x * 100)} %`
const move = (k: string, label: string, b: number | null | undefined, n: number | null | undefined, fmt: (x: number) => string, step: number, lowIsGood = false): Move[] => {
  if (b === null || b === undefined || n === null || n === undefined) return []
  const d = lowIsGood ? b - n : n - b
  return [{ k, label, before: fmt(b), now: fmt(n), way: d >= step ? 'up' : d <= -step ? 'down' : 'same' }]
}

export function moves(state: AppState, talks: Talk[], mem: MemoryPart, dr: Drive, today: number): Move[] {
  const [recent, before] = spans(talks)
  const a = before.length >= 5 ? talkStats(before) : null
  const b = talkStats(recent)
  // une note N5 et une note N4 ne se comparent pas : même niveau seulement
  const evs = talks.map((t) => t.ev).filter((e): e is Evaluation => !!e)
  const same = evs.filter((e) => e.j === evs[evs.length - 1]?.j)
  const half = Math.floor(Math.min(same.length, 2 * SPAN) / 2)
  const notes = half >= 3 ? [mean(same.slice(-2 * half, -half).map((e) => e.n)), mean(same.slice(-half).map((e) => e.n))] : [null, null]
  const kw = Object.entries(state.ach).filter(([k]) => k.startsWith(KW_PREFIX)).map(([k, v]) => ({ dn: keyToDay(k.slice(KW_PREFIX.length)), v })).sort((x, y) => x.dn - y.dn)
  const old = [...kw].reverse().find((x) => x.dn <= today - 14)
  return [
    ...move('words', 'Mots retenus, en 2 semaines', old?.v, kw[kw.length - 1]?.v, String, 8),
    ...move('right', 'Phrases sans correction', a?.right, b?.right, pct, 0.04),
    ...move('len', 'Longueur de tes phrases', a?.len, b?.len, (x) => `${(Math.round(x * 10) / 10).toLocaleString('fr-FR')} signes`, 1),
    ...move('fr', 'Passages en français', a?.fr, b?.fr, pct, 0.04, true),
    ...move('note', `Note de Sora en ${same[0]?.j ?? ''}`, notes[0], notes[1], (x) => `${(Math.round(x * 10) / 10).toLocaleString('fr-FR')}/20`, 0.8),
    ...move('mem', 'Réponses justes aux cartes', mem.before, mem.now, pct, 0.03),
    ...move('days', 'Jours avec Kioku, sur 28', dr.daysBefore, dr.days, String, 3),
    ...move('min', 'Temps par jour', dr.minBefore, dr.min, (x) => `${Math.round(x)} min`, Math.max(2, dr.minBefore * 0.15)),
    ...move('fresh', 'Cartes nouvelles par semaine', dr.freshBefore, dr.fresh, (x) => String(Math.round(x)), Math.max(3, dr.freshBefore * 0.2)),
  ]
}

// ───────── Une journée en détail (le petit « i ») ─────────
export interface DayDetail {
  talks: Array<{ at: number; scene: string; sec: number; ev: Evaluation | null; x: TalkDetail | null }>
  stats: TalkStats | null
  usual: TalkStats | null
  errs: Array<{ e: TalkError; k: string }>
  good: string[]
  /** tournures sorties seul ce jour-là, et celles qui l'ont été pour la première fois */
  forms: Form[]
  firstForms: Form[]
  /** mots dits pour la première fois avec Sora (depuis le 24 décembre, début des journaux) */
  firstSaid: string[]
  cards: { n: number; pct: number | null; hard: number; forgot: number; usual: number | null; fresh: number }
  /** cartes ratées ce jour-là, pas revues depuis */
  missed: string[]
}

export function dayDetail(state: AppState, talks: Talk[], dn: number): DayDetail {
  const mine = talks.filter((t) => dayNumber(t.at) === dn)
  const past = talks.filter((t) => dayNumber(t.at) < dn)
  const seenF = new Set(past.flatMap((t) => t.g?.f ?? [])), seenW = new Set(past.flatMap((t) => t.g?.own ?? []))
  const f = new Set(mine.flatMap((t) => t.g?.f ?? []))
  const forms = FORMS.filter((x) => f.has(x.id))
  const a = accuracy(state, dn, dn)
  const miss = Object.entries(state.cards).filter(([, c]) => c.mt !== undefined && dayNumber(c.mt) === dn).sort((x, y) => (y[1].f ?? y[1].l) - (x[1].f ?? x[1].l)).map(([k]) => k.slice(0, k.lastIndexOf(':')))
  return {
    talks: mine.map((t) => ({ at: t.at, scene: t.scene ?? '', sec: t.sec, ev: t.ev, x: t.g?.x ?? null })),
    stats: talkStats(mine),
    usual: talkStats(told(past).slice(-SPAN)),
    errs: mine.flatMap((t) => (t.g?.x?.errs ?? []).map((e) => ({ e, k: habitOf(e) }))),
    // un compliment sur une phrase corrigée dans la même conversation serait contradictoire
    good: mine.flatMap((t) => (t.ev && t.ev.n >= GOOD - 2 && t.ev.good && !(t.g?.x?.errs ?? []).some((e) => bare(e.said).length >= 4 && bare(t.ev!.good).includes(bare(e.said))) ? [t.ev.good] : [])),
    forms,
    firstForms: past.some((t) => t.g?.f) ? forms.filter((x) => !seenF.has(x.id)) : [],
    firstSaid: past.some((t) => t.g?.own) ? [...new Set(mine.flatMap((t) => t.g?.own ?? []))].filter((w) => !seenW.has(w)) : [],
    cards: { n: a.n, pct: a.pct, hard: a.hard, forgot: a.forgot, usual: accuracy(state, dn - DAYS, dn - 1).pct, fresh: dayTotal(state, dayKey(dn)).nw },
    missed: [...new Set(miss)],
  }
}
