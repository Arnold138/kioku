// v1.52 — Le bilan du jour, et où tu en seras dans 3 mois.
// Tout est calculé à partir de ce qui existe déjà : cartes et temps par jour (`daily`), relevés de mots retenus (`kw:`),
// temps ajouté à la main (`jt:`), séances et notes de Sora. Seul ajout dans la progression : deux dates par carte dans `ach`,
// découverte et retenue (firsts.ts). La fusion garde la plus ancienne : c'est ce qu'on veut.
import type { Item } from './deck'
import { dayKey, dayNumber, isKnown } from './scheduler'
import { dayTotal, type AppState } from './state'
import { japaneseTime, JT_COUNTED_FROM } from './jtime'
import { estimateLevel, MILESTONES, type Milestone } from './level'
import { KEPT_PREFIX, NEW_PREFIX } from './firsts'
import { KW_PREFIX, keyToDay } from './recap'
import { barOf, evOf, lastJlpt, NEED_GOOD, NEED_SCENES, type Bar, type Evaluation } from './kaiwa/estimate'
import { JLPTS, type Jlpt } from './kaiwa/level'
import type { KaiwaMemory } from './kaiwa/memory'
import type { TalkDigest } from './talks'

export const HORIZON = 90 // jours

// ───────── Les conversations ─────────
export interface Talk { at: number; sec: number; turns: number; words: string[]; ev: Evaluation | null; g?: TalkDigest; scene?: string }

/**
 * Les conversations, sans doublon : la mémoire de Sora (80 dernières, avec les notes) complétée par les journaux
 * (toutes depuis le 24 décembre 2026, avec les mots dits). Une séance de la mémoire est datée de sa fin, un journal de son début.
 */
export function mergeTalks(m: KaiwaMemory, digests: TalkDigest[]): Talk[] {
  const left = [...digests]
  const out: Talk[] = m.sessions.map((s) => {
    const at = s.d - s.sec * 1000
    const i = left.findIndex((g) => Math.abs(g.at - at) < 90_000)
    const g = i >= 0 ? left.splice(i, 1)[0] : null
    return { at, sec: s.sec, turns: s.turns, words: g?.words ?? [], ev: evOf(s), g: g ?? undefined, scene: s.scene }
  })
  for (const g of left) out.push({ at: g.at, sec: g.sec, turns: g.turns, words: g.words, ev: null, g, scene: g.x?.scene })
  return out.sort((a, b) => a.at - b.at)
}

// ───────── Une journée ─────────
export interface DaySum { dn: number; sora: number; cards: number; other: number; total: number } // minutes

const min = (sec: number) => Math.round(sec / 60)

export function daySum(state: AppState, talks: Talk[], dn: number): DaySum {
  const sora = min(talks.filter((t) => dayNumber(t.at) === dn).reduce((n, t) => n + t.sec, 0))
  const cards = min(dayTotal(state, dayKey(dn)).sec)
  const other = japaneseTime(state.ach).entries.filter((e) => dayNumber(e.t) === dn).reduce((n, e) => n + e.min, 0)
  return { dn, sora, cards, other, total: sora + cards + other }
}

// ───────── Depuis le 1er septembre ─────────
export interface SinceStart { base: number; app: number; sessions: number; immersion: number; total: number } // minutes

/**
 * v1.58 — Toutes les heures de japonais : le départ estimé (jusqu'au 9 décembre), puis le temps réel dans Kioku
 * (Sora, cartes, écoute) et l'immersion ajoutée. Les anciennes séances ajoutées à la main comprenaient déjà Kioku :
 * ce jour-là, on garde le plus grand des deux, pour ne rien compter deux fois.
 */
export function sinceStart(state: AppState, talks: Talk[], today: number): SinceStart {
  const jt = japaneseTime(state.ach)
  const old = new Map<number, number>()
  let immersion = 0
  for (const e of jt.entries) {
    if (e.imm) immersion += e.min
    else old.set(dayNumber(e.t), (old.get(dayNumber(e.t)) ?? 0) + e.min)
  }
  let app = 0, sessions = 0
  for (const [dn, m] of old) if (dn < JT_COUNTED_FROM) sessions += m
  for (let dn = JT_COUNTED_FROM; dn <= today; dn++) {
    const d = daySum(state, talks, dn)
    app += d.sora + d.cards
    sessions += Math.max(0, (old.get(dn) ?? 0) - d.sora - d.cards)
  }
  return { base: jt.base, app, sessions, immersion, total: jt.base + app + sessions + immersion }
}

