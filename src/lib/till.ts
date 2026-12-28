// v1.60 — « À la caisse » : reconnaître à l'oreille un prix, une heure, une date ou un quai, et le taper à temps.
// Les phrases (src/data/caisse.json) et leurs sons viennent de scripts/voix/caisse.py. Aucune demande à Google.
import raw from '../data/caisse.json'

export type TillKind = 'prix' | 'heure' | 'date' | 'quai'
export type TillPick = TillKind | 'tout'
export type TillLevel = 1 | 2 | 3
export interface TillQ { k: TillKind; lvl: TillLevel; /** ce qu'il faut taper, voir caisse.py */ a: string; jp: string; kana: string }

export const TILL: TillQ[] = (raw as Array<[string, number, string, string, string]>).map(([k, lvl, a, jp, kana]) => ({ k: k as TillKind, lvl: lvl as TillLevel, a, jp, kana }))
export const TILL_KINDS: Array<{ id: TillPick; label: string }> = [
  { id: 'tout', label: 'Tout' }, { id: 'prix', label: 'Prix' }, { id: 'heure', label: 'Heures' }, { id: 'date', label: 'Dates' }, { id: 'quai', label: 'Quais' },
]
export const TILL_N = 10
/** temps pour taper, en ms, une fois la phrase finie */
export const TILL_MS = 10_000
export const TILL_XP = 2
/** ce qui arrive en montant de niveau */
export const TILL_NEXT: Record<TillKind, [string, string]> = {
  prix: ['les prix à 4 chiffres', 'les prix à 5 chiffres'],
  heure: ['les heures avec les minutes', 'les heures de train, à la minute près'],
  date: ['les dates jusqu\'à la fin du mois', 'les dates dans une phrase'],
  quai: ['les quais jusqu\'à 23', 'l\'heure et le quai ensemble'],
}

export const digitsOf = (q: Pick<TillQ, 'a'>) => q.a.replace(/\D/g, '')

/** L'écran de la caisse : les chiffres tapés, puis des cases vides. `fix` = un signe déjà écrit (円, :, 月…). */
export interface Cell { c: string; fix?: boolean; empty?: boolean }
export function cells(q: Pick<TillQ, 'k' | 'a'>, typed: string): Cell[] {
  let i = 0
  const put = (s: string): Cell[] => [...s].map((ch) => (/\d/.test(ch) ? (i < typed.length ? { c: typed[i++] } : (i++, { c: '_', empty: true })) : { c: ch, fix: true }))
  const fix = (s: string): Cell => ({ c: s, fix: true })
  if (q.k === 'prix') return [...put(q.a.replace(/\B(?=(\d{3})+$)/g, '\u202f')), fix('円')]
  if (q.k === 'heure') return put(q.a)
  if (q.k === 'date') { const [m, d] = q.a.split('/'); return [...put(m), fix('月'), ...put(d), fix('日')] }
  const [t, n] = q.a.includes('|') ? q.a.split('|') : ['', q.a]
  return [...put(t), ...(t ? [fix('\u2003')] : []), ...put(n), fix('番線')]
}
export const answerText = (q: Pick<TillQ, 'k' | 'a'>) => cells(q, digitsOf(q)).map((c) => c.c).join('')

// ───────── Niveau par genre, rangé dans `ach` (synchronisé, fusion par union) ─────────
// `ca:<genre>:<ms>` = niveau × 10000 + bonnes réponses × 100 + questions
const PASS_N = 10
const PASS = 0.8
export const tillKey = (k: TillKind, t: number) => `ca:${k}:${t}`
export const tillValue = (lvl: number, ok: number, n: number) => lvl * 10_000 + ok * 100 + n

/** On monte quand au moins 8 réponses sur 10 sont justes sur les dernières au niveau en cours. On ne redescend pas. */
export function tillLevels(ach: Record<string, number>): Record<TillKind, TillLevel> {
  const rounds: Record<TillKind, Array<[number, number]>> = { prix: [], heure: [], date: [], quai: [] }
  for (const [key, v] of Object.entries(ach)) {
    const m = /^ca:(prix|heure|date|quai):(\d+)$/.exec(key)
    if (m && Number.isFinite(v)) rounds[m[1] as TillKind].push([Number(m[2]), v])
  }
  const level = (list: Array<[number, number]>): TillLevel => {
    let lvl = 1
    let now: Array<[number, number]> = []
    for (const [, v] of list.sort((a, b) => a[0] - b[0])) {
      if (lvl === 3) break
      if (Math.floor(v / 10_000) !== lvl) continue
      now.push([Math.floor(v / 100) % 100, v % 100])
      let ok = 0, n = 0
      for (let i = now.length - 1; i >= 0 && n < PASS_N; i--) { ok += now[i][0]; n += now[i][1] }
      if (n >= PASS_N && ok / n >= PASS) { lvl++; now = [] }
    }
    return lvl as TillLevel
  }
  return { prix: level(rounds.prix), heure: level(rounds.heure), date: level(rounds.date), quai: level(rounds.quai) }
}

/** `n` questions différentes, au niveau de chacun ; « Tout » mélange les quatre genres à parts égales. */
export function draw(pick: TillPick, levels: Record<TillKind, TillLevel>, n: number, rnd: () => number = Math.random): TillQ[] {
  const mix = <T,>(l: T[]): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  const of = (k: TillKind) => mix(TILL.filter((q) => q.k === k && q.lvl === levels[k]))
  if (pick !== 'tout') return of(pick).slice(0, n)
  const piles = mix((['prix', 'heure', 'date', 'quai'] as TillKind[]).map(of))
  const out: TillQ[] = []
  for (let i = 0; out.length < n && piles.some((p) => p.length); i++) { const q = piles[i % 4].pop(); if (q) out.push(q) }
  return mix(out)
}

export interface TillAnswer { k: TillKind; lvl: TillLevel; ok: boolean }
/** Une partie finie, une ligne par genre joué. */
export function tillEntries(answers: TillAnswer[], now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const k of ['prix', 'heure', 'date', 'quai'] as TillKind[]) {
    const mine = answers.filter((a) => a.k === k)
    if (mine.length) out[tillKey(k, now)] = tillValue(mine[0].lvl, mine.filter((a) => a.ok).length, mine.length)
  }
  return out
}
