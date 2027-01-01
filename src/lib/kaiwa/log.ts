// v1.45.5 — Kioku 会話 : le journal des conversations. Chaque séance est gardée en texte compact (quelques Ko)
// dans la table Supabase « kaiwa_logs », pour améliorer Sora à partir des vraies conversations.
// Rien n'est envoyé pendant la conversation : tout part à la fin, en arrière-plan. Hors ligne, le texte attend sur le téléphone.
import { supabaseClient } from '../sync'
import { getSlow, getTally } from './tally'
import { aidOf } from './oral'
import type { Snapshot } from './session'

export interface LogCtx {
  id: string
  /** début de la séance (ms) */
  at: number
  scene: string
  title: string
  rep: number
  mode: 'fluide' | 'strict'
  version: string
  /** v1.63 : trajet en voiture */
  car?: boolean
  /** v1.75 : conversation écrite, par messages */
  msg?: boolean
}

export interface LogRow {
  id: string
  started_at: string
  scene: string
  sec: number
  txt: string
}

const LS = 'kioku:kaiwa:logs'
/** conversations en attente d'envoi : les plus récentes seulement, pour ne pas remplir le téléphone */
const MAX_QUEUE = 8
const MAX_TXT = 40_000

const one = (t: string) => t.replace(/\s+/g, ' ').trim()

export function newLogId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** La séance en texte : une ligne par réplique (S = Sora, A = Arnold), puis fautes, idées montrées et temps de réponse. */
export function toLogText(c: LogCtx, s: Snapshot): string {
  const mine = s.lines.filter((l) => l.who === 'me' && l.text.trim()).length
  const out = [`# ${c.title} · répétition ${c.rep} · ${c.msg ? 'Messages' : c.mode === 'fluide' ? 'Direct' : 'Pas à pas'} · palier ${s.level} · ${s.elapsed} s · ${mine} répliques · v${c.version}`]
  if (s.waits?.length) {
    const w = [...s.waits].sort((a, b) => a - b)
    const sec = (ms: number) => (ms / 1000).toFixed(1)
    out.push(`attente de Sora : médiane ${sec(w[Math.floor(w.length / 2)])} s, max ${sec(w[w.length - 1])} s (${w.length} mesures)`)
  }
  if (s.checks?.length) {
    const ok = s.checks.filter((x) => x >= 0).sort((a, b) => a - b)
    out.push(`correcteur : ${ok.length ? `médiane ${(ok[Math.floor(ok.length / 2)] / 1000).toFixed(1)} s · ` : ''}${s.checks.length - ok.length} sans réponse sur ${s.checks.length}${s.deaf || s.reheard ? ` · rien entendu : ${s.deaf ?? 0} · rattrapés à la réécoute : ${s.reheard ?? 0}` : ''}`)
  }
  if (s.micro) out.push(`micro : bruit ${(s.micro.floor * 1000).toFixed(1)} · voix ${(s.micro.voice * 1000).toFixed(1)} (pour mille) · gain ×${s.micro.gain.toFixed(1)}`)
  if (s.settled) out.push(`particules réécoutées : ${s.settled.n} · fautes confirmées : ${s.settled.ok}`)
  const calls = Object.entries(getTally())
  if (calls.length) {
    const sum = (i: 0 | 1) => calls.reduce((a, [, n]) => a + n[i], 0)
    out.push(`demandes à Google : ${sum(0)}, dont ${sum(1)} ratées (${calls.map(([k, n]) => `${k} ${n[0]}`).join(', ')})`)
    out.push(`demandes de plus de 8 s : ${getSlow().n} · la plus longue : ${(getSlow().max / 1000).toFixed(1)} s`)
  }
  if (s.said) out.push(`niveau ${s.jlpt} · vitesse ${s.speed} · répliques trop longues : ${s.said.long} sur ${s.said.n}${s.eased ? ` · « Plus simple » : ${s.eased}` : ''}`)
  if (s.pauses) out.push(`pauses demandées par l'app : ${s.pauses}`)
  if (s.slips) out.push(`petites fautes dites en passant : ${s.slips}`)
  const light = s.errors.filter((e) => e.light).length
  if (light) out.push(`petites fautes : ${light}`)
  if (s.saved) out.push(`explications coupées puis reprises : ${s.saved}`)
  if (s.asked || s.doubts) out.push(`questions en français : ${s.asked ?? 0} · reprises car Sora répondait en japonais : ${s.askedJa ?? 0} · corrections écartées (mal entendues ou trop tard) : ${s.doubts ?? 0}`)
  if (s.model) out.push(`modèle : ${s.model} · outils appelés : ${s.tools ?? 0} · répliques redites : ${s.twice ?? 0} · tours vides relancés : ${s.empties ?? 0} · échos de Sora écartés : ${s.echoes ?? 0} · réflexions à voix haute coupées : ${s.aloud ?? 0}`)
  if (c.car) out.push(`mode voiture · pas bien entendu : ${s.unheard ?? 0} · phrases dites sans réseau : ${s.takes ?? 0}`)
  const aid = aidOf(s.lines)
  if (aid.c) out.push(`phrases reprises des idées : ${aid.c} sur ${aid.t}`)
  if (s.digs) out.push(`relances soufflées à Sora : ${s.digs}`)
  for (const l of s.lines) if (l.text.trim()) out.push(`${l.who === 'sora' ? (l.lang === 'fr' ? 'S(fr)' : 'S') : 'A'}: ${one(l.text)}`)
  for (const e of s.errors) out.push(`! ${one(`${e.type} ${e.point}`)} : ${one(e.said)} → ${one(e.correct)}${e.explain ? ` (${one(e.explain)})` : ''}`)
  for (const u of s.undone ?? []) out.push(`faute retirée, ${one(u)}`)
  const hints = [...new Set((s.allHints ?? []).map((h) => one(h.full)))]
  if (hints.length) out.push(`idées montrées : ${hints.join(' / ')}`)
  if (s.goals.length) out.push(`objectifs atteints : ${s.goals.join(', ')}${s.mission ? ' · mission réussie' : ''}`)
  if (s.repeats) out.push(`questions déjà répondues reposées par Sora : ${s.repeats}`)
  if (s.summary) out.push(`résumé : ${one(s.summary)}`)
  if (s.swaps?.length) out.push(`connexions reprises : ${s.swaps.map(one).join(' / ')}`)
  if (s.why) out.push(`fin : ${s.why}`)
  if (s.cuts?.length) out.push(`coupures réseau : ${s.cuts.map(one).join(' / ')}`)
  if (s.error) out.push(`coupure : ${one(s.error)}`)
  return out.join('\n').slice(0, MAX_TXT)
}

