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
    if (!jp || !e.fr || have.has(norm(jp))) continue
    have.add(norm(jp))
    const kana = (e.type === 'naturel' ? '' : e.correct_kana || '').trim()
    const said = e.said && norm(e.said) !== norm(jp) ? `Tu avais dit : ${e.said}. ` : ''
    const nat = e.type !== 'naturel' && e.natural && norm(e.natural) !== norm(jp) ? ` Plus naturel : ${e.natural}` : ''
    out.push({ jp, kana, fr: e.fr.trim(), note: `会話 · ${e.point ? `${e.point} · ` : ''}${said}${e.explain}${nat}`.trim() })
    if (out.length >= MAX_CARDS) break
  }
  return out
}

/** % de tes répliques sans erreur (les versions « plus naturelles » ne comptent pas comme des erreurs). */
export function accuracy(lines: Line[], errors: ErrorRec[]): number | null {
  const mine = lines.filter((l) => l.who === 'me' && l.text.trim()).length
  if (!mine) return null
  const bad = errors.filter((e) => e.type !== 'naturel').length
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
  if (!jp || !h.fr) return null
  const have = new Set(Object.values(custom).filter((c) => !c.del).map((c) => norm(c.jp)))
  if (have.has(norm(jp))) return null
  return { jp, kana: (h.kana || '').trim(), fr: h.fr.trim(), note: `会話 · là où tu as bloqué${h.point ? ` · ${h.point}` : ''} · commence par 「${h.start.replace(/[…\.]+$/, '')}…」` }
}
