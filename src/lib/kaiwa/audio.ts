import { setMicAudioSession } from '../tts'
import { StreamStretch, timeStretch } from '../stretch'
// v1.36 — Kioku 会話 : micro (PCM 16 kHz) et lecture des réponses (PCM 24 kHz).
// Sur iPhone, tout doit démarrer depuis un tap (règle de Safari pour le son et le micro).

// v1.74 : un vrai filtre avant de passer à 16 kHz. Une simple moyenne repliait le souffle de la route sur les consonnes (s, sh, ts).
export const WORKLET = `
class Cap extends AudioWorkletProcessor {
  constructor() {
    super(); this.buf = []; this.ratio = sampleRate / 16000; this.pos = 0;
    this.n = this.ratio > 1.01 ? Math.round(21 * this.ratio) | 1 : 1;
    this.tail = new Float32Array(this.n - 1);
    this.k = [];
    const fc = 7200 / sampleRate, mid = (this.n - 1) / 2;
    for (let p = 0; p < 32; p++) { // le filtre, décalé d'une fraction d'échantillon (micro à 44,1 kHz)
      const h = new Float32Array(this.n); let sum = 0;
      for (let i = 0; i < this.n; i++) {
        const t = i - mid - p / 32, w = (i - p / 32 + 0.5) / this.n;
        const win = 0.42 - 0.5 * Math.cos(2 * Math.PI * w) + 0.08 * Math.cos(4 * Math.PI * w);
        h[i] = this.n === 1 ? 1 : (Math.abs(t) < 1e-9 ? 2 * fc : Math.sin(2 * Math.PI * fc * t) / (Math.PI * t)) * win;
        sum += h[i];
      }
      for (let i = 0; i < this.n; i++) h[i] /= sum;
      this.k.push(h);
    }
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    const x = new Float32Array(this.tail.length + ch.length);
    x.set(this.tail); x.set(ch, this.tail.length);
    while (Math.floor(this.pos) + this.n <= x.length) {
      const i = Math.floor(this.pos), h = this.k[Math.floor((this.pos - i) * 32)];
      let s = 0; for (let j = 0; j < this.n; j++) s += x[i + j] * h[j];
      this.buf.push(s);
      this.pos += this.ratio;
    }
    const drop = Math.min(Math.floor(this.pos), x.length);
    this.tail = x.slice(drop); this.pos -= drop;
    if (this.buf.length >= 1600) { // 100 ms
      const out = new Int16Array(this.buf.length);
      let peak = 0;
      for (let i = 0; i < this.buf.length; i++) {
        const v = Math.max(-1, Math.min(1, this.buf[i]));
        out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
        const a = Math.abs(v); if (a > peak) peak = a;
      }
      this.port.postMessage({ pcm: out.buffer, peak }, [out.buffer]);
      this.buf = [];
    }
    return true;
  }
}
registerProcessor('kioku-cap', Cap);
`

export interface Mic {
  stop: () => void
  /** v1.45.3 : false si iOS a coupé le micro pendant que l'app était en arrière-plan */
  alive?: () => boolean
}

export const newAudioContext = (): AudioContext => {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  return new Ctx()
}

const MIC_OPTS: MediaStreamConstraints = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }

/**
 * v1.40.1 : demande le micro TOUT DE SUITE, pendant le tap (sans aucun « await » avant).
 * Sur iPhone, un getUserMedia lancé après une attente n'est plus rattaché au geste : à la 2e séance
 * Safari refusait (« The request is not allowed by the user agent… »).
 */
export function requestMicStream(): Promise<MediaStream> {
  setMicAudioSession(true) // iPhone : sinon Safari refuse le micro
  const p = navigator.mediaDevices.getUserMedia(MIC_OPTS)
  p.catch(() => {})
  return p
}

/** Coupe pour de bon un micro demandé avec requestMicStream. */
export function releaseMicStream(p: Promise<MediaStream> | null | undefined) {
  if (p) void p.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {})
}

/**
 * Ouvre le micro et envoie des morceaux de 100 ms en PCM 16 bits 16 kHz, avec leur niveau (0 → 1).
 * `ctx` : un AudioContext créé pendant le tap (obligatoire sur iPhone pour qu'il tourne).
 */
