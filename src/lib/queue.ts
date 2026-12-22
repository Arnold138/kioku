import { exoRank, inSituation, SITUATIONS, type Situation } from './exercise'
import { blocksFor } from './blocks'
import { isOptIn, PRIO, type Item } from './deck'
import type { AppState } from './state'
import { dayTotal } from './state'
import { dayKey, dayNumber, isDue, isKnown, type CardState } from './scheduler'
import { inTheme } from './themes'
import { isNaturalId, naturalSentences } from './natural'
import { clozeFor } from './cloze'
import { formsFor } from './conjugate'

/** v1.19 : plus de phrases de vidéos glissées chaque jour. */
const NATURAL_ON = false as boolean

export type PosGroup = 'all' | 'verbs' | 'adjs' | 'nouns' | 'others'
/** normal = révisions dues + nouvelles (planning habituel) · new = nouvelles seulement · practice = entraînement libre sans toucher au planning */
/** v1.35 : review = seulement les cartes déjà apprises (« Révisions du jour ») */
export type Scope = 'normal' | 'new' | 'practice' | 'review'
export interface Filter {
  deck: string // 'all' ou id de deck
  pos: PosGroup
  theme?: string // id de thème (mots uniquement)
  scope?: Scope // défaut : normal
  free?: boolean // séance libre : ignore la limite quotidienne de nouvelles cartes
  limit?: number // nombre max de cartes (séance libre)
  moreReviews?: number // révisions supplémentaires au-delà du quota du jour (« Encore 10 révisions »)
  cap?: number // nombre max de cartes pour toute la séance (séance de 2 minutes)
  ids?: string[] // ne garder que ces éléments (ex. mots difficiles)
  keys?: string[] // séance d'entraînement sur ces cartes précises (id de carte), dans cet ordre (ex. points faibles)
  /** v1.29 : séance normale avec seulement les mots ou seulement les phrases (absent = tout) */
  kind?: StudyKind
  /** v1.34 : mode Exercice (phrases seulement) : trous, blocs à remettre dans l'ordre, ou écrire */
  exo?: ExoKind
  /** v1.44 : mode Exercice, la situation choisie (hôtel, gare…) ; absent = tout le voyage */
  sit?: Situation
}
export type StudyKind = 'words' | 'sentences'
export type ExoKind = 'gap' | 'order' | 'write'
export const ALL: Filter = { deck: 'all', pos: 'all' }

export const POS_GROUPS: Array<{ id: PosGroup; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: 'verbs', label: 'Verbes' },
  { id: 'adjs', label: 'Adjectifs' },
  { id: 'nouns', label: 'Noms' },
  { id: 'others', label: 'Autres' }
]

export function posGroup(pos: string): PosGroup {
  if (pos === 'v') return 'verbs'
  if (pos === 'i' || pos === 'na' || pos === 'adj') return 'adjs'
  if (pos === 'n') return 'nouns'
  return 'others'
}

export function passes(it: Item, f: Filter): boolean {
  if (f.ids && !f.ids.includes(it.id)) return false
  if (f.deck !== 'all' && it.deck !== f.deck) return false
  if (f.kind === 'words' && it.kind === 'sentence') return false
  if (f.kind === 'sentences' && it.kind !== 'sentence') return false
  if (f.theme) {
    if (it.kind !== 'word' || !inTheme(it.id, f.theme)) return false
  }
  if (f.pos !== 'all') {
    // les phrases ne sont pas concernées par le filtre grammatical
    if (it.kind === 'sentence') return false
    if (posGroup(it.pos) !== f.pos) return false
  }
  return true
}

export interface QueueBuild {
  learning: string[]
  review: string[]
  fresh: string[]
  freshProd: string[]
  /** phrases naturelles des vidéos du jour (hors quota de mots) */
  freshNat: string[]
  /** nouvelles cartes à trous (v1.13, quota à part) */
  freshCloze: string[]
  /** nouvelles cartes de forme (v1.14, quota à part) */
  freshForm?: string[]
  newLeft: number
  prodLeft: number
  /** Révisions dues mais reportées à un autre jour à cause du quota quotidien. */
  deferred: number
}

