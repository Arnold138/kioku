// v1.61 — Kioku 会話 : le pourcentage d'un niveau à l'oral. Avant, 5 bonnes conversations suffisaient pour 100 %.
// Maintenant : les mots du niveau qu'il connaît, ceux qu'il dit vraiment, les tournures qu'il sort tout seul, et ses bonnes conversations.
// Demande d'Arnold (28/12) : une cinquantaine de bonnes conversations, et des mots différents, pas toujours les mêmes.
import type { Item } from '../deck'
import { isKnown } from '../scheduler'
import type { AppState } from '../state'
import type { TalkDigest } from '../talks'
import { evOf, GOOD } from './estimate'
import { FORMS, type Form } from './forms'
import { JLPTS, type Jlpt } from './level'
import type { SessionLog } from './memory'

/** La part de chaque partie dans le pourcentage */
export const PARTS = { words: 0.3, said: 0.2, forms: 0.3, talks: 0.2 }
/** Une tournure est à lui quand il l'a sortie dans 3 conversations ; avant, elle compte en partie. */
export const FORM_TALKS = 3
/** Mots différents du niveau dits avec ses propres phrases */
export const FULL_SAID = 200
/** Bonnes conversations (15/20) et thèmes différents pour remplir la troisième partie */
export const FULL_GOOD = 50
export const FULL_SCENES = 15
/** Une bonne conversation compte si elle apporte du neuf : assez de mots jamais dits, ou une tournure pas encore acquise. */
export const NEW_WORDS = 3
/** À partir de là, le niveau est acquis à l'oral et Sora propose le suivant. */
export const ACQUIRED = 80

export interface OralLevel {
  j: Jlpt
  pct: number
  words: { known: number; total: number }
  said: number
  /** les tournures du niveau, avec le nombre de conversations où il l'a sortie */
  forms: Array<{ form: Form; n: number }>
  formsDone: number
  talks: { good: number; scenes: number }
  /** chaque partie, de 0 à 1 */
  part: Record<keyof typeof PARTS, number>
}

/** Les conversations qui ont apporté du neuf, dans l'ordre : 50 fois la même chose ne fait pas avancer. */
export function freshTalks(talks: TalkDigest[]): Set<string> {
  const words = new Set<string>()
  const forms = new Map<string, number>()
  const out = new Set<string>()
  for (const t of [...talks].sort((a, b) => a.at - b.at)) {
    const news = (t.own ?? []).filter((w) => !words.has(w))
    const grows = (t.f ?? []).some((f) => (forms.get(f) ?? 0) < FORM_TALKS)
    if (news.length >= NEW_WORDS || grows) out.add(t.id)
    news.forEach((w) => words.add(w))
    for (const f of t.f ?? []) forms.set(f, (forms.get(f) ?? 0) + 1)
  }
  return out
}

/** Le texte d'une séance notée : la dernière conversation commencée avant sa fin (10 min de marge pour les coupures). */
const talkOf = (l: SessionLog, talks: TalkDigest[]) =>
  talks.filter((t) => t.at <= l.d && l.d - t.at < l.sec * 1000 + 600_000).sort((a, b) => b.at - a.at)[0]

/** null tant que ses conversations ne sont pas lues : mieux vaut aucun chiffre qu'un faux. */
export function oralLevel(state: AppState, items: Item[], sessions: SessionLog[], talks: TalkDigest[] | null, j: Jlpt): OralLevel | null {
  if (!talks || talks.some((t) => !t.f || !t.own) || (!talks.length && sessions.length)) return null
  const deck = items.filter((it) => it.kind === 'word' && it.lvl === j)
  const known = deck.filter((it) => { const c = state.cards[`${it.id}:r`]; return c && isKnown(c) }).length
  const ids = new Set(deck.map((it) => it.id))
  const said = new Set(talks.flatMap((t) => t.own!).filter((id) => ids.has(id))).size
  const forms = FORMS.filter((x) => x.j === j).map((form) => ({ form, n: talks.filter((t) => t.f!.includes(form.id)).length }))
  const formsDone = forms.reduce((n, x) => n + Math.min(x.n, FORM_TALKS) / FORM_TALKS, 0)
  // réussir une conversation en N4 prouve aussi qu'on s'en sort en N5
  const fresh = freshTalks(talks)
  const good = sessions.filter((l) => {
    const e = evOf(l)
    return e && e.n >= GOOD && JLPTS.indexOf(e.j) >= JLPTS.indexOf(j) && fresh.has(talkOf(l, talks)?.id ?? '')
  })
  const scenes = new Set(good.map((l) => l.scene)).size
  const part = {
    words: deck.length ? known / deck.length : 0,
    said: Math.min(1, said / FULL_SAID),
    forms: formsDone / forms.length,
    talks: Math.min(1, good.length / FULL_GOOD, scenes / FULL_SCENES),
  }
  // arrondi vers le bas : 100 % veut vraiment dire tout
  const pct = Math.floor(100 * (part.words * PARTS.words + part.said * PARTS.said + part.forms * PARTS.forms + part.talks * PARTS.talks) + 1e-6)
  return { j, pct, words: { known, total: deck.length }, said, forms, formsDone, talks: { good: good.length, scenes }, part }
}

export const acquired = (l: OralLevel | null) => !!l && l.pct >= ACQUIRED

/** La partie qui rapporterait le plus de points */
export function missing(l: OralLevel): keyof typeof PARTS {
  const left = (k: keyof typeof PARTS) => (1 - l.part[k]) * PARTS[k]
  return (Object.keys(PARTS) as Array<keyof typeof PARTS>).reduce((a, b) => (left(b) > left(a) ? b : a))
}

/** La prochaine tournure à essayer : celle qui est le plus près du but, sinon la première de la liste. */
export const nextForm = (l: OralLevel): Form | null => l.forms.filter((x) => x.n < FORM_TALKS).sort((a, b) => b.n - a.n)[0]?.form ?? null
