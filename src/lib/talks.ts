// v1.52 — Ce qu'il faut retenir de chaque conversation avec Sora pour le bilan : quand, combien de temps, quels mots il a dits.
// Lu dans les journaux (« kaiwa_logs ») à l'ouverture du bilan, puis gardé sur l'appareil : seuls les nouveaux sont téléchargés.
// Rien n'est ajouté à la progression : tout peut être relu à partir des journaux.
import type { Item } from './deck'
import { includesStandalone, stemOf } from './context'
import { hasKanji } from './aid'
import { supabaseClient } from './sync'
import { ownOf } from './kaiwa/forms'

export interface TalkDigest {
  id: string; at: number; sec: number; turns: number; words: string[]
  /** v1.61 : tournures sorties tout seul (absent = conversation lue par une version plus ancienne) */
  f?: string[]
  /** v1.61 : mots du deck dans ses phrases à lui, sans les idées lues ni les répétitions */
  own?: string[]
  /** v1.73 : ce qu'il faut pour le profil (profile.ts) */
  x?: TalkDetail
}

export interface TalkError { t: string; p: string; said: string; ok: string; why: string }
export interface TalkDetail {
  scene: string
  /** phrases dites en japonais, et répliques en français */
  jp: number; fr: number
  /** longueur de ses phrases à lui, en signes : la médiane et la plus longue */
  len: number; max: number
  errs: TalkError[]
  /** v1.77 : parmi elles, les petites fautes (absent = aucune, ou conversation plus ancienne) */
  light?: number
  /** combien de fois chaque particule est sortie dans ses phrases à lui */
  use: Record<string, number>
}

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
/** Les particules, seulement là où on est sûr que c'en est une : après un kanji, un katakana ou un pronom. */
const BEFORE = '(?<=[\\u4e00-\\u9fff\\u30a1-\\u30ffー]|[これそあ][れこ]|あなた|ぼく|わたし)'
const USES: Array<[string, RegExp]> = ([
  ['を', 'を'], ['が', '(?<![上下曲長])が(?!る|り|っ)'], ['は', 'は'], ['に', 'に(?!く)'], ['で', 'で(?!す|し[たょ])'],
  ['の', 'の'], ['と', 'と'], ['へ', 'へ'], ['から', 'から'], ['まで', 'まで'],
] as const).map(([p, re]) => [p, new RegExp(BEFORE + re, 'g')])

export const usesOf = (lines: string[]): Record<string, number> => {
  const text = lines.join('。')
  return Object.fromEntries(USES.map(([p, re]) => [p, (text.match(re) ?? []).length] as const).filter(([, n]) => n > 0))
}

/** Une ligne « ! type point : dit → juste (pourquoi) » du journal. null = correction abîmée, ou phrase juste (« naturel »). */
export function errorOf(line: string): TalkError | null {
  const m = /^! (\S+)(?: (.*?))? : (.*?) → (.*?)(?: \((.*?)\)?)?$/.exec(line)
  if (!m || m[1] === 'naturel') return null
  const ok = m[4].trim()
  if (!JP.test(ok) || /[_{}<>|]|[a-z]{12,}|[么吗们这]/i.test(ok)) return null
  return { t: m[1], p: (m[2] ?? '').trim(), said: m[3].trim(), ok, why: (m[5] ?? '').trim() }
}

const middle = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }

export function detail(txt: string, scene: string, own: string[]): TalkDetail {
  const lines = txt.split('\n')
  const said = lines.filter((l) => l.startsWith('A: ')).map((l) => l.slice(3))
  const jp = said.filter((l) => JP.test(l)).length
  const errs: TalkError[] = []
  // la même phrase corrigée deux fois compte une fois
  for (const l of lines) { const e = errorOf(l); if (e && !errs.some((x) => x.ok === e.ok || (e.why && x.why === e.why))) errs.push(e) }
  // sans point, la transcription colle parfois tout un tour : on ne garde pas ces longueurs-là
  const sizes = own.map((l) => l.replace(/[、。！？!?\s]/g, '').length).filter((n) => n > 0 && n <= 45)
  const light = Math.min(errs.length, Number(/^petites fautes : (\d+)$/m.exec(txt)?.[1] ?? 0))
  return { ...(light ? { light } : {}), scene, jp, fr: said.length - jp, len: middle(sizes), max: Math.max(0, ...sizes), errs, use: usesOf(own) }
}