/** Construit les files du jour. Les identifiants sont des « card ids » : `w12:r`, `w12:p`. */
export function buildQueue(state: AppState, items: Item[], f: Filter, now: number, extraNew = 0): QueueBuild {
  const today = dayNumber(now)
  const dt = dayTotal(state, dayKey(today))
  const scope = f.scope ?? 'normal'
  const cap = f.limit != null ? f.limit + extraNew : 1_000_000
  // séance libre : on choisit soi-même combien de nouvelles cartes ; sinon limites du jour
  // v1.35 : la limite du jour s'adapte (Auto) ; elle est calculée après la boucle, quand on connaît les révisions dues
  let newLeft = 0
  const prodLeft = !state.settings.production ? 0 : f.free ? cap : Math.max(0, state.settings.prodPerDay + Math.floor(extraNew / 2) - dt.np)

  const learning: Array<[number, string]> = []
  const review: Array<[number, string, CardState]> = []
  const fresh: string[] = []
  const freshProd: string[] = []
  const freshCloze: string[] = []
  // v1.13 : cartes à trous, avec leur propre quota (0 = désactivées)
  // v1.19 : plus de cartes à trous de mots ni de cartes de forme dans les séances (seulement mots + phrases à trous par blocs)
  const clozeOn = false
  const clozeLeft = !clozeOn ? 0 : f.free ? cap : Math.max(0, (state.settings.clozePerDay ?? 0) - (dt.nc ?? 0))
  // v1.14 : cartes de forme (verbes, adjectifs), avec leur propre quota (0 = désactivées)
  const freshForm: string[] = []
  const formOn = false
  const formLeft = !formOn ? 0 : f.free ? cap : Math.max(0, (state.settings.formsPerDay ?? 0) - (dt.nf ?? 0))

  const list = items.filter((it) => passes(it, f)).sort((a, b) => a.order - b.order)
  // v1.18 : un seul exercice par mot / phrase et par jour (comme les « cartes sœurs » d'Anki).
  // Une carte ratée revient une seule fois (apprentissage) ; le reste du mot attend un autre jour.
  // (une révision encore due n'a pas été faite aujourd'hui, même si sa date de modification l'est)
  const touched = (c?: CardState) => !!c && c.s !== 'new' && dayNumber(c.t) === today && !(c.s === 'review' && isDue(c, now, today))
  const freshWords: Item[] = []
  const freshSentences: Item[] = []
  for (const it of list) {
    const r = state.cards[`${it.id}:r`]
    const p = state.cards[`${it.id}:p`]
    const cz = it.kind === 'word' ? state.cards[`${it.id}:c`] : undefined
    const fm = it.kind === 'word' ? state.cards[`${it.id}:f`] : undefined
    // v1.19 : les phrases des vidéos ne sont plus proposées (sauf si tu choisis toi-même le deck de la vidéo)
    if (isNaturalId(it.id) && !(f.deck === it.deck || f.ids || f.keys)) continue
    const all = ([[`${it.id}:r`, r], [`${it.id}:p`, p]] as const).filter(([k]) => it.kind !== 'sentence' || k.endsWith(':r'))
    const seenToday = all.some(([, c]) => touched(c))
    if (scope !== 'new') {
      const lrn = all.filter(([, c]) => c && c.s !== 'new' && c.s !== 'review' && isDue(c, now, today) && c.d <= now + 20 * 60_000)
      if (lrn.length) {
        learning.push([lrn[0][1]!.d, lrn[0][0]])
        continue
      }
      if (seenToday) continue
      const due = all.filter(([, c]) => c && c.s === 'review' && isDue(c, now, today)) as Array<readonly [string, CardState]>
      if (due.length) {
        // la carte du mot la plus à risque d'être oubliée (la plus en retard par rapport à son intervalle)
        const [key, c] = due.reduce((a, b) => (overdue(b[1], today) > overdue(a[1], today) ? b : a))
        review.push([c.d, key, c])
        continue
      }
    } else if (seenToday) continue
    // v1.35 : « Révisions du jour » = seulement ce qui est déjà appris
    if (scope === 'review') continue
    if (!r || r.s === 'new') {
      // les decks « à la demande » (phrases des vidéos) n'alimentent pas les nouvelles cartes du jour
      if (!(f.deck === 'all' && isOptIn(it.deck))) (it.kind === 'sentence' ? freshSentences : freshWords).push(it)
      continue
    }
    // v1.20 : l'autre sens (FR → JP) attend au moins une semaine après ta dernière révision du mot
    if (it.kind !== 'sentence' && state.settings.production && (!p || p.s === 'new') && r.s === 'review' && r.i >= 3 && today - (r.d - r.i) >= 7 && freshProd.length < prodLeft) {
      // la production se débloque quand la reconnaissance est solide (≥ 3 jours)
      freshProd.push(`${it.id}:p`)
      continue
    }
    // v1.13 : la carte à trous se débloque quand le mot est retenu et qu'une phrase le contient
    if (clozeOn && scope !== 'new' && it.kind === 'word' && (!cz || cz.s === 'new') && r.s === 'review' && r.i >= 3 && freshCloze.length < clozeLeft && clozeFor(it, items, today)) {
      freshCloze.push(`${it.id}:c`)
      continue
    }
    // v1.14 : la carte de forme se débloque quand le verbe / l'adjectif est retenu
    if (formOn && scope !== 'new' && it.kind === 'word' && (!fm || fm.s === 'new') && r.s === 'review' && r.i >= 3 && freshForm.length < formLeft && formsFor(it).length) {
      freshForm.push(`${it.id}:f`)
    }
  }
  // v1.18 : nouvelles cartes : un mot, une phrase, un mot… ; les phrases tournent entre les thèmes
  // v1.33 : par manche, `newSentPerRound` phrases nouvelles et des mots pour compléter (une nouvelle carte sur `newEvery`)
  newLeft = f.free ? cap : Math.max(0, newLimit(state, review.length, now) + extraNew - (dt.nw - (dt.nx ?? 0)))
  const every = Math.max(2, state.settings.newEvery ?? 3)
  const perRound = scope === 'new' ? NEW_ROUND : Math.max(1, Math.round((state.settings.chunk || 10) / every))
  fresh.push(...withPriority(freshWords, freshSentences, newLeft, state.settings.newSentPerRound ?? 2, perRound).map((it) => `${it.id}:r`))
  // Apprentissage : ce qui est dû d'abord
  learning.sort((a, b) => a[0] - b[0])
  // Quota quotidien de révisions (0 = illimité). Ne concerne ni l'apprentissage en cours, ni les séances libres.
  // v1.18 : priorité aux cartes les plus à risque d'être oubliées (souvent des mots appris il y a longtemps).
  let kept = review
  const quota = state.settings.reviewsPerDay
  // v1.35 : sans limite choisie, un gros retard (plus de BIG_BACKLOG cartes) est étalé sur plusieurs jours
  const limit = quota > 0 ? quota : review.length > BIG_BACKLOG ? BIG_BACKLOG : 0
  if (!f.free && scope !== 'practice' && limit > 0) {
    const left = Math.max(0, limit - (dt.rv ?? 0)) + (f.moreReviews ?? 0)
    if (review.length > left) {
      kept = [...review].sort((a, b) => overdue(b[2], today) - overdue(a[2], today) || a[0] - b[0]).slice(0, left)
    }
  }
  // v1.18 : une phrase ne sert qu'une fois par jour (carte de phrase ou carte à trous qui l'utilise)
  const byIdLocal = new Map(list.map((it) => [it.id, it]))
  const usedSentences = new Set<string>()
  for (const k of [...learning.map((x) => x[1]), ...kept.map((x) => x[1]), ...fresh]) {
    const it = byIdLocal.get(k.slice(0, k.lastIndexOf(':')))
    if (it?.kind === 'sentence') usedSentences.add(it.id)
  }
  const clozeFree = (key: string): boolean => {
    if (!key.endsWith(':c')) return true
    const w = byIdLocal.get(key.slice(0, -2))
    const cz = w && clozeFor(w, items, today)
    if (!cz || usedSentences.has(cz.sentence.id)) return false
    usedSentences.add(cz.sentence.id)
    return true
  }
  const learningKeys = learning.map((x) => x[1]).filter(clozeFree)
  kept = kept.filter((x) => clozeFree(x[1]))
  const freshClozeKept = freshCloze.filter(clozeFree)
  // v1.35 : les cartes les plus à risque d'être oubliées d'abord (pas vues depuis longtemps),
  // en évitant deux cartes du même thème à la suite quand on peut
  kept = [...kept].sort((a, b) => overdue(b[2], today) - overdue(a[2], today) || a[0] - b[0])
  const reviewKeys = spreadOrdered(kept.map((x) => x[1]), (k) => groupOf(byIdLocal.get(k.slice(0, k.lastIndexOf(':')))))
  // Phrases naturelles (vidéos) : quelques-unes par jour, choisies parmi ce que tu sais déjà lire
  let freshNat: string[] = []
  const natLeft = Math.max(0, (state.settings.naturalPerDay ?? 0) - (dt.nv ?? 0))
  if (NATURAL_ON && natLeft > 0 && !f.free && scope === 'normal' && f.deck === 'all' && f.pos === 'all' && !f.theme && !f.ids) {
    freshNat = naturalSentences(state, items, natLeft).map((it) => `${it.id}:r`)
  }
  return {
    learning: learningKeys,
    review: reviewKeys,
    deferred: review.length - kept.length,
    fresh,
    freshProd,
    freshNat,
    freshCloze: freshClozeKept,
    freshForm,
    newLeft,
    prodLeft
  }
}

