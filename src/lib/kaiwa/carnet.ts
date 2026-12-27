// v1.55 — Kioku 会話 : le carnet de Sora. Une page par discussion : ce qu'il a appris sur Arnold, ce qu'Arnold a raconté ce jour-là,
// et ce que Sora a raconté de sa vie à lui. Rempli par la relecture de fin (aucune demande de plus à Google), relu avant l'appel suivant.
// Rangé dans la table Supabase « kaiwa_carnet », à part de la progression ; une copie reste sur l'appareil.
import { supabaseClient } from '../sync'
import { kv } from '../talks'
import { call } from './api'
import { ALL_SCENES, isChat } from './scenes'

export interface Page {
  /** le même identifiant que la conversation dans kaiwa_logs : une page réécrite ne fait jamais de doublon */
  id: string
  /** fin de la discussion (ms) */
  at: number
  scene: string
  vie: string[]
  jour: string[]
  sora: string[]
  /** dernière écriture (ms) */
  t: number
  /** pas encore envoyée */
  p?: 1
}
export type Kind = 'vie' | 'jour' | 'sora'

const DAY = 86400_000
/** pages gardées sur l'appareil et relues : un peu plus de 6 mois */
export const KEEP_DAYS = 200
const MAX: Record<Kind, number> = { vie: 5, jour: 7, sora: 3 }

const list = (x: unknown, max: number): string[] =>
  (Array.isArray(x) ? x : []).filter((s): s is string => typeof s === 'string').map((s) => s.replace(/\s+/g, ' ').trim().slice(0, 140)).filter(Boolean).slice(0, max)

/** La réponse de la relecture, vérifiée. null si elle ne contient pas de carnet (fonction pas à jour, réponse coupée). */
export function toPage(raw: unknown, id: string, at: number, scene: string, now = Date.now()): Page | null {
  const c = (raw as { carnet?: Record<string, unknown> } | null)?.carnet
  if (!c || typeof c !== 'object') return null
  return { id, at, scene, vie: list(c.vie, MAX.vie), jour: list(c.jour, MAX.jour), sora: list(c.sora, MAX.sora), t: now, p: 1 }
}

/** Deux versions d'une même page : la plus récente gagne. */
export function mergePages(a: Page[], b: Page[]): Page[] {
  const m = new Map(a.map((x) => [x.id, x]))
  for (const x of b) { const cur = m.get(x.id); if (!cur || x.t > cur.t || (x.t === cur.t && cur.p && !x.p)) m.set(x.id, x) }
  return [...m.values()].sort((x, y) => x.at - y.at)
}

