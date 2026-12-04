// v1.27 — Les voix sur le téléphone, pour écouter sans réseau (montagne, tunnels…).
// Au démarrage, l'app télécharge en arrière-plan tous les sons enregistrés (voix japonaise + voix française, ~50 Mo,
// une seule fois) dans le même cache que celui du service worker. Ensuite plus rien ne passe par Internet.
// v1.28 : nouvelle voix japonaise (Kurono) dans un nouveau dossier « ja2 » et un nouveau cache, pour que les anciens
// sons de Ryūsei déjà sur le téléphone ne soient plus jamais rejoués ; l'ancien cache est supprimé.
export const VOICE_CACHE = { ja: 'kioku-voix-ja2', fr: 'kioku-voix-fr' } as const
export type VoiceLang = keyof typeof VOICE_CACHE
export const VOICE_DIR: Record<VoiceLang, string> = { ja: 'ja2', fr: 'fr' }
export const OLD_VOICE_CACHES = ['kioku-voix-ja']

const base = () => (typeof import.meta !== 'undefined' ? import.meta.env.BASE_URL : './')
export const clipUrl = (lang: VoiceLang, key: string) => `${base()}${VOICE_DIR[lang]}/${key}.m4a`
const absolute = (u: string) => new URL(u, typeof location !== 'undefined' ? location.href : 'http://x/').href

/** Clés des sons enregistrés, par langue (chargées une fois). */
const lists: Partial<Record<VoiceLang, Promise<Set<string>>>> = {}
export function recordedKeys(lang: VoiceLang): Promise<Set<string>> {
  return (lists[lang] ??= fetch(`${base()}${VOICE_DIR[lang]}/index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<string[]>) : []))
    .then((k) => new Set(k))
    .catch(() => {
      delete lists[lang]
      return new Set<string>()
    }))
}

/** Un son déjà sur le téléphone (sans réseau). */
export async function cachedClip(lang: VoiceLang, url: string): Promise<ArrayBuffer | null> {
  try {
    if (typeof caches === 'undefined') return null
    const c = await caches.open(VOICE_CACHE[lang])
    const r = await c.match(absolute(url))
    return r ? await r.arrayBuffer() : null
  } catch {
    return null
  }
}

/** Télécharge un son (avec délai maximum : sans réseau on n'attend pas) et le garde sur le téléphone. */
export async function fetchClip(lang: VoiceLang, url: string, timeoutMs = 3500): Promise<ArrayBuffer | null> {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const t = setTimeout(() => ctl?.abort(), timeoutMs)
  try {
    const r = await fetch(url, { signal: ctl?.signal })
    if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('audio')) return null
    const copy = r.clone()
    const ab = await r.arrayBuffer()
    try {
      if (typeof caches !== 'undefined') await (await caches.open(VOICE_CACHE[lang])).put(absolute(url), copy)
    } catch { /* plein ou navigation privée */ }
    return ab
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}

export interface VoiceProgress { done: number; total: number; running: boolean }
let progress: VoiceProgress = { done: 0, total: 0, running: false }
const listeners = new Set<(p: VoiceProgress) => void>()
export const voiceProgress = () => progress
export function onVoiceProgress(fn: (p: VoiceProgress) => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
const emit = (p: Partial<VoiceProgress>) => {
  progress = { ...progress, ...p }
  listeners.forEach((f) => f(progress))
}

/** Télécharge tout ce qui manque (4 à la fois). S'arrête sans réseau ; reprend au prochain lancement. */
export async function downloadVoices(): Promise<VoiceProgress> {
  if (progress.running || typeof caches === 'undefined') return progress
  emit({ running: true })
  try {
    for (const old of OLD_VOICE_CACHES) await caches.delete(old).catch(() => false) // v1.28 : la place des anciens sons est rendue
    const todo: Array<[VoiceLang, string]> = []
    let have = 0
    for (const lang of ['ja', 'fr'] as VoiceLang[]) {
      const keys = await recordedKeys(lang)
      const c = await caches.open(VOICE_CACHE[lang])
      const inCache = new Set((await c.keys()).map((r) => r.url))
      for (const k of keys) {
        const u = clipUrl(lang, k)
        if (inCache.has(absolute(u))) have++
        else todo.push([lang, u])
      }
    }
    const total = have + todo.length
    emit({ done: have, total })
    let fails = 0
    const worker = async () => {
      while (todo.length && fails < 8) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return
        const [lang, u] = todo.shift()!
        const ok = await fetchClip(lang, u, 15_000)
        if (ok) { fails = 0; emit({ done: progress.done + 1 }) } else fails++
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
  } catch { /* on réessaiera */ }
  emit({ running: false })
  return progress
}