/** Retard relatif d'une révision : 1 = due aujourd'hui pile, 2 = deux fois son intervalle… (plus c'est grand, plus le risque d'oubli est grand). */
export function overdue(c: CardState, today: number): number {
  return (today - c.d + c.i) / Math.max(1, c.i)
}

/** v1.35 — Réglages de l'adaptation automatique des nouveaux mots */
export const NEW_BASE = 10
export const NEW_MIN = 3
export const NEW_MAX = 20
export const NEW_ROUND = 5
export const BIG_BACKLOG = 150

/** Taux de réussite des 7 derniers jours (null s'il y a trop peu de réponses pour juger). */
export function successRate(state: AppState, now: number): number | null {
  const today = dayNumber(now)
  let n = 0
  let ok = 0
  for (let d = today - 6; d <= today; d++) {
    const t = dayTotal(state, dayKey(d))
    n += t.n
    ok += t.ok
  }
  return n >= 20 ? ok / n : null
}

/** v1.35 — Nombre de nouvelles cartes par jour.
 * Fixe : le réglage « Nouvelles cartes / jour ». Auto (par défaut) : 10 par jour, divisé par 2 si les révisions
 * s'accumulent (plus de 120) ou si tu oublies beaucoup (moins de 80 % sur 7 jours), +5 quand tout va bien
 * (plus de 90 % et moins de 60 révisions), toujours entre 3 et 20. */
