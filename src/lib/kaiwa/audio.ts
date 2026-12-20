import { setMicAudioSession } from '../tts'
// v1.36 — Kioku 会話 : micro (PCM 16 kHz) et lecture des réponses (PCM 24 kHz).
// Sur iPhone, tout doit démarrer depuis un tap (règle de Safari pour le son et le micro).

const WORKLET = `
class Cap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = []; this.ratio = sampleRate / 16000; this.pos = 0; this.acc = []; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    // sous-échantillonnage simple vers 16 kHz (moyenne des échantillons de chaque tranche)
    for (let i = 0; i < ch.length; i++) {
      this.acc.push(ch[i]);
      this.pos += 1;
      if (this.pos >= this.ratio) {
        let s = 0; for (const v of this.acc) s += v;
        this.buf.push(s / this.acc.length);
        this.acc = []; this.pos -= this.ratio;
      }
    }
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
}

export const newAudioContext = (): AudioContext => {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  return new Ctx()
}

/**
 * Ouvre le micro et envoie des morceaux de 100 ms en PCM 16 bits 16 kHz, avec leur niveau (0 → 1).
 * `ctx` : un AudioContext créé pendant le tap (obligatoire sur iPhone pour qu'il tourne).
 */
export async function openMic(onChunk: (pcm: ArrayBuffer, peak: number) => void, ctx: AudioContext = newAudioContext()): Promise<Mic> {
  setMicAudioSession(true) // iPhone : sinon Safari refuse le micro
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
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
    stop: () => {
      try { node.port.onmessage = null; src.disconnect(); node.disconnect() } catch { /* déjà fermé */ }
      stream.getTracks().forEach((t) => t.stop())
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

/** Lecteur de PCM 16 bits (24 kHz par défaut), sans trou entre les morceaux, avec arrêt immédiat. */
export class Player {
  private ctx: AudioContext
  private at = 0
  private sources = new Set<AudioBufferSourceNode>()
  rate = 1
  onIdle?: () => void

  constructor() {
    this.ctx = newAudioContext()
  }

  /** À appeler depuis un tap (iPhone). */
  unlock(): Promise<void> {
    return this.ctx.state === 'suspended' ? this.ctx.resume().catch(() => {}) : Promise.resolve()
  }

  get playing() {
    return this.sources.size > 0
  }

  push(pcm: ArrayBuffer, sampleRate = 24000) {
    const i16 = new Int16Array(pcm)
    if (!i16.length) return
    const buf = this.ctx.createBuffer(1, i16.length, sampleRate)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < i16.length; i++) ch[i] = i16[i] / 0x8000
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = this.rate
    src.connect(this.ctx.destination)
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

  /** Joue un son entier et attend la fin. */
  playAll(pcm: ArrayBuffer, sampleRate = 24000): Promise<void> {
    return new Promise((resolve) => {
      const prev = this.onIdle
      this.onIdle = () => { this.onIdle = prev; resolve() }
      this.push(pcm, sampleRate)
      if (!this.sources.size) { this.onIdle = prev; resolve() }
    })
  }

  stop() {
    for (const s of this.sources) { try { s.onended = null; s.stop() } catch { /* déjà fini */ } }
    this.sources.clear()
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