/** Les phrases dites par Arnold (lignes « A: »), sans les espaces que la reconnaissance vocale ajoute. */
export const mineOf = (txt: string): string[] =>
  txt.split('\n').filter((l) => l.startsWith('A: ')).map((l) => l.slice(3).replace(/\s+/g, '')).filter((l) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(l))

const KATA = /^[\u30a1-\u30ff]+$/
const isKata = (c: string | undefined) => !!c && /[\u30a1-\u30ff]/.test(c)

/** Les mots du deck présents dans ces phrases, formes conjuguées comprises. Dans le doute (petit mot en kana), on ne compte pas. */
export function saidWords(lines: string[], items: Item[]): string[] {
  const text = lines.join('。')
  if (!text) return []
  const out: Array<{ id: string; at: number }> = []
  const seen = new Set<string>()
  for (const it of items) {
    if (it.kind !== 'word' || seen.has(it.jp)) continue
    let ok = false
    let needle = it.jp
    if (hasKanji(it.jp)) {
      needle = stemOf(it).jp
      ok = hasKanji(needle) && includesStandalone(text, needle)
    } else if (KATA.test(it.jp)) {
      for (let i = text.indexOf(needle); i >= 0 && !ok; i = text.indexOf(needle, i + 1)) ok = needle.length >= 2 && !isKata(text[i - 1]) && !isKata(text[i + needle.length])
    } else ok = needle.length >= 3 && text.includes(needle)
    if (ok) { seen.add(it.jp); out.push({ id: it.id, at: text.indexOf(needle) }) }
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.id)
}

export interface TalkRow { id: string; started_at: string; sec: number; txt: string; scene?: string }

export const digest = (r: TalkRow, items: Item[]): TalkDigest => {
  const mine = mineOf(r.txt)
  const own = ownOf(r.txt)
  return { id: r.id, at: Date.parse(r.started_at), sec: r.sec, turns: mine.length, words: saidWords(mine, items), f: own.forms, own: saidWords(own.lines, items), x: detail(r.txt, r.scene ?? '', own.lines) }
}

// ───────── Copie sur l'appareil ─────────
// IndexedDB et pas localStorage : celui-ci est réservé à la progression et à ses copies de sécurité.
const DB = 'kioku-bilan'
export function kv<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const t = db.transaction('kv', mode)
      const r = fn(t.objectStore('kv'))
      t.oncomplete = () => { db.close(); resolve(r.result) }
      t.onerror = t.onabort = () => { db.close(); reject(t.error) }
    }
  })
}

/** À augmenter quand la liste des tournures ou le détail change : toutes les conversations sont alors relues. */
const FORMS_V = 2
interface Saved { uid: string; talks: TalkDigest[]; fv?: number }
const empty = (): Saved => ({ uid: '', talks: [] })
const read = async (): Promise<Saved> => { try { return (await kv<Saved | undefined>('readonly', (s) => s.get('talks'))) ?? empty() } catch { return empty() } }

export const loadTalks = async (): Promise<TalkDigest[]> => (await read()).talks

const PAGE = 40
/** Télécharge les conversations nouvelles. Rend null s'il n'y a rien de plus à montrer (hors ligne, pas connecté, à jour). */
export async function refreshTalks(items: Item[]): Promise<TalkDigest[] | null> {
  const sb = supabaseClient()
  if (!sb) return null
  try {
    const { data: s } = await sb.auth.getSession()
    const uid = s.session?.user.id
    if (!uid) return null
    const saved = await read()
    const cur = saved.uid === uid && saved.fv === FORMS_V ? saved.talks : []
    const map = new Map(cur.map((t) => [t.id, t]))
    // les 2 derniers jours sont relus : une conversation peut être complétée ou arriver en retard d'un autre appareil
    const last = cur.reduce((n, t) => Math.max(n, t.at), 0)
    const from = new Date(Math.max(0, last - 2 * 86_400_000)).toISOString()
    for (let page = 0; ; page++) {
      const { data, error } = await sb.from('kaiwa_logs').select('id, started_at, sec, txt, scene').gte('started_at', from).order('started_at').range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) return null
      for (const r of (data ?? []) as TalkRow[]) map.set(r.id, digest(r, items))
      if ((data ?? []).length < PAGE) break
    }
    const talks = [...map.values()].sort((a, b) => a.at - b.at)
    await kv('readwrite', (st) => st.put({ uid, talks, fv: FORMS_V }, 'talks')).catch(() => {})
    return talks
  } catch {
    return null
  }
}
