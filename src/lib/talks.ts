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

export interface TalkRow { id: string; started_at: string; sec: number; txt: string }

export const digest = (r: TalkRow, items: Item[]): TalkDigest => {
  const mine = mineOf(r.txt)
  const own = ownOf(r.txt)
  return { id: r.id, at: Date.parse(r.started_at), sec: r.sec, turns: mine.length, words: saidWords(mine, items), f: own.forms, own: saidWords(own.lines, items) }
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

/** À augmenter quand la liste des tournures change : toutes les conversations sont alors relues. */
const FORMS_V = 1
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
      const { data, error } = await sb.from('kaiwa_logs').select('id, started_at, sec, txt').gte('started_at', from).order('started_at').range(page * PAGE, page * PAGE + PAGE - 1)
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
