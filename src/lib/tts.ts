import { cachedClip, clipUrl, fetchClip, recordedKeys, type VoiceLang } from './voicecache'
import { timeStretch } from './stretch'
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
 * Lit un texte en japonais. v1.28 : d'abord la voix enregistrée (VOICEVOX « 玄野武宏 ») pour les mots, phrases et blocs
 * de l'app ; sinon (cartes perso, morceaux de phrase) la voix de l'appareil.
 */
export async function speak(text: string, rate?: number): Promise<void> {
  if (!text) return
  const key = frKey(text)
  if (await playClip(clipUrl('ja', key), rate ? Math.max(0.6, rate + 0.1) : 1)) return
  // v1.27 : un texte enregistré mais pas joignable (sans réseau) → jamais la voix féminine de l'iPhone :
  // une voix d'homme de l'appareil s'il y en a une, sinon rien (le texte reste à l'écran)
  const recorded = (await recordedKeys('ja')).has(key)
  if (!recorded) return synthJa(text, rate)
  const male = maleVoice()
  if (male) return synthJa(text, rate, male)
}

/** Une voix japonaise d'homme de l'appareil (iPhone : Otoya, Hattori). */
function maleVoice(): SpeechSynthesisVoice | null {
  if (!hasSynth()) return null
  return speechSynthesis.getVoices().find((v) => /^ja/i.test(v.lang) && /otoya|hattori|ichiro|keita|male|男/i.test(v.name)) ?? null
}

function synthJa(text: string, rate?: number, as?: SpeechSynthesisVoice): Promise<void> {
  if (!hasSynth() || !text) return Promise.resolve()
  speechSynthesis.cancel()
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(speakable(text))
    u.lang = 'ja-JP'
    u.rate = rate ?? defaultRate
    if (as ?? voice) u.voice = as ?? voice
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
  playGen++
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

// v1.26 — Les sons enregistrés passent par le Web Audio : sur iPhone, une fois débloqué par un tap,
// il peut jouer seul ensuite (écoute en boucle, voiture, retournement de carte). Avant, le lecteur audio était
// souvent refusé hors d'un tap et c'était la voix de l'iPhone (féminine) qui parlait à la place.
// v1.36.1 — Catégorie audio de l'iPhone. « playback » joue même en mode silencieux, mais Safari y refuse le micro
// (« AudioSession category is not compatible with audio capture »). Pendant 会話 on passe en « play-and-record ».
let micOn = false
function setAudioSession(type: 'playback' | 'play-and-record' | 'auto') {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } }
    if (nav.audioSession && nav.audioSession.type !== type) nav.audioSession.type = type
  } catch { /* navigateur sans audioSession */ }
}
/** À appeler avant d'ouvrir le micro (true) et quand on quitte l'écran qui l'utilise (false). */
export function setMicAudioSession(on: boolean) {
  micOn = on
  setAudioSession(on ? 'play-and-record' : 'playback')
}

type Ctx = AudioContext
let ctx: Ctx | null = null
function getCtx(): Ctx | null {
  if (ctx) return ctx
  const C = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined
  if (!C) return null
  try {
    // iPhone : jouer même en mode silencieux, comme une appli de musique
    setAudioSession(micOn ? 'play-and-record' : 'playback')
    ctx = new C()
  } catch {
    ctx = null
  }
  return ctx
}

const buffers = new Map<string, Promise<AudioBuffer | null>>()
const langOf = (url: string): VoiceLang => (url.includes('/fr/') || url.startsWith('fr/') ? 'fr' : 'ja')
const jaUrl = (text: string) => clipUrl('ja', frKey(text))
/** v1.27 : d'abord le son déjà sur le téléphone ; sinon Internet, mais jamais plus de 3,5 s d'attente. */
function loadBuffer(c: Ctx, url: string): Promise<AudioBuffer | null> {
  let p = buffers.get(url)
  if (!p) {
    const lang = langOf(url)
    p = cachedClip(lang, url)
      .then((ab) => ab ?? fetchClip(lang, url))
      .then((ab) => (ab ? decode(c, ab) : null))
      .catch(() => null)
    buffers.set(url, p)
    if (buffers.size > 120) buffers.delete(buffers.keys().next().value as string)
    void p.then((b) => { if (!b) buffers.delete(url) })
  }
  return p
}

function decode(c: Ctx, ab: ArrayBuffer): Promise<AudioBuffer | null> {
  return new Promise((res) => {
    const t = setTimeout(() => res(null), 4000) // un décodage qui ne répond pas ne bloque pas la lecture
    c.decodeAudioData(ab, (b) => { clearTimeout(t); res(b) }, () => { clearTimeout(t); res(null) })
  })
}