const same = (t: string) => t.toLowerCase().replace(/[\s.,;:!?'’«»-]/g, '')
/** Ce qu'il sait de lui, sans doublon, du plus ancien au plus récent. */
export function livesOf(pages: Page[]): Array<{ text: string; page: Page }> {
  const m = new Map<string, { text: string; page: Page }>()
  for (const page of pages) for (const text of page.vie) if (!m.has(same(text))) m.set(same(text), { text, page })
  return [...m.values()]
}

/** Le jour d'une page. Une discussion à 1 h du matin parle encore de la veille. */
const dayKey = (at: number) => { const d = new Date(at - 4 * 3600_000); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() }
export const daysAgo = (at: number, now: number) => Math.round((dayKey(now) - dayKey(at)) / DAY)
const agoText = (n: number) => (n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : `il y a ${n} jours`)
export const dayName = (at: number) => new Date(dayKey(at)).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

export interface Day { at: number; pages: Page[] }
/** Les pages rangées par jour, le plus récent en premier. */
export function daysOf(pages: Page[]): Day[] {
  const m = new Map<number, Day>()
  for (const p of pages) { const k = dayKey(p.at); const d = m.get(k) ?? { at: p.at, pages: [] }; d.pages.push(p); m.set(k, d) }
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([, d]) => d)
}

const MAX_CHARS = 19_000
/** au-delà, un souvenir par semaine et plus par jour */
const DAILY = 62

/** Les faits durables à relire. S'il y en a trop, on garde les plus anciens (qui il est) et les plus récents. */
export function knownOf(pages: Page[]): string[] {
  const l = livesOf(pages).map((x) => x.text)
  return l.length <= 120 ? l : [...l.slice(0, 40), ...l.slice(-80)]
}

const short = (t: string) => (t.length > 90 ? `${t.slice(0, 89).trimEnd()}…` : t)
/** Les vieux jours, condensés par semaine du calendrier : le choix ne dépend pas de la date du jour, donc Sora garde toujours les mêmes souvenirs. */
function weeksOf(days: Array<{ at: number; said: string[] }>, now: number): string[] {
  const m = new Map<number, string[]>()
  for (const d of days) {
    const k = new Date(dayKey(d.at))
    k.setDate(k.getDate() - ((k.getDay() + 6) % 7))
    m.set(k.getTime(), [d.said[0], ...(m.get(k.getTime()) ?? [])])
  }
  return [...m.entries()].map(([k, said]) => `  - semaine du ${new Date(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} (il y a ${Math.round((dayKey(now) - k) / (7 * DAY))} semaines) : ${[...new Set(said)].slice(0, 3).map(short).join(' ; ')}`)
}
/** choses gardées par jour : cette semaine, la semaine d'avant, ce mois-ci, avant. Si ça ne tient pas, on raccourcit d'abord les jours récents. */
const PER_DAY = [[8, 4, 2, 1], [5, 3, 1, 1], [3, 2, 1, 1], [2, 1, 1, 1]]
/** Ce que Sora relit avant l'appel. Les jours récents en détail, les anciens en une ligne : 2 mois jour par jour, puis 6 mois semaine par semaine. */
export function carnetLine(pages: Page[], now: number): string {
  if (!pages.length) return ''
  const vie = knownOf(pages)
  const all = daysOf(pages).map((d) => ({ at: d.at, n: daysAgo(d.at, now), said: [...new Set(d.pages.flatMap((p) => p.jour))] })).filter((d) => d.said.length && d.n <= KEEP_DAYS)
  const days = all.filter((d) => d.n <= DAILY)
  const weeks = weeksOf(all.filter((d) => d.n > DAILY), now)
  const rowsFor = ([week, two, month, old]: number[]) => days.map((d) => `  - ${dayName(d.at)} (${agoText(d.n)}) : ${d.said.slice(0, d.n <= 7 ? week : d.n <= 14 ? two : d.n <= 30 ? month : old).join(' ; ')}`).concat(weeks)
  const size = (l: string[]) => l.reduce((a, x) => a + x.length + 1, 0)
  const rows = PER_DAY.map(rowsFor).find((l) => size(l) <= MAX_CHARS) ?? rowsFor(PER_DAY[3])
  while (size(rows) > MAX_CHARS) rows.pop()
  const sora = [...new Set(pages.flatMap((p) => p.sora))].slice(-15)
  return [
    vie.length ? `- **Ton carnet sur Arnold**, ce que tu sais de sa vie (si deux choses se contredisent, la dernière est la bonne) : ${vie.join(' ; ')}` : '',
    rows.length ? `- **Ton carnet, jour par jour**, ce qu'il t'a raconté :\n${rows.join('\n')}` : '',
    sora.length ? `- Ce que tu lui as déjà raconté de toi (ne le raconte pas comme si c'était nouveau) : ${sora.join(' ; ')}` : '',
    vie.length || rows.length ? '- **Tu es un ami, tu te souviens.** Une ou deux fois par appel, fais un lien avec le carnet : la suite d\'une chose qu\'il a racontée, une comparaison avec un autre jour. Ne redemande jamais ce que le carnet dit déjà. Ne récite pas le carnet et ne dis pas que tu en as un. N\'invente aucun souvenir : si tu n\'es pas sûr, demande.' : '',
  ].filter(Boolean).join('\n') + '\n'
}

/** Pour l'ouverture de l'appel : une chose récente, et une plus ancienne. */
export function newsFrom(pages: Page[], now: number, seed: number): string[] {
  const days = daysOf(pages).map((d) => ({ n: daysAgo(d.at, now), said: d.pages.flatMap((p) => p.jour) })).filter((d) => d.said.length)
  const pick = (d: (typeof days)[number]) => `« ${d.said[Math.abs(seed) % d.said.length]} » (${agoText(d.n)})`
  const old = days.slice(1).filter((d) => d.n >= 3 && d.n <= 30)
  return [...days.slice(0, 1).map(pick), ...(old.length ? [pick(old[Math.abs(seed) % old.length])] : [])]
}

// ───────── La copie sur l'appareil ─────────
interface Saved { uid: string; pages: Page[] }
let mem: Saved | null = null
const read = async (): Promise<Saved> => {
  if (mem) return mem
  try { mem = (await kv<Saved | undefined>('readonly', (s) => s.get('carnet'))) ?? { uid: '', pages: [] } } catch { mem = { uid: '', pages: [] } }
  return mem
}
const write = async (s: Saved) => {
  mem = { uid: s.uid, pages: s.pages.filter((p) => p.p || p.at > Date.now() - KEEP_DAYS * DAY) }
  await kv('readwrite', (st) => st.put(mem, 'carnet')).catch(() => {})
}
// une écriture après l'autre : une page qui arrive pendant la synchronisation n'est jamais perdue
let line: Promise<unknown> = Promise.resolve()
const inTurn = <T,>(f: () => Promise<T>): Promise<T> => { const p = line.then(f, f); line = p.catch(() => {}); return p }

export const loadCarnet = async (): Promise<Page[]> => (await read()).pages

/** Range une page sur l'appareil, puis l'envoie. */
export async function savePage(p: Page): Promise<Page[]> {
  await inTurn(async () => { const s = await read(); await write({ ...s, pages: mergePages(s.pages, [{ ...p, p: 1 }]) }) })
  return syncCarnet()
}

/** Efface une ligne partout où elle est écrite. */
export async function forget(kind: Kind, text: string, page?: string): Promise<Page[]> {
  await inTurn(async () => {
    const s = await read()
    const k = same(text)
    await write({ ...s, pages: s.pages.map((p) => (!(page && p.id !== page) && p[kind].some((x) => same(x) === k) ? { ...p, [kind]: p[kind].filter((x) => same(x) !== k), t: Math.max(Date.now(), p.t + 1), p: 1 as const } : p)) })
  })
  return syncCarnet()
}

interface Row { id: string; at: string; scene: string; notes: Partial<Record<Kind, unknown>> | null; t: number }
const fromRow = (r: Row): Page => ({ id: r.id, at: Date.parse(r.at), scene: r.scene, vie: list(r.notes?.vie, MAX.vie), jour: list(r.notes?.jour, MAX.jour), sora: list(r.notes?.sora, MAX.sora), t: Number(r.t) || 0 })

/** Envoie ce qui attend et reprend ce qui vient des autres appareils. Hors ligne : rend la copie de l'appareil. */
export const syncCarnet = (): Promise<Page[]> => inTurn(async () => {
  const s = await read()
  const sb = supabaseClient()
  if (!sb) return s.pages
  try {
    const { data } = await sb.auth.getSession()
    const uid = data.session?.user.id
    if (!uid) return s.pages
    const mine = s.uid && s.uid !== uid ? [] : s.pages
    // on lit d'abord : une page effacée sur un autre appareil est plus récente, elle gagne
    const got = await sb.from('kaiwa_carnet').select('id, at, scene, notes, t').gte('at', new Date(Date.now() - KEEP_DAYS * DAY).toISOString()).order('at', { ascending: false }).limit(1000)
    if (got.error) return s.pages
    let pages = mergePages(mine, ((got.data ?? []) as Row[]).map(fromRow))
    for (const p of pages.filter((x) => x.p)) {
      const { error } = await sb.from('kaiwa_carnet').upsert({ id: p.id, user_id: uid, at: new Date(p.at).toISOString(), scene: p.scene, notes: { vie: p.vie, jour: p.jour, sora: p.sora }, t: p.t })
      if (!error) pages = pages.map((x) => { if (x !== p) return x; const { p: _sent, ...rest } = x; return rest })
    }
    await write({ uid, pages })
    return pages
  } catch {
    return s.pages
  }
})

// ───────── Le rattrapage ─────────
/** Le texte d'une conversation gardée dans kaiwa_logs, remis en répliques. */
export const linesOf = (txt: string): Array<{ role: 'model' | 'user'; text: string }> =>
  txt.split('\n').flatMap((l) => { const m = /^(S|S\(fr\)|A): (.+)$/.exec(l); return m ? [{ role: m[1] === 'A' ? 'user' as const : 'model' as const, text: m[2].slice(0, 300) }] : [] }).slice(-240)

/** Ce que la relecture doit savoir pour remplir une page. */
export const askFor = (pages: Page[], at: number) => ({ day: dayName(at), known: knownOf(pages) })

/**
 * Une discussion sans page (app fermée d'un coup, réseau coupé, quota atteint) est relue à partir de son texte.
 * Deux au plus par ouverture, pour ménager le quota gratuit. `busy` : celles dont la note est déjà en attente.
 */
export async function catchUp(busy: string[], ask: (b: Record<string, unknown>) => Promise<unknown> = (b) => call('evaluate', b)): Promise<Page[] | null> {
  const sb = supabaseClient()
  if (!sb) return null
  try {
    const { data: s } = await sb.auth.getSession()
    if (!s.session) return null
    const have = new Set([...(await loadCarnet()).map((p) => p.id), ...busy])
    const chats = ALL_SCENES.filter((x) => isChat(x.kind)).map((x) => x.id)
    const { data } = await sb.from('kaiwa_logs').select('id').in('scene', chats)
      .gte('started_at', new Date(Date.now() - 60 * DAY).toISOString()).lte('created_at', new Date(Date.now() - 20 * 60_000).toISOString())
      .gte('sec', 20).order('started_at', { ascending: false }).limit(500)
    const miss = ((data ?? []) as Array<{ id: string }>).filter((r) => !have.has(r.id)).slice(0, 2)
    let out: Page[] | null = null
    for (const { id } of miss) {
      const { data: r } = await sb.from('kaiwa_logs').select('started_at, scene, sec, txt').eq('id', id).maybeSingle()
      if (!r) continue
      const at = Date.parse(r.started_at) + (Number(r.sec) || 0) * 1000
      const page = toPage(await ask({ lines: linesOf(r.txt), scene: 'Discussion', carnet: askFor(await loadCarnet(), at) }), id, at, r.scene)
      if (page) out = await savePage(page)
    }
    return out
  } catch {
    return null
  }
}
