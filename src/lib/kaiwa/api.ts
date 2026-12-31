// v1.36 — Kioku 会話 : appels à la fonction Supabase « kaiwa » (elle seule connaît la clé Gemini).
import { supabaseClient } from '../sync'
import { count } from './tally'

export class KaiwaError extends Error {
  constructor(message: string, public kind: 'login' | 'setup' | 'capped' | 'network' | 'mic' | 'other' = 'other') {
    super(message)
  }
}

/** La limite gratuite de Google est atteinte (message de la fonction « kaiwa »). */
export const isQuota = (e: unknown) => e instanceof Error && /limite gratuite de Google/.test(e.message)

// v1.74 : quand la limite est atteinte, les aides de l'écran (traduction, idées, mots) se taisent un moment. Le 31/12, elles ont
// fait 200 demandes refusées en 11 minutes, et le correcteur n'avait plus rien. La pause double à chaque refus : 1 à 10 minutes.
const AIDES = new Set(['translate', 'gloss', 'hints', 'reading'])
let rest = { until: 0, ms: 0 }
export const aidesResting = () => Date.now() < rest.until
export const wakeAides = () => { rest = { until: 0, ms: 0 } }
export const REST_MSG = 'Traduction en pause (limite gratuite de Google)'

export async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const aide = AIDES.has(action)
  if (aide && aidesResting()) throw new KaiwaError(REST_MSG)
  const t = Date.now()
  try {
    const r = await send<T>(action, body)
    count(action, true, Date.now() - t)
    if (aide) wakeAides()
    return r
  } catch (e) { count(action, false, Date.now() - t)
    // plusieurs demandes parties ensemble : une seule pause
    if (aide && isQuota(e) && !aidesResting()) { const ms = Math.min(600_000, rest.ms * 2 || 60_000); rest = { until: Date.now() + ms, ms } }
    throw e
  }
}

async function send<T>(action: string, body: Record<string, unknown>): Promise<T> {
  const sb = supabaseClient()
  if (!sb) throw new KaiwaError('La synchronisation n\'est pas configurée (Réglages → Synchronisation).', 'login')
  // v1.63 : sans réseau, un accès de plus d'une heure ne peut pas être renouvelé. Ce n'est pas une déconnexion :
  // avant, un long tunnel finissait le trajet avec « Connecte-toi ».
  const offline = () => new KaiwaError('Pas de réseau.', 'network')
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw offline()
  const { data: s, error: authError } = await sb.auth.getSession()
  if (!s.session && authError?.name === 'AuthRetryableFetchError') throw offline()
  if (!s.session) throw new KaiwaError('Connecte-toi à ton compte Kioku (Réglages → Synchronisation) pour parler avec Sora.', 'login')
  let res: { data: unknown; error: unknown }
  try {
    res = await sb.functions.invoke('kaiwa', { body: { action, ...body } })
  } catch (e) {
    throw new KaiwaError(e instanceof Error ? e.message : 'Pas de réseau.', 'network')
  }
  if (res.error) {
    // le message d'erreur de la fonction est dans la réponse
    let msg = 'La conversation n\'a pas pu démarrer.'
    const ctx = (res.error as { context?: Response }).context
    try {
      const j = ctx ? await ctx.json() : null
      if (j?.error) msg = j.error
    } catch { /* réponse vide */ }
    if (/GEMINI_API_KEY|Clé Gemini/i.test(msg)) throw new KaiwaError(msg, 'setup')
    if (/Connecte-toi/.test(msg)) throw new KaiwaError(msg, 'login')
    if (/Failed to send|fetch/i.test(msg) || (res.error as Error).name === 'FunctionsFetchError') {
      throw new KaiwaError('La fonction « kaiwa » est injoignable (pas de réseau, ou pas encore installée).', 'network')
    }
    throw new KaiwaError(msg)
  }
  const data = res.data as T & { capped?: boolean; error?: string }
  if (data?.capped) throw new KaiwaError('Tu as utilisé toutes tes minutes de conversation ce mois-ci. Elles reviennent le 1er du mois.', 'capped')
  if (data?.error && /limite gratuite de Google/.test(data.error)) throw new KaiwaError(data.error, 'capped')
  if (data?.error) throw new KaiwaError(data.error)
  return data
}

export interface Status {
  ready: boolean
  hasKey: boolean
  models: { live: string | null; text: string | null; tts: string | null }
  usedSec: number
  capSec: number
  error?: string
}

export const getStatus = () => call<Status>('status')
export const reportUsage = (sec: number) => call<{ usedSec: number; capSec: number }>('usage', { sec })

const readingCache = new Map<string, string>()
/** Le texte entièrement en kana (pour l'affichage Kana / Rōmaji du mode Fluide). */
export async function toKana(text: string): Promise<string> {
  const hit = readingCache.get(text)
  if (hit) return hit
  const r = await call<{ kana: string }>('reading', { text })
  readingCache.set(text, r.kana)
  return r.kana
}

const frCache = new Map<string, string>()
/** v1.38 : la traduction française d'une réplique (mode Fluide). */
// v1.40.1 : une même phrase n'est demandée qu'une fois, même si l'écran la redemande pendant qu'elle arrive
const frPending = new Map<string, Promise<string>>()
export async function toFr(text: string): Promise<string> {
  const hit = frCache.get(text)
  if (hit) return hit
  const wait = frPending.get(text)
  if (wait) return wait
  const p = call<{ fr: string }>('translate', { text }).then((r) => { frCache.set(text, r.fr); return r.fr }).finally(() => frPending.delete(text))
  frPending.set(text, p)
  return p
}

/** v1.44.1 : une réplique de Sora découpée en mots (sens, lecture, forme de base), pour toucher un mot. */
export interface GlossWord { s: string; r: string; base?: string; baseR?: string; fr?: string; g?: string }
const glossCache = new Map<string, GlossWord[] | null>()
const glossPending = new Map<string, Promise<GlossWord[] | null>>()
/** Mis bout à bout, les morceaux doivent redonner la phrase ; sinon on garde l'affichage normal. */
export const glossFits = (text: string, words: GlossWord[]) => words.length > 0 && words.map((w) => w.s).join('').replace(/\s/g, '') === text.replace(/\s/g, '')
export async function toGloss(text: string): Promise<GlossWord[] | null> {
  if (glossCache.has(text)) return glossCache.get(text) ?? null
  const wait = glossPending.get(text)
  if (wait) return wait
  const p = call<{ words?: GlossWord[] }>('gloss', { text })
    .then((r) => { const w = r.words && glossFits(text, r.words) ? r.words : null; glossCache.set(text, w); return w })
    .finally(() => glossPending.delete(text))
  glossPending.set(text, p)
  return p
}
/** Pour les tests et l'aperçu : un découpage déjà connu. */
export const seedGloss = (text: string, words: GlossWord[]) => { glossCache.set(text, glossFits(text, words) ? words : null) }
