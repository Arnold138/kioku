// v1.61 — Kioku 会話 : le pourcentage d'un niveau à l'oral. Avant, 5 bonnes conversations suffisaient pour 100 %.
// Maintenant : les mots du niveau qu'il connaît, les tournures qu'il sort tout seul, et ses bonnes conversations.
import type { Item } from '../deck'
import { isKnown } from '../scheduler'
import type { AppState } from '../state'
import type { TalkDigest } from '../talks'
import { evOf, GOOD } from './estimate'
import { FORMS, type Form } from './forms'
import { JLPTS, type Jlpt } from './level'
import type { SessionLog } from './memory'

/** La part de chaque partie dans le pourcentage */
export const PARTS = { words: 0.4, forms: 0.4, talks: 0.2 }
/** Une tournure est à lui quand il l'a sortie dans 2 conversations ; une seule fois compte pour moitié. */
export const FORM_TALKS = 2
/** Bonnes conversations (15/20) et thèmes différents pour remplir la troisième partie */
export const FULL_GOOD = 10
export const FULL_SCENES = 5
/** À partir de là, le niveau est acquis à l'oral et Sora propose le suivant. */
export const ACQUIRED = 80

export interface OralLevel {
  j: Jlpt
  pct: number
  words: { known: number; total: number }
  /** les tournures du niveau, avec le nombre de conversations où il l'a sortie */
  forms: Array<{ form: Form; n: number }>
  formsDone: number
  talks: { good: number; scenes: number }
  /** chaque partie, de 0 à 1 */
  part: Record<keyof typeof PARTS, number>
}

/** null tant que ses conversations ne sont pas lues : mieux vaut aucun chiffre qu'un faux. */
export function oralLevel(state: AppState, items: Item[], sessions: SessionLog[], talks: TalkDigest[] | null, j: Jlpt): OralLevel | null {
  if (!talks || talks.some((t) => !t.f) || (!talks.length && sessions.length)) return null
  const deck = items.filter((it) => it.kind === 'word' && it.lvl === j)
  const known = deck.filter((it) => { const c = state.cards[`${it.id}:r`]; return c && isKnown(c) }).length
  const forms = FORMS.filter((x) => x.j === j).map((form) => ({ form, n: talks.filter((t) => t.f!.includes(form.id)).length }))
  const formsDone = forms.reduce((n, x) => n + Math.min(x.n, FORM_TALKS) / FORM_TALKS, 0)
  // réussir une conversation en N4 prouve aussi qu'on s'en sort en N5
  const good = sessions.filter((l) => { const e = evOf(l); return e && e.n >= GOOD && JLPTS.indexOf(e.j) >= JLPTS.indexOf(j) })
  const scenes = new Set(good.map((l) => l.scene)).size
  const part = {
    words: deck.length ? known / deck.length : 0,
    forms: formsDone / forms.length,
    talks: Math.min(1, good.length / FULL_GOOD, scenes / FULL_SCENES),
  }
  // arrondi vers le bas : 100 % veut vraiment dire tout
  const pct = Math.floor(100 * (part.words * PARTS.words + part.forms * PARTS.forms + part.talks * PARTS.talks) + 1e-6)
  return { j, pct, words: { known, total: deck.length }, forms, formsDone, talks: { good: good.length, scenes }, part }
}

export const acquired = (l: OralLevel | null) => !!l && l.pct >= ACQUIRED

/** La partie qui rapporterait le plus de points */
export function missing(l: OralLevel): keyof typeof PARTS {
  const left = (k: keyof typeof PARTS) => (1 - l.part[k]) * PARTS[k]
  return (Object.keys(PARTS) as Array<keyof typeof PARTS>).reduce((a, b) => (left(b) > left(a) ? b : a))
}

/** La prochaine tournure à essayer : une déjà sortie une fois, sinon la première de la liste. */
export const nextForm = (l: OralLevel): Form | null => (l.forms.find((x) => x.n === 1) ?? l.forms.find((x) => x.n === 0))?.form ?? null