export function newLimit(state: AppState, dueReviews: number, now: number): number {
  if (state.settings.newAuto === false) return state.settings.newPerDay
  const rate = successRate(state, now)
  let n = NEW_BASE
  if (dueReviews > 120 || (rate != null && rate < 0.8)) n = Math.floor(n / 2)
  else if (rate != null && rate > 0.9 && dueReviews < 60) n += 5
  return Math.max(NEW_MIN, Math.min(NEW_MAX, n))
}

/** Garde l'ordre (les plus urgentes d'abord) en évitant deux cartes du même groupe à la suite. */
export function spreadOrdered<T>(xs: T[], group: (x: T) => string): T[] {
  const pool = [...xs]
  const out: T[] = []
  let last = ''
  while (pool.length) {
    let i = pool.slice(0, 4).findIndex((x) => group(x) !== last)
    if (i < 0) i = 0
    const [x] = pool.splice(i, 1)
    last = group(x)
    out.push(x)
  }
  return out
}

/** Groupe d'une carte pour varier : thème de la phrase, vidéo, ou nature du mot. */
function groupOf(it: Item | undefined): string {
  if (!it) return '?'
  if (it.kind === 'sentence') return it.note ?? it.deck
  return `${it.kind}:${it.pos}`
}

/** Tirage pseudo-aléatoire stable pour la journée (la file ne change pas d'un rechargement à l'autre). */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Mélange stable sur la journée, puis évite deux cartes du même groupe à la suite. */
export function spread<T>(xs: T[], group: (x: T) => string, seed: number): T[] {
  const rnd = seeded(seed * 7919 + xs.length)
  const pool = [...xs]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const out: T[] = []
  let last = ''
  while (pool.length) {
    let i = pool.findIndex((x) => group(x) !== last)
    if (i < 0) i = 0
    const [x] = pool.splice(i, 1)
    last = group(x)
    out.push(x)
  }
  return out
}