export async function openMic(onChunk: (pcm: ArrayBuffer, peak: number) => void, ctx: AudioContext = newAudioContext(), given?: Promise<MediaStream>): Promise<Mic> {
  setMicAudioSession(true) // iPhone : sinon Safari refuse le micro
  // un micro déjà demandé pendant le tap appartient à l'écran 会話 : on ne le coupe pas ici
  const stream = await (given ?? navigator.mediaDevices.getUserMedia(MIC_OPTS))
  if (stream.getAudioTracks().every((t) => t.readyState === 'ended')) throw new Error('Micro coupé. Touche « Réessayer ».')
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
  await ctx.audioWorklet.addModule(url)
  URL.revokeObjectURL(url)
  const src = ctx.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(ctx, 'kioku-cap')
  node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; peak: number }>) => onChunk(e.data.pcm, e.data.peak)
  src.connect(node)
  // un nœud muet pour que le traitement tourne partout (certains navigateurs l'exigent)
  const mute = ctx.createGain()
  mute.gain.value = 0
  node.connect(mute).connect(ctx.destination)
  return {
    alive: () => stream.getAudioTracks().some((t) => t.readyState === 'live'),
    stop: () => {
      try { node.port.onmessage = null; src.disconnect(); node.disconnect() } catch { /* déjà fermé */ }
      if (!given) stream.getTracks().forEach((t) => t.stop())
      void ctx.close()
    },
  }
}

export function toBase64(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out.buffer
}