export interface DayBilan extends DaySum {
  talks: number
  turns: number
  answers: number
  /** la meilleure note de Sora ce jour-là */
  best: Evaluation | null
  /** la chose à travailler, d'après la dernière conversation notée */
  work: string
  /** découverts : mots, puis phrases (`fresh` peut dépasser les listes : avant la v1.52, seul le nombre était gardé) */
  words: Item[]
  sentences: Item[]
  fresh: number
  kept: Item[]
  /** mots du deck dits à Sora */
  said: Item[]
}

const idsOn = (ach: AppState['ach'], prefix: string, dn: number) =>
  Object.entries(ach).filter(([k, t]) => k.startsWith(prefix) && dayNumber(t) === dn).sort((a, b) => a[1] - b[1]).map(([k]) => k.slice(prefix.length))

export function dayBilan(state: AppState, byId: Map<string, Item>, talks: Talk[], dn: number): DayBilan {
  const mine = talks.filter((t) => dayNumber(t.at) === dn)
  const d = dayTotal(state, dayKey(dn))
  const newIds = new Set(idsOn(state.ach, NEW_PREFIX, dn))
  // carte répondue une seule fois, et ce jour-là : elle a forcément été découverte ce jour-là (rattrape les jours d'avant la v1.52)
  for (const [key, c] of Object.entries(state.cards)) if (key.endsWith(':r') && c.r === 1 && dayNumber(c.t) === dn) newIds.add(key.slice(0, -2))
  const get = (ids: Iterable<string>) => [...ids].map((id) => byId.get(id)).filter((x): x is Item => !!x)
  const fresh = get(newIds)
  const evs = mine.map((t) => t.ev).filter((e): e is Evaluation => !!e)
  return {
    ...daySum(state, talks, dn),
    talks: mine.length,
    turns: mine.reduce((n, t) => n + t.turns, 0),
    answers: d.n,
    best: evs.reduce<Evaluation | null>((b, e) => (!b || e.n >= b.n ? e : b), null),
    work: evs[evs.length - 1]?.work ?? '',
    words: fresh.filter((i) => i.kind !== 'sentence'),
    sentences: fresh.filter((i) => i.kind === 'sentence'),
    fresh: Math.max(d.nw, fresh.length),
    kept: get(idsOn(state.ach, KEPT_PREFIX, dn)),
    said: get(new Set(mine.flatMap((t) => t.words))),
  }
}

/** Minutes par jour travaillé sur les 28 jours d'avant (les jours sans rien ne comptent pas : on compare à toi, sans culpabiliser). */
export function usualMinutes(state: AppState, talks: Talk[], today: number): number | null {
  const days = Array.from({ length: 28 }, (_, i) => daySum(state, talks, today - 1 - i).total).filter((n) => n > 0)
  return days.length >= 3 ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null
}

// ───────── Dans 3 mois : les mots ─────────
export interface WordForecast {
  now: number
  /** mots retenus en plus par semaine, mesurés (nouveaux − oubliés) */
  perWeek: number
  at: number
  low: number
  high: number
  level: Milestone
  /** le palier de plus à portée, et les nouveaux mots par jour qu'il demande */
  lever: { label: string; at: number; perDay: number } | null
  /** jours de suite, jusqu'à hier, sans découvrir un seul mot (les phrases ne comptent pas) */
  dry: number
}

/** Au-delà, ce n'est plus tenable tous les jours. */
const MAX_PER_DAY = 8

/**
 * Prévision à partir du passé réel, pas d'une intention : le gain de mots retenus par semaine (oublis déduits)
 * sur les 4 dernières semaines entières. La fourchette suit l'irrégularité de ces semaines (au moins ± 30 % du gain).
 */
