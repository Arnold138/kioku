import type { Item } from './deck'
import type { Rating } from './scheduler'
import { isKana, katakanaToHiragana, toRomaji } from './romaji'
import { canon } from './typing'

/**
 * v1.34 — Mode Exercice : construire des phrases justes.
 * Trois exercices, choisis au départ : phrase à trous, blocs à remettre dans l'ordre, ou écrire la phrase.
 * Les phrases du voyage passent d'abord, puis celles pour parler avec les gens, puis le reste.
 */
export type ExoKind = 'gap' | 'order' | 'write'

/** Points en plus : remettre les blocs dans l'ordre rapporte plus que les trous, écrire la phrase encore plus. */
export const EXO_XP: Record<ExoKind, number> = { gap: 1, order: 1.5, write: 2 }

const TRAVEL = ['Hôtel', 'Gare', 'Commander', 'Voyage', 'Demander', 'Courses', 'Achats', 'Nourriture',
  // v1.43
  'Aéroport', 'Transports', 'Visites', 'Onsen', 'Santé', 'Problèmes']
const TALK = ['Rencontre', 'Salutations', 'Présentation', 'Rendez-vous', 'Oral', 'Opinions', 'Sentiments']
/** 0 = voyage, 1 = parler avec les gens, 2 = le reste */
export function exoRank(it: Pick<Item, 'note'>): number {
  const t = it.note ?? ''
  return TRAVEL.includes(t) ? 0 : TALK.includes(t) ? 1 : 2
}

/** v1.44 — Les situations au choix du mode Exercice. `all` = tout le voyage, mélangé. */
export type Situation = 'all' | 'hotel' | 'resto' | 'gare' | 'chemin' | 'achats' | 'visites' | 'sante' | 'gens' | 'reste'
export const SITUATIONS: Array<{ id: Situation; label: string; themes: string[] }> = [
  { id: 'all', label: 'Tout le voyage', themes: [...TRAVEL, ...TALK] },
  { id: 'hotel', label: 'Hôtel', themes: ['Hôtel'] },
  { id: 'resto', label: 'Restaurant', themes: ['Commander', 'Nourriture'] },
  { id: 'gare', label: 'Gare et transports', themes: ['Gare', 'Transports', 'Aéroport'] },
  { id: 'chemin', label: 'Demander', themes: ['Demander'] },
  { id: 'achats', label: 'Courses et achats', themes: ['Courses', 'Achats'] },
  { id: 'visites', label: 'Visites et onsen', themes: ['Visites', 'Onsen'] },
  { id: 'sante', label: 'Santé et problèmes', themes: ['Santé', 'Problèmes'] },
  { id: 'gens', label: 'Rencontres', themes: TALK },
  { id: 'reste', label: 'Vie de tous les jours', themes: [] },
]
/** La phrase fait-elle partie de cette situation ? « Vie de tous les jours » prend tout ce qui n'est pas du voyage. */
export function inSituation(it: Pick<Item, 'note'>, sit: Situation = 'all'): boolean {
  if (sit === 'reste') return exoRank(it) === 2
  return SITUATIONS.find((s) => s.id === sit)!.themes.includes(it.note ?? '')
}

// ───────── Écrire la phrase ─────────

const PUNCT = /[\s。、．，！？!?…「」『』（）()・〜~"'’]/g
const PARTICLES = ['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'から', 'まで', 'より']

/** Distance d'édition (nombre de lettres à changer, ajouter ou enlever). */
export function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]
}

/** Les deux façons d'écrire la phrase en rōmaji : comme on la prononce (wa, e, o) et lettre à lettre (ha, he, wo). */
function romajiForms(kanaSpaced: string): string[] {
  const toks = kanaSpaced.trim().split(/\s+/)
  const said = canon(toks.map((t) => toRomaji(t === 'は' ? 'わ' : t === 'へ' ? 'え' : t)).join(''))
  const lit = canon(toks.map((t) => (t === 'は' ? 'ha' : t === 'へ' ? 'he' : toRomaji(t))).join(''))
  return [...new Set([said, lit])]
}

/** La même phrase avec une particule changée (pour dire « c'est la particule qui ne va pas »). */
function particleVariants(kanaSpaced: string): Array<{ kana: string; from: string; to: string }> {
  const toks = kanaSpaced.trim().split(/\s+/)
  const out: Array<{ kana: string; from: string; to: string }> = []
  toks.forEach((t, i) => {
    if (i === 0 || !PARTICLES.includes(t)) return
    for (const q of PARTICLES) {
      if (q === t) continue
      out.push({ kana: [...toks.slice(0, i), q, ...toks.slice(i + 1)].join(' '), from: t, to: q })
    }
  })
  return out
}

export interface WriteCheck {
  ok: boolean
  /** juste à une petite faute de frappe près */
  close: boolean
  /** la particule qui ne va pas : celle que tu as mise et celle qu'il fallait */
  particle?: { put: string; want: string }
  script: 'romaji' | 'japonais' | 'vide'
}

/**
 * Vérifie une phrase écrite : kana, kanji (comme dans l'app) ou rōmaji.
 * Une petite faute est tolérée (une lettre) sur une phrase assez longue, mais jamais sur une particule.
 */
export function checkWritten(it: Pick<Item, 'jp' | 'kana'>, raw: string): WriteCheck {
  const input = raw.trim()
  if (!input) return { ok: false, close: false, script: 'vide' }
  const latin = /^[A-Za-zāīūēōâîûêô\s'’\-.,!?]+$/.test(input)
  const script = latin ? 'romaji' : 'japonais'
  let typed: string
  let forms: string[]
  let variants: Array<{ form: string; from: string; to: string }>
  if (latin || isKana(input.replace(PUNCT, ''))) {
    // tout en rōmaji (« wa » ou « ha » pour は, « e » ou « he » pour へ…)
    typed = canon(latin ? input : toRomaji(katakanaToHiragana(input.replace(PUNCT, ''))))
    forms = romajiForms(it.kana)
    variants = particleVariants(it.kana).flatMap((v) => romajiForms(v.kana).map((form) => ({ form, from: v.from, to: v.to })))
  } else {
    // kanji : on compare avec la phrase telle qu'elle est écrite dans l'app
    typed = katakanaToHiragana(input.replace(PUNCT, ''))
    forms = [katakanaToHiragana(it.jp.replace(PUNCT, ''))]
    variants = []
  }
  if (forms.includes(typed)) return { ok: true, close: false, script }
  const wrongParticle = variants.find((v) => v.form === typed)
  if (wrongParticle) return { ok: false, close: false, script, particle: { put: wrongParticle.to, want: wrongParticle.from } }
  const best = Math.min(...forms.map((f) => editDistance(f, typed)))
  const tol = forms[0].length >= (latin || script === 'romaji' ? 12 : 6) ? 1 : 0
  if (best <= tol) return { ok: true, close: true, script }
  return { ok: false, close: false, script }
}

/** Note de la carte après l'écriture : du premier coup = Facile, petite faute = Bien, au 2e essai = Difficile, sinon Oublié. */
export function writeRating(firstTry: boolean, ok: boolean, close: boolean): Rating {
  if (!ok) return 1
  if (!firstTry) return 2
  return close ? 3 : 4
}
