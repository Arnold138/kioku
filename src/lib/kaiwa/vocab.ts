// v1.36 — Kioku 会話 : tes mots, pour garder Sora à ton niveau.
// « Connu » = la règle habituelle de l'app (carte retenue : révision à 3 jours ou plus).
import type { AppState } from '../state'
import type { Item } from '../deck'
import { cardId } from '../deck'
import { isKnown } from '../scheduler'

const KANJI = /[\u4e00-\u9fff\u3400-\u4dbf々〆]+/g

export interface Vocab {
  /** mots connus, écrits comme dans l'app (kanji quand il y en a) */
  known: string[]
  /** 3 à 5 mots en cours d'apprentissage, à placer dans la conversation */
  targets: string[]
  /** suites de kanji présentes dans tes mots connus (pour le contrôle) */
  runs: Set<string>
}

const isWordish = (it: Item) => it.kind === 'word' || it.kind === 'custom'

export function buildVocab(state: AppState, items: Item[]): Vocab {
  const known: string[] = []
  const learning: Array<{ jp: string; t: number }> = []
  const runs = new Set<string>()
  for (const it of items) {
    if (!isWordish(it)) continue
    const c = state.cards[cardId(it.id, 'r')]
    if (!c) continue
    if (isKnown(c)) {
      known.push(it.jp)
      for (const r of it.jp.match(KANJI) ?? []) runs.add(r)
    } else if (c.s !== 'new') {
      learning.push({ jp: it.jp, t: c.t })
    }
  }
  // les mots en cours d'apprentissage comptent aussi comme « vus » pour le contrôle (Sora peut les placer)
  for (const l of learning) for (const r of l.jp.match(KANJI) ?? []) runs.add(r)
  const targets = learning.sort((a, b) => b.t - a.t).slice(0, 5).map((l) => l.jp)
  return { known, targets, runs }
}

/** Liste compacte pour le prompt : les mots séparés par 「、」. */
export const vocabLine = (v: Vocab) => v.known.join('、')

/**
 * Les mots en kanji d'une réplique que tu ne connais pas.
 * Une suite de kanji est « connue » si on peut la découper en morceaux qui apparaissent tous dans tes mots
 * (ex. 日本料理 = 日本 + 料理). Un kanji seul n'est accepté que s'il forme à lui seul un de tes mots (席, 駅…).
 * Les mots en kana et en katakana ne sont pas contrôlés (ils sont rarement le problème).
 */
export function unknownWords(text: string, runs: Set<string>): string[] {
  const singles = new Set([...runs].filter((r) => r.length === 1))
  const pieces = new Set<string>()
  for (const r of runs) {
    for (let i = 0; i < r.length; i++) for (let j = i + 2; j <= r.length; j++) pieces.add(r.slice(i, j))
  }
  const covered = (run: string): boolean => {
    const ok: boolean[] = new Array(run.length + 1).fill(false)
    ok[0] = true
    for (let i = 0; i < run.length; i++) {
      if (!ok[i]) continue
      if (singles.has(run[i]) || runs.has(run[i])) ok[i + 1] = true
      for (let j = i + 2; j <= run.length; j++) if (pieces.has(run.slice(i, j))) ok[j] = true
    }
    return ok[run.length]
  }
  const out: string[] = []
  for (const run of text.match(KANJI) ?? []) if (!covered(run) && !out.includes(run)) out.push(run)
  return out
}

/** Nombre de questions dans une réplique. v1.51 : une réaction (「えっ？」「ほんと？」) avant la vraie question n'en est pas une. */
export const questionCount = (text: string) => {
  const n = (t: string) => (t.match(/[？?]/g) ?? []).length
  return n(text.replace(/(^|[\s、。！!？?])(えっ|え|へえ|ほんとう?|本当|まじで?)(ですか)?[？?](?=.*[？?])/g, '$1'))
}

/** Longueur « parlée » d'une réplique japonaise (sans ponctuation ni espaces). */
export const jpLength = (text: string) => text.replace(/[\s、。！？!?「」『』…・〜ー,.]/g, '').length

/** Longueur maximale d'une réplique selon le palier (en caractères japonais). v1.47 : N5 = 20, N4 = 35, N3 = 60. */
export const MAX_LEN: Record<number, number> = { 1: 15, 2: 20, 3: 35, 4: 60, 5: 80 }

/** v1.51 : en discussion libre, une place pour une réaction avant la question (N5 : 30 au lieu de 20). */
export const maxLen = (level: number, chat = false) => (chat && level === 2 ? 30 : MAX_LEN[level] ?? 35)

export interface Check {
  ok: boolean
  unknown: string[]
  tooLong: boolean
  questions: number
}

/** Contrôle d'une réplique japonaise de Sora à un palier donné (mode Strict, et alertes du mode Fluide). */
export function checkReply(text: string, level: number, runs: Set<string>, allowNew: string[] = [], chat = false): Check {
  const unknown = unknownWords(text, runs).filter((w) => !allowNew.some((a) => a.includes(w) || w.includes(a)))
  const allowed = level >= 5 ? 1 : 0
  const tooLong = jpLength(text) > maxLen(level, chat)
  const questions = questionCount(text)
  return { ok: unknown.length <= allowed && !tooLong && questions <= 1, unknown, tooLong, questions }
}