/** Assemble des morceaux PCM 16 kHz en un fichier WAV (pour le mode Strict). */
export function toWav(chunks: ArrayBuffer[], rate = 16000): ArrayBuffer {
  const len = chunks.reduce((n, c) => n + c.byteLength, 0)
  const out = new ArrayBuffer(44 + len)
  const v = new DataView(out)
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  w(0, 'RIFF'); v.setUint32(4, 36 + len, true); w(8, 'WAVE'); w(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  w(36, 'data'); v.setUint32(40, len, true)
  let o = 44
  for (const c of chunks) { new Uint8Array(out, o, c.byteLength).set(new Uint8Array(c)); o += c.byteLength }
  return out
}

/**
 * v1.37 — Nettoie une phrase de Sora avant de la jouer : les modèles de voix finissent souvent par un souffle
 * (« bruit de vent »). On coupe tout ce qui suit la dernière syllabe (énergie nettement plus basse que la voix),
 * avec un fondu de 40 ms, et un fondu d'entrée de 8 ms (pas de « clic »).
 * Renvoie des échantillons flottants (-1 → 1), ralentis sans changer la hauteur si `speed` < 1.
 */
export function cleanVoice(pcm: ArrayBuffer, rate: number, speed = 1): Float32Array {
  const i16 = new Int16Array(pcm)
  const x = new Float32Array(i16.length)
  for (let i = 0; i < i16.length; i++) x[i] = i16[i] / 0x8000
  const win = Math.max(1, Math.round(rate * 0.02))
  const n = Math.floor(x.length / win)
  if (n < 4) return x
  const rms = new Float32Array(n)
  let max = 0
  for (let w = 0; w < n; w++) {
    let e = 0
    for (let i = w * win; i < (w + 1) * win; i++) e += x[i] * x[i]
    rms[w] = Math.sqrt(e / win)
    if (rms[w] > max) max = rms[w]
  }
  const thr = Math.max(0.012, max * 0.14)
  let last = n - 1
  while (last > 0 && rms[last] < thr) last--
  let first = 0
  while (first < last && rms[first] < thr * 0.5) first++
  const start = Math.max(0, first * win - Math.round(rate * 0.03))
  const end = Math.min(x.length, (last + 1) * win + Math.round(rate * 0.08))
  let y: Float32Array = x.slice(start, end)
  const fin = Math.min(y.length, Math.round(rate * 0.008))
  for (let i = 0; i < fin; i++) y[i] *= i / fin
  const fout = Math.min(y.length, Math.round(rate * 0.04))
  for (let i = 0; i < fout; i++) y[y.length - 1 - i] *= i / fout
  if (speed < 0.99) y = timeStretch(y, rate, speed)
  return y
}

/** Lecteur de PCM 16 bits (24 kHz par défaut), sans trou entre les morceaux, avec arrêt immédiat. */
export class Player {
  private ctx: AudioContext
  private at = 0
  private sources = new Set<AudioBufferSourceNode>()
  private waiting = new Set<() => void>()
  rate = 1
  /** v1.47 : vitesse de la voix en direct (1 = telle qu'elle arrive), sans changer sa hauteur */
  speed = 1
  private slow: { st: StreamStretch; sr: number } | null = null
  onIdle?: () => void

  // v1.40.1 : niveau de la voix de Sora, pour que la sphère bouge avec ce qu'elle dit
  private out: GainNode
  private an: AnalyserNode
  private buf = new Float32Array(512)

  constructor() {
    this.ctx = newAudioContext()
    this.out = this.ctx.createGain()
    this.an = this.ctx.createAnalyser()
    this.an.fftSize = 512
    this.out.connect(this.ctx.destination)
    this.out.connect(this.an)
  }

  /** Volume de la voix en cours (0 → 1). */
  level(): number {
    if (!this.sources.size) return 0
    this.an.getFloatTimeDomainData(this.buf)
    let s = 0
    for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i]
    return Math.min(1, Math.sqrt(s / this.buf.length) * 4)
  }

  /** À appeler depuis un tap (iPhone). */
  unlock(): Promise<void> {
    // v1.45.3 : sur iPhone, au retour dans l'app le son est « interrupted » (ou suspendu) : on le relance
    return (this.ctx.state as string) !== 'running' ? this.ctx.resume().catch(() => {}) : Promise.resolve()
  }

  get playing() {
    return this.sources.size > 0
  }

  push(pcm: ArrayBuffer, sampleRate = 24000) {
    const i16 = new Int16Array(pcm)
    if (!i16.length) return
    const x = new Float32Array(i16.length)
    for (let i = 0; i < i16.length; i++) x[i] = i16[i] / 0x8000
    // v1.47 : la vitesse a changé (ou un autre format arrive) → on termine proprement le ralenti en cours
    if (this.slow && (this.slow.st.speed !== this.speed || this.slow.sr !== sampleRate)) this.flush()
    if (this.speed >= 0.99) { this.queue(x, sampleRate); return }
    this.slow ??= { st: new StreamStretch(sampleRate, this.speed), sr: sampleRate }
    this.queue(this.slow.st.push(x), sampleRate)
  }

  /** v1.47 : fin d'une réplique en direct, on joue les derniers millisecondes gardées par le ralenti. */
  flush() {
    const s = this.slow
    this.slow = null
    if (s) this.queue(s.st.flush(), s.sr)
  }

  private queue(x: Float32Array, sampleRate: number) {
    if (!x.length) return
    const buf = this.ctx.createBuffer(1, x.length, sampleRate)
    buf.getChannelData(0).set(x)
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = this.rate
    src.connect(this.out)
    const now = this.ctx.currentTime
    if (this.at < now + 0.03) this.at = now + 0.03
    src.start(this.at)
    this.at += buf.duration / this.rate
    this.sources.add(src)
    src.onended = () => {
      this.sources.delete(src)
      if (!this.sources.size) this.onIdle?.()
    }
  }

  /** v1.37 : joue des échantillons flottants (voix nettoyée) et attend la fin. */
  playFloat(x: Float32Array, sampleRate = 24000): Promise<void> {
    return new Promise((done) => {
      if (!x.length) return done()
      const resolve = () => { this.waiting.delete(resolve); done() }
      this.waiting.add(resolve)
      const buf = this.ctx.createBuffer(1, x.length, sampleRate)
      buf.getChannelData(0).set(x)
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.connect(this.out)
      const now = this.ctx.currentTime
      if (this.at < now + 0.03) this.at = now + 0.03
      src.start(this.at)
      this.at += buf.duration
      this.sources.add(src)
      src.onended = () => {
        this.sources.delete(src)
        if (!this.sources.size) this.onIdle?.()
        resolve()
      }
    })
  }

  /** Joue un son entier et attend la fin. */
  playAll(pcm: ArrayBuffer, sampleRate = 24000): Promise<void> {
    return new Promise((resolve) => {
      const prev = this.onIdle
      this.onIdle = () => { this.onIdle = prev; resolve() }
      this.push(pcm, sampleRate)
      this.flush()
      if (!this.sources.size) { this.onIdle = prev; resolve() }
    })
  }

  stop() {
    this.slow = null
    for (const s of this.sources) { try { s.onended = null; s.stop() } catch { /* déjà fini */ } }
    this.sources.clear()
    for (const r of [...this.waiting]) r()
    this.at = 0
    this.onIdle?.()
  }

  close() {
    this.stop()
    void this.ctx.close()
  }
}

/** Fréquence d'échantillonnage écrite dans un type MIME du genre « audio/L16;codec=pcm;rate=24000 ». */
export const rateOf = (mime: string) => Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000)