export function readQueue(): LogRow[] {
  try {
    const q = JSON.parse(localStorage.getItem(LS) ?? '[]')
    return Array.isArray(q) ? q.filter((r) => r && typeof r.id === 'string' && typeof r.txt === 'string') : []
  } catch {
    return []
  }
}

function writeQueue(q: LogRow[]) {
  try {
    if (q.length) localStorage.setItem(LS, JSON.stringify(q.slice(-MAX_QUEUE)))
    else localStorage.removeItem(LS)
  } catch { /* navigation privée ou téléphone plein : tant pis pour ce journal, jamais pour la progression */ }
}

/** Range la séance sur le téléphone (remplace le brouillon de la même séance). Rien si Arnold n'a rien dit. */
export function keepLog(c: LogCtx, s: Snapshot): boolean {
  // v1.63 : en voiture, une séance où il n'a pas été entendu est justement celle qu'il faut pouvoir relire
  if (!s.lines.some((l) => l.who === 'me' && l.text.trim()) && !(c.car && (s.unheard || s.takes))) return false
  const row: LogRow = { id: c.id, started_at: new Date(c.at).toISOString(), scene: c.scene, sec: s.elapsed, txt: toLogText(c, s) }
  writeQueue([...readQueue().filter((r) => r.id !== c.id), row])
  return true
}

let flushing: Promise<void> | null = null
/** Envoie les conversations en attente. Ne lève jamais d'erreur : ce qui échoue repartira la prochaine fois. */
export function flushLogs(): Promise<void> {
  flushing ??= send().catch(() => {}).finally(() => { flushing = null })
  return flushing
}

async function send() {
  const q = readQueue()
  const sb = q.length ? supabaseClient() : null
  if (!sb) return
  const { data } = await sb.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) return
  for (const r of q) {
    // même identifiant = même séance : un renvoi ne crée jamais de doublon
    const { error } = await sb.from('kaiwa_logs').upsert({ ...r, user_id: uid })
    // on ne retire que la version envoyée (la séance a pu être complétée entre-temps)
    if (!error) writeQueue(readQueue().filter((x) => x.id !== r.id || x.txt !== r.txt))
  }
}