/** Phrases dans l'ordre, mais en tournant entre les thèmes (resto, courses, gare…) : jamais deux fois le même à la suite. */
export function rotateThemes(sentences: Item[]): Item[] {
  const byTheme = new Map<string, Item[]>()
  for (const s of sentences) {
    const t = s.note ?? s.deck
    const l = byTheme.get(t) ?? []
    l.push(s)
    byTheme.set(t, l)
  }
  // les thèmes passent dans l'ordre de leur première phrase (la vie quotidienne d'abord)
  const lists = [...byTheme.values()].sort((a, b) => a[0].order - b[0].order)
  const out: Item[] = []
  for (let k = 0; out.length < sentences.length; k++) for (const l of lists) if (l[k]) out.push(l[k])
  return out
}

/**
 * v1.32 / v1.33 — Nouvelles cartes du jour.
 * Les phrases : d'abord les phrases prioritaires (N5, puis N4, puis N3, en tournant entre les thèmes), puis les autres.
 * Les mots : d'abord ceux tirés de tes vidéos (v1.14, ordre < 1), puis l'ordre habituel.
 * Mélange par paquets d'une manche : des mots puis `perGroup` phrases, jusqu'à `group` cartes, et on recommence.
 * Sans réglage (anciens appels) : un mot, une phrase, un mot… comme avant.
 */
export function withPriority(words: Item[], sentences: Item[], n: number, perGroup?: number, group?: number): Item[] {
  const first = sentences.filter((s) => s.prio)
  const rest = sentences.filter((s) => !s.prio)
  const levels = [...new Set(first.map((s) => s.prio!))].sort((a, b) => a - b)
  const ps = levels.flatMap((l) => rotateThemes(first.filter((s) => s.prio === l)))
  if (perGroup == null || group == null) {
    // v1.32 : phrases prioritaires d'abord (en alternance avec les mots des vidéos), puis un mot, une phrase…
    const urgent = words.filter((w) => w.order < 1)
    const otherWords = words.filter((w) => w.order >= 1)
    if (!ps.length) return mixFresh(words, rotateThemes(rest), n)
    const prio = mixFresh(urgent, ps, urgent.length + ps.length)
    return [...prio.slice(0, n), ...mixFresh(otherWords, rotateThemes(rest), Math.max(0, n - prio.length))]
  }
  const S = [...ps, ...rotateThemes(rest)]
  const W = [...words.filter((w) => w.order < 1), ...words.filter((w) => w.order >= 1)]
  const g = Math.max(1, group)
  const k = Math.max(0, Math.min(g, perGroup))
  const out: Item[] = []
  let si = 0
  let wi = 0
  while (out.length < n && (si < S.length || wi < W.length)) {
    for (let j = 0; j < g && out.length < n; j++) {
      const wantSentence = j >= g - k // les mots d'abord, puis les phrases de la manche
      if (wantSentence ? si < S.length : wi >= W.length) { if (si < S.length) out.push(S[si++]) }
      else if (wi < W.length) out.push(W[wi++])
    }
  }
  return out
}