// v1.28 — Vitesse de la voix (écoute en boucle) : le son est accéléré ou ralenti sans changer sa hauteur.
let tempo = 1
/** Règle la vitesse des voix enregistrées (1 = normale). L'écoute en boucle la remet à 1 en se fermant. */
export function setTempo(s: number) {
  tempo = s > 0 ? s : 1
}
const stretched = new Map<string, Promise<AudioBuffer | null>>()
function loadAt(c: Ctx, url: string): Promise<AudioBuffer | null> {
  if (Math.abs(tempo - 1) < 0.01) return loadBuffer(c, url)
  const k = `${url}|${tempo}`
  let p = stretched.get(k)
  if (!p) {
    const s = tempo
    p = loadBuffer(c, url).then((b) => {
      if (!b) return null
      try {
        const out = c.createBuffer(b.numberOfChannels, Math.max(1, Math.round(b.length / s)), b.sampleRate)
        for (let ch = 0; ch < b.numberOfChannels; ch++) out.getChannelData(ch).set(timeStretch(b.getChannelData(ch), b.sampleRate, s).subarray(0, out.length))
        return out
      } catch {
        return b // au pire, la vitesse normale
      }
    })
    stretched.set(k, p)
    if (stretched.size > 60) stretched.delete(stretched.keys().next().value as string)
  }
  return p
}

/** v1.60 : le son enregistré de ce texte est-il prêt à être joué ? (le charge au passage) */
export async function clipReady(text: string): Promise<boolean> {
  const c = getCtx()
  return c ? !!(await loadBuffer(c, jaUrl(text))) : (await recordedKeys('ja')).has(frKey(text))
}

/** Prépare le son suivant à l'avance (pas d'attente entre deux cartes). */
export function prefetchJa(text: string) {
  const c = getCtx()
  if (c && text) void loadAt(c, jaUrl(text))
}

let playGen = 0
let stopClip: (() => void) | null = null
/** Joue un son enregistré. Répond false s'il n'existe pas ou ne peut pas être lu (on passe alors à la voix de l'appareil). */
async function playClip(url: string, rate: number): Promise<boolean> {
  const my = ++playGen
  stopClip?.()
  if (hasSynth()) speechSynthesis.cancel()
  const c = getCtx()
  if (c) {
    if (c.state !== 'running') await c.resume().catch(() => {})
    if (c.state === 'running') {
      const buf = await loadAt(c, url)
      if (my !== playGen) return true // un autre son a pris la place entre-temps
      if (!buf) return false
      return new Promise<boolean>((resolve) => {
        const src = c.createBufferSource()
        src.buffer = buf
        src.playbackRate.value = rate
        src.connect(c.destination)
        let done = false
        const finish = () => {
          if (done) return
          done = true
          if (stopClip === stop) stopClip = null
          resolve(true)
        }
        const stop = () => {
          try { src.stop() } catch { /* déjà fini */ }
          finish()
        }
        stopClip = stop
        src.onended = finish
        src.start()
        setTimeout(finish, buf.duration * 1000 / rate + 1500) // au cas où « ended » ne viendrait pas
      })
    }
  }
  return playElement(url, rate, my)
}

/** Secours sans Web Audio : le lecteur audio classique. */
function playElement(url: string, rate: number, my: number): Promise<boolean> {
  const el = audio()
  if (!el) return Promise.resolve(false)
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
    const stop = () => { el.pause(); finish(true) }
    if (my !== playGen) return resolve(true)
    stopClip = stop
    const guard = setTimeout(() => finish(true), 20_000)
    el.addEventListener('ended', onEnd)
    el.addEventListener('error', onErr)
    el.src = url
    el.playbackRate = rate * tempo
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
  const c = getCtx()
  if (c) {
    void c.resume().catch(() => {})
    try {
      // un son vide joué pendant le tap : c'est ce qui débloque le son sur iPhone
      const src = c.createBufferSource()
      src.buffer = c.createBuffer(1, 1, 22050)
      src.connect(c.destination)
      src.start(0)
    } catch { /* rien */ }
  }
  if (!hasSynth()) return
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    speechSynthesis.speak(u)
  } catch { /* rien */ }
}

// v1.26 : chaque tap dans l'app (re)débloque le son — après un appel ou une mise en veille, iOS le coupe.
if (typeof document !== 'undefined') {
  const wake = () => {
    const c = getCtx()
    if (c && c.state !== 'running') unlockSpeech()
  }
  for (const ev of ['touchend', 'pointerdown', 'click', 'keydown']) document.addEventListener(ev, wake, { capture: true, passive: true })
}