export function wordForecast(state: AppState, known: number, today: number): WordForecast | null {
  const kw = Object.entries(state.ach).filter(([k]) => k.startsWith(KW_PREFIX)).map(([k, v]) => ({ dn: keyToDay(k.slice(KW_PREFIX.length)), v }))
    .filter((x) => x.dn < today).sort((a, b) => a.dn - b.dn)
  if (!kw.length) return null
  const at = (dn: number) => [...kw].reverse().find((x) => x.dn <= dn)?.v
  const gains: number[] = []
  let end = known
  for (let w = 1; w <= 4; w++) {
    const v = at(today - 7 * w)
    if (v === undefined) break
    gains.push(end - v)
    end = v
  }
  if (gains.length < 2) return null
  const mean = gains.reduce((a, b) => a + b, 0) / gains.length
  const sd = Math.sqrt(gains.reduce((a, g) => a + (g - mean) ** 2, 0) / (gains.length - 1))
  const perWeek = Math.max(0, mean)
  const spread = Math.max(sd / Math.sqrt(gains.length), perWeek * 0.3)
  const weeks = HORIZON / 7
  const top = MILESTONES[MILESTONES.length - 1].at
  const to = (rate: number) => Math.round(Math.min(Math.max(known, top), known + Math.max(0, rate) * weeks))
  const level = estimateLevel(to(perWeek)).milestone

  // le levier : combien de mots découverts finissent retenus, d'après toutes les cartes de mots déjà vues
  let seen = 0
  let kept = 0
  for (const [k, c] of Object.entries(state.cards)) if (/^w.*:r$/.test(k) && c.s !== 'new') { seen++; if (isKnown(c)) kept++ }
  const yieldPct = seen >= 50 ? Math.min(0.85, Math.max(0.3, kept / seen)) : 0.8
  const options = MILESTONES.filter((m) => m.at > to(perWeek)).map((m) => ({ label: m.label, at: m.at, perDay: Math.max(1, Math.ceil((m.at - known) / HORIZON / yieldPct)) }))
  const lever = options.filter((o) => o.perDay <= MAX_PER_DAY).pop() ?? null

  let dry = 0
  const wordsOn = (dn: number) => { const d = dayTotal(state, dayKey(dn)); return d.nw - (d.nx ?? 0) }
  if (wordsOn(today) <= 0) while (dry < 60 && wordsOn(today - 1 - dry) <= 0) dry++
  return { now: known, perWeek, at: to(perWeek), low: to(perWeek - spread), high: to(perWeek + spread), level, lever, dry }
}

// ───────── Dans 3 mois : parler ─────────
export interface SpeakForecast {
  j: Jlpt
  bar: Bar
  /** bonnes conversations (15/20 ou plus) et thèmes qui manquent pour réussir ce niveau */
  missGood: number
  missScenes: number
  /** jour estimé de réussite, null si on ne peut pas encore le dire */
  day: number | null
  next: Jlpt | null
  /** heures avec Sora en plus d'ici 3 mois, au rythme actuel */
  hours: number
}

export function speakForecast(m: KaiwaMemory, talks: Talk[], today: number, jlpt: Jlpt = lastJlpt(m)): SpeakForecast | null {
  if (!talks.length) return null
  const bar = barOf(m.sessions, jlpt)
  const noted = m.sessions.map((s) => ({ s, e: evOf(s) })).filter((x) => x.e?.j === jlpt)
  const good = noted.filter((x) => x.e!.n >= 15)
  const missGood = bar.ready ? 0 : Math.max(0, NEED_GOOD - good.length)
  const missScenes = bar.ready ? 0 : Math.max(0, NEED_SCENES - new Set(good.map((x) => x.s.scene)).size)
  // rythme mesuré sur 28 jours au plus, 7 au moins : une première semaine d'enthousiasme ne doit pas tout gonfler
  const since = (t: number) => Math.min(28, Math.max(7, today - dayNumber(t) + 1))
  const recent = (t: number) => dayNumber(t) > today - 28
  let day: number | null = null
  if (bar.ready) day = today
  else if (good.length) {
    const rate = good.filter((x) => recent(x.s.d)).length / since(noted[0].s.d)
    if (rate > 0) day = today + Math.ceil(Math.max(missGood, missScenes) / rate)
  }
  const sec = talks.filter((t) => recent(t.at)).reduce((n, t) => n + t.sec, 0)
  return { j: jlpt, bar, missGood, missScenes, day, next: JLPTS[JLPTS.indexOf(jlpt) + 1] ?? null, hours: Math.round((sec / since(talks[0].at)) * HORIZON / 3600) }
}