/** Nouvelles cartes du jour : un mot, une phrase, un mot, une phrase… */
export function mixFresh(words: Item[], sentences: Item[], n: number): Item[] {
  const out: Item[] = []
  let w = 0
  let s = 0
  while (out.length < n && (w < words.length || s < sentences.length)) {
    if (w < words.length && (out.length % 2 === 0 || s >= sentences.length)) out.push(words[w++])
    else if (s < sentences.length) out.push(sentences[s++])
  }
  return out
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Entraînement libre : toutes les cartes déjà vues du filtre, dans le désordre. Les réponses ne modifient PAS le planning. */
export function buildPractice(state: AppState, items: Item[], f: Filter, extraNew = 0): string[] {
  if (f.keys) {
    // cartes choisies (points faibles, ratés de la séance) : dans l'ordre donné, seulement celles déjà commencées
    const ok = f.keys.filter((k) => state.cards[k] && state.cards[k].s !== 'new')
    return f.limit != null ? ok.slice(0, f.limit + extraNew) : ok
  }
  const out: string[] = []
  for (const it of items) {
    if (!passes(it, f)) continue
    const r = state.cards[`${it.id}:r`]
    const p = state.cards[`${it.id}:p`]
    const started = !!r && r.s !== 'new'
    if (started) out.push(`${it.id}:r`)
    if (it.kind !== 'sentence' && (started || (!!p && p.s !== 'new'))) out.push(`${it.id}:p`)
  }
  shuffle(out)
  return f.limit != null ? out.slice(0, f.limit + extraNew) : out
}

/** Phrases d'échauffement : d'abord les phrases à revoir, sinon de nouvelles phrases (les plus fréquentes). */
export function pickWarmup(state: AppState, items: Item[], n: number, now: number): string[] {
  if (n <= 0) return []
  const today = dayNumber(now)
  const sentences = items.filter((i) => i.kind === 'sentence').sort((a, b) => a.order - b.order)
  const due: Array<[number, string]> = []
  const freshItems: Item[] = []
  for (const it of sentences) {
    const key = `${it.id}:r`
    const c = state.cards[key]
    if (!c || c.s === 'new') {
      if (!isOptIn(it.deck)) freshItems.push(it)
    }
    else if (isDue(c, now, today) && (c.s === 'review' || c.d <= now + 20 * 60_000)) due.push([c.d, key])
  }
  due.sort((a, b) => a[0] - b[0])
  const fresh = rotateThemes(freshItems).map((it) => `${it.id}:r`)
  return [...due.map((d) => d[1]), ...fresh].slice(0, n)
}

/** Mélange : v1.33 — une nouvelle carte toutes les `every` cartes (3 = 2 révisions, 1 nouvelle), dès le début. */
export function interleave(q: QueueBuild, every = 3): string[] {
  const out: string[] = [...q.learning]
  const news = [...q.fresh, ...q.freshProd, ...q.freshNat, ...(q.freshCloze ?? []), ...(q.freshForm ?? [])]
  const rev = [...q.review]
  if (!rev.length) return [...out, ...news]
  const step = Math.max(1, Math.round(every) - 1)
  let ni = 0
  rev.forEach((id, i) => {
    out.push(id)
    if ((i + 1) % step === 0 && ni < news.length) out.push(news[ni++])
  })
  while (ni < news.length) out.push(news[ni++])
  return out
}

export function countDue(state: AppState, items: Item[], f: Filter, now: number, extraNew = 0) {
  const q = buildQueue(state, items, f, now, extraNew)
  return {
    learning: q.learning.length,
    review: q.review.length,
    fresh: q.fresh.length + q.freshProd.length + q.freshNat.length + q.freshCloze.length + (q.freshForm?.length ?? 0),
    deferred: q.deferred,
    total: q.learning.length + q.review.length + q.fresh.length + q.freshProd.length + q.freshNat.length + q.freshCloze.length + (q.freshForm?.length ?? 0)
  }
}

/** Repère de la mise à jour v1.18 dans `ach` : la limite de révisions par jour a été retirée une fois (choix d'Arnold). */
/** v1.33 : 30 nouvelles cartes par jour au lieu de 15 (une seule fois ; on peut changer dans Réglages). */
export const MORE_NEW_KEY = 'm:nouvelles33'
export function withMoreNew(state: AppState, now: number): AppState {
  if (state.ach[MORE_NEW_KEY]) return state
  const settings = state.settings.newPerDay < 30 ? { ...state.settings, newPerDay: 30, _t: Math.max(now, state.settings._t + 1) } : state.settings
  return { ...state, settings, ach: { ...state.ach, [MORE_NEW_KEY]: 1 } }
}

export const UNLIMITED_KEY = 'm:revisions18'

/** v1.18 : toutes les révisions dues chaque jour (limite retirée une seule fois ; on peut la remettre dans Réglages). */
export function withUnlimitedReviews(state: AppState, now: number): AppState {
  if (state.ach[UNLIMITED_KEY]) return state
  const settings = state.settings.reviewsPerDay > 0 ? { ...state.settings, reviewsPerDay: 0, _t: Math.max(now, state.settings._t + 1) } : state.settings
  return { ...state, settings, ach: { ...state.ach, [UNLIMITED_KEY]: 1 } }
}

/** v1.43 — Mode Exercice en boucle : taille d'un tour, et nombre de phrases jamais vues par tour. */
export const EXO_ROUND = 10
export const EXO_NEW = 3
const EXO_YOUNG = 3 // autant de phrases découvertes ces derniers jours, pour qu'elles reviennent vite

/**
 * v1.43 — Un tour du mode Exercice. Il y a toujours des phrases, même quand les révisions du jour sont finies :
 * 1. les phrases dues, 2. celles découvertes ces derniers jours (elles reviennent d'un tour à l'autre),
 * 3. quelques nouvelles, 4. pour compléter, toutes les autres déjà vues, la plus anciennement vue d'abord.
 * Dans chaque groupe, le voyage passe avant la conversation, puis le reste.
 * `sit` : seulement les phrases de cette situation (v1.44).
 * `avoid` : les phrases du tour précédent, pour ne pas les revoir juste après.
 */
export function exerciseRound(state: AppState, items: Item[], now: number, exo: ExoKind = 'gap', avoid: string[] = [], sit: Situation = 'all'): string[] {
  const today = dayNumber(now)
  const skip = new Set(avoid)
  const due: Array<[number, number, string]> = []
  const young: Array<[number, string]> = []
  const seen: Array<[number, number, string]> = []
  const freshItems: Item[] = []
  for (const it of items) {
    if (it.kind !== 'sentence' || isOptIn(it.deck) || !inSituation(it, sit)) continue
    const key = `${it.id}:r`
    if (skip.has(key)) continue
    // un seul bloc : rien à remettre dans l'ordre
    if (exo === 'order' && blocksFor(it.id)?.blocks.length === 1) continue
    const c = state.cards[key]
    if (!c || c.s === 'new') freshItems.push(it)
    else if (isDue(c, now, today)) due.push([exoRank(it), -overdue(c, today), key])
    else if (c.s !== 'review' || c.i <= 3) young.push([c.t, key])
    else seen.push([exoRank(it), c.t, key])
  }
  due.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  young.sort((a, b) => a[0] - b[0])
  seen.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const lvl = (it: Item) => PRIO[it.lvl] ?? 3
  const groups = new Map<number, Item[]>()
  for (const it of freshItems.sort((a, b) => a.order - b.order)) {
    const g = exoRank(it) * 10 + lvl(it)
    groups.set(g, [...(groups.get(g) ?? []), it])
  }
  const fresh = [...groups.keys()].sort((a, b) => a - b).flatMap((g) => rotateThemes(groups.get(g)!)).map((it) => `${it.id}:r`)

  const news = fresh.splice(0, EXO_NEW)
  const known = young.splice(0, EXO_YOUNG).map((x) => x[1])
  const rest = [...due.map((x) => x[2]), ...young.map((x) => x[1]), ...seen.map((x) => x[2])]
  known.push(...rest.splice(0, EXO_ROUND - news.length - known.length))
  // pas encore assez de phrases connues : le tour se complète avec des nouvelles
  news.push(...fresh.splice(0, EXO_ROUND - news.length - known.length))
  // on alterne : deux phrases connues, une nouvelle
  const out: string[] = []
  while (known.length || news.length) out.push(...known.splice(0, 2), ...news.splice(0, 1))
  return out
}

/** v1.44 — Pour chaque situation : combien de phrases en tout, et combien sont déjà retenues. */
export function situationCounts(state: AppState, items: Item[]): Record<Situation, { known: number; total: number }> {
  const sentences = items.filter((it) => it.kind === 'sentence' && !isOptIn(it.deck))
  return Object.fromEntries(SITUATIONS.map(({ id }) => {
    const mine = sentences.filter((it) => inSituation(it, id))
    return [id, { total: mine.length, known: mine.filter((it) => { const c = state.cards[`${it.id}:r`]; return !!c && isKnown(c) }).length }]
  })) as Record<Situation, { known: number; total: number }>
}
