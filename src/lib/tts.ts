// Voix japonaise : synthèse vocale de l'appareil (gratuite, fonctionne hors ligne sur iPhone).
// Sur iPhone, les voix « améliorées » (Kyoko, Otoya…) se téléchargent dans
// Réglages → Accessibilité → Contenu énoncé → Voix → Japonais.

let voice: SpeechSynthesisVoice | null = null
let wanted = '' // nom de la voix choisie dans les Réglages ('' = automatique)
let defaultRate = 0.85

const hasSynth = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

/** Voix japonaises disponibles sur l'appareil, les meilleures d'abord (améliorées / premium). */
export function japaneseVoices(): SpeechSynthesisVoice[] {
  if (!hasSynth()) return []
  const score = (v: SpeechSynthesisVoice) => (/premium/i.test(v.name) ? 3 : /enhanced|améliorée/i.test(v.name) ? 2 : v.localService ? 1 : 0)
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja'))
    .sort((a, b) => score(b) - score(a))
}

function pickVoice() {
  const list = japaneseVoices()
  voice = (wanted && list.find((v) => v.name === wanted)) || list[0] || null
}

if (hasSynth()) {
  pickVoice()
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
}

export const canSpeak = () => hasSynth()

/** Applique les réglages de voix (appelé au démarrage et quand les Réglages changent). */
export function configureVoice(opts: { name?: string; rate?: number }) {
  wanted = opts.name ?? ''
  if (opts.rate) defaultRate = opts.rate
  pickVoice()
}

/** Nettoie un texte avant lecture : on enlève les espaces (kana découpés) mais on garde la ponctuation, qui donne le rythme. */
export const speakable = (text: string) => text.replace(/\s+/g, '')

/**
 * Lit un texte japonais à voix haute (on privilégie les kana pour éviter les erreurs de lecture des kanji).
 * Renvoie une promesse résolue à la fin de la lecture (ou tout de suite si la voix n'est pas disponible).
 */
/**
 * Lit un texte en japonais. v1.25 : d'abord la voix enregistrée (VOICEVOX « 青山龍星 ») pour les mots, phrases et blocs
 * de l'app ; sinon (cartes perso, morceaux de phrase) la voix de l'appareil.
 */
export function speak(text: string, rate?: number): Promise<void> {
  if (!text) return Promise.resolve()
  return playClip(`${import.meta.env.BASE_URL}ja/${frKey(text)}.m4a`, rate ? Math.max(0.6, rate + 0.1) : 1).then((ok) => (ok ? undefined : synthJa(text, rate)))
}

function synthJa(text: string, rate?: number): Promise<void> {
  if (!hasSynth() || !text) return Promise.resolve()
  speechSynthesis.cancel()
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(speakable(text))
    u.lang = 'ja-JP'
    u.rate = rate ?? defaultRate
    if (voice) u.voice = voice
    // sécurité : certains navigateurs n'envoient jamais « end »
    const guard = setTimeout(resolve, 1500 + text.length * 400)
    const done = () => {
      clearTimeout(guard)
      resolve()
    }
    u.onend = done
    u.onerror = done
    speechSynthesis.speak(u)
  })
}

export function stopSpeaking() {
  if (hasSynth()) speechSynthesis.cancel()
  if (player && !player.paused) player.pause()
  stopClip?.()
}

/** v1.22 : clé du fichier son d'une traduction (identique à scripts/voix/fr.py) : FNV-1a 32 bits + longueur. */
export function frKey(text: string): string {
  const t = text.trim()
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0') + (t.length & 0xff).toString(16).padStart(2, '0')
}

// Un seul lecteur audio, « débloqué » par un tap (sur iPhone, un son ne peut partir seul qu'ensuite).
let player: HTMLAudioElement | null = null
const audio = () => (player ??= typeof Audio !== 'undefined' ? new Audio() : null)
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='

function synthFr(text: string, rate: number): Promise<void> {
  if (!hasSynth() || !text) return Promise.resolve()
  speechSynthesis.cancel()
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'fr-FR'
    u.rate = rate
    const fr = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase().startsWith('fr'))
    if (fr) u.voice = fr
    const guard = setTimeout(resolve, 1500 + text.length * 120)
    const done = () => { clearTimeout(guard); resolve() }
    u.onend = done
    u.onerror = done
    speechSynthesis.speak(u)
  })
}

/** Joue un son enregistré. Répond false s'il n'existe pas ou ne peut pas être lu (on passe alors à la voix de l'appareil). */
let stopClip: (() => void) | null = null
function playClip(url: string, rate: number): Promise<boolean> {
  const el = audio()
  if (!el) return Promise.resolve(false)
  stopClip?.() // le son précédent est terminé pour de bon
  if (hasSynth()) speechSynthesis.cancel()
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(guard)
      el.removeEventListener('ended', onEnd)
      el.removeEventListener('error', onErr)
      if (stopClip === stop) stopClip = null
      resolve(ok)
    }
    const onEnd = () => finish(true)
    const onErr = () => finish(false)
    const stop = () => finish(true)
    stopClip = stop
    const guard = setTimeout(() => finish(true), 20_000)
    el.addEventListener('ended', onEnd)
    el.addEventListener('error', onErr)
    el.src = url
    el.playbackRate = rate
    ;(el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true
    el.play().catch(() => finish(false))
  })
}

/**
 * Lit un texte en français. v1.22 : voix naturelle enregistrée à l'avance (Piper « siwis », gratuite) pour les mots,
 * phrases et blocs de l'app ; la voix de l'appareil sert de secours (cartes perso, son introuvable).
 */
export function speakFr(text: string, rate = 1): Promise<void> {
  if (!text) return Promise.resolve()
  return playClip(`${import.meta.env.BASE_URL}fr/${frKey(text)}.m4a`, rate).then((ok) => (ok ? undefined : synthFr(text, rate)))
}

/** v1.21 : garde l'écran allumé (mode voiture, écoute en boucle). Sans effet si le téléphone ne le permet pas. */
export async function keepAwake(): Promise<() => void> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    const lock = await nav.wakeLock?.request('screen')
    return () => { void lock?.release().catch(() => {}) }
  } catch {
    return () => {}
  }
}

/** v1.21 : sur iPhone, la voix doit d'abord partir d'un tap. On lance une phrase muette au moment du tap. */
export function unlockSpeech() {
  const el = audio()
  if (el && el.paused) {
    el.src = SILENCE
    el.play().catch(() => {})
  }
  if (!hasSynth()) return
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    speechSynthesis.speak(u)
  } catch { /* rien */ }
}
