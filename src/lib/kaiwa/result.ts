// v1.36 — Kioku 会話 : le bilan d'une séance, et les cartes créées à partir des erreurs.
import type { CustomCard } from '../deck'
import type { ErrorRec, Hint, Line, Snapshot } from './session'
import { keepTold } from './chat'
import { isChat, sceneById } from './scenes'
import { addError, addFact, addSuccess, endSession, precisePoint, type KaiwaMemory } from './memory'

export const MAX_CARDS = 5
/** Une séance compte comme « jouée » (répétition) si elle a duré au moins 3 minutes ou si la scène est allée au bout. */
export const countsAsRep = (s: Pick<Snapshot, 'elapsed' | 'sceneEnded' | 'mission'>) => s.sceneEnded || !!s.mission || s.elapsed >= 180

export interface NewCard {
  jp: string
  kana: string
  fr: string
  note: string
}

/** Des caractères qui n'existent qu'en chinois simplifié : Sora en a parfois mis dans une carte. */
const CHINESE = /[们这说吗时见对开关门车东语书话还让谁请谢觉应该过钱买卖错认识员图为岁动飞马鸟鱼长电]/

/** v1.72 : du vrai japonais, pas du chinois, du coréen ni surtout des lettres. Sinon, pas de carte. */
export function isJapanese(t: string): boolean {
  const ja = (t.match(/[぀-ヿ一-鿿々]/g) ?? []).length
  const latin = (t.match(/[A-Za-z]/g) ?? []).length
  return /[぀-ヿ]/.test(t) && ja >= latin && !CHINESE.test(t) && !/[가-힯ᄀ-ᇿ\uFFFD]/.test(t)
}
/** v1.72 : la lecture seulement si elle est vraiment en kana ; sinon rien, plutôt qu'une lecture fausse. */
const cleanKana = (t: string) => (/[぀-ヿ]/.test(t) && !/[A-Za-z一-鿿々가-힯]/.test(t) ? t.trim() : '')

const norm = (t: string) => t.replace(/[\s。、！？!?「」]/g, '')

/**
 * Les cartes à ajouter : d'abord les vraies erreurs, puis les versions plus naturelles ; une par phrase,
 * jamais une phrase déjà présente dans tes cartes perso ; 5 au maximum.
 */
export function errorsToCards(errors: ErrorRec[], custom: Record<string, CustomCard>): NewCard[] {
  const have = new Set(Object.values(custom).filter((c) => !c.del).map((c) => norm(c.jp)))
  const ordered = [...errors.filter((e) => e.type !== 'naturel'), ...errors.filter((e) => e.type === 'naturel')]
  const out: NewCard[] = []
  for (const e of ordered) {
    const jp = (e.type === 'naturel' ? e.natural || e.correct : e.correct).trim()
    if (!isJapanese(jp) || !e.fr || have.has(norm(jp))) continue
    have.add(norm(jp))
    const kana = cleanKana(e.type === 'naturel' ? '' : e.correct_kana || '')
    const said = e.said && norm(e.said) !== norm(jp) ? `Tu avais dit : ${e.said}. ` : ''
    const nat = e.type !== 'naturel' && e.natural && norm(e.natural) !== norm(jp) ? ` Plus naturel : ${e.natural}` : ''
    out.push({ jp, kana, fr: e.fr.trim(), note: `会話 · ${e.point ? `${e.point} · ` : ''}${said}${e.explain}${nat}`.trim() })
    if (out.length >= MAX_CARDS) break
  }
  return out
}

/** v1.77 : ce que coûte une petite faute : le quart d'une phrase fausse. */
export const SLIP_COST = 0.25
/** % de tes répliques sans erreur (les versions « plus naturelles » ne comptent pas comme des erreurs). */
export function accuracy(lines: Line[], errors: ErrorRec[]): number | null {
  const mine = lines.filter((l) => l.who === 'me' && l.text.trim()).length
  if (!mine) return null
  const bad = errors.filter((e) => e.type !== 'naturel').reduce((n, e) => n + (e.light ? SLIP_COST : 1), 0)
  return Math.max(0, Math.round(((mine - Math.min(bad, mine)) / mine) * 100))
}

/** Met à jour la mémoire du tuteur avec la séance. */
export function applyToMemory(m: KaiwaMemory, s: Snapshot, scene: string, mode: 'fluide' | 'strict', now: number): KaiwaMemory {
  let next = m
  const missed = new Set<string>()
  for (const e of s.errors) if (e.type !== 'naturel') { next = addError(next, e, now); missed.add(precisePoint(e)) }
  // v1.45.6 : une réussite au plus par point et par conversation, et seulement s'il ne s'est pas trompé dessus :
  // 3 conversations réussies d'affilée → le point est maîtrisé
  for (const p of new Set(s.successes.map((x) => precisePoint({ point: x })))) if (p && !missed.has(p)) next = addSuccess(next, p, now)
  for (const f of s.facts) next = addFact(next, f)
  const tk = isChat(sceneById(scene)?.kind ?? 'voyage') ? keepTold(s.lines, s.errors) : []
  const turns = s.lines.filter((l) => l.who === 'me').length
  return endSession(next, { d: now, scene, sec: s.elapsed, turns, errors: s.errors.filter((e) => e.type !== 'naturel').length, goals: s.goals.length, level: s.level, mode, j: s.jlpt, ...(tk.length ? { tk } : {}) }, countsAsRep(s))
}

/** v1.37 : une idée de phrase (là où il a bloqué) devient une carte perso. null si déjà dans ses cartes. */
export function hintToCard(h: Hint, custom: Record<string, CustomCard>): NewCard | null {
  const jp = (h.full || '').trim()
  if (!isJapanese(jp) || !h.fr) return null
  const have = new Set(Object.values(custom).filter((c) => !c.del).map((c) => norm(c.jp)))
  if (have.has(norm(jp))) return null
  return { jp, kana: cleanKana(h.kana || ''), fr: h.fr.trim(), note: `会話 · là où tu as bloqué${h.point ? ` · ${h.point}` : ''} · commence par 「${h.start.replace(/[…\.]+$/, '')}…」` }
}
