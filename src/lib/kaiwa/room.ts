// v1.74 — Kioku 会話, hors mode voiture : reconnaître sa voix malgré la route, et l'entendre mieux quand il parle bas.
// Avant, tout son au-dessus d'un volume fixe comptait comme sa voix : en voiture, le bruit seul déclenchait le correcteur,
// et la fin de ses phrases n'était jamais trouvée.
import { loudness, VoiceBand } from './carear'

const HISTORY = 80
/** au-dessus, il y a un vrai bruit de fond */
const NOISY = 0.006
/** volume visé pour sa voix, et gain au plus */
const TARGET = 0.07
const MAX_GAIN = 4

const at = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0

export class RoomEar {
  private band = new VoiceBand()
  private levels: number[] = []
  private recent: boolean[] = []
  private voices: number[] = []
  private last = 1
  gain = 1

  floor() { return this.levels.length < 10 ? 0 : at(this.levels, 0.1) }
  /** volume habituel de sa voix (0 si on ne la connaît pas encore) */
  voiceLevel() { return this.voices.length < 5 ? 0 : at(this.voices, 0.6) }

  /** Ce morceau de 100 ms est-il sa voix ? `sora` : elle parle, donc on n'apprend rien du bruit. */
  hear(pcm: ArrayBuffer, peak: number, sora = false): boolean {
    const v = loudness(this.band.run(pcm))
    if (!sora) { this.levels.push(v); if (this.levels.length > HISTORY) this.levels.shift() }
    const floor = this.floor()
    const loud = floor < NOISY ? peak > 0.06 || v > Math.max(0.012, floor * 4) : peak > 0.04 && v > floor * 2.2
    // un choc (porte, clignotant) tient dans un seul morceau ; une voix, non
    const talking = this.recent.slice(-6).filter(Boolean).length >= 2
    this.recent = [...this.recent.slice(-5), loud]
    const voice = loud && (talking || this.recent.slice(-3).filter(Boolean).length >= 2)
    // un pic sans volume derrière n'est pas une voix : on n'apprend rien
    if (voice && !sora && v > peak * 0.03) {
      this.voices.push(v)
      if (this.voices.length > HISTORY) this.voices.shift()
      const l = this.voiceLevel()
      if (l) this.gain += (Math.min(MAX_GAIN, Math.max(1, TARGET / l)) - this.gain) * 0.2
    }
    return voice
  }

  /** Le même son, plus fort s'il parle bas. Sans saturer, et sans marche entre deux morceaux. */
  boost(pcm: ArrayBuffer): ArrayBuffer {
    const from = this.last, to = this.gain
    this.last = to
    if (from < 1.05 && to < 1.05) return pcm
    const a = new Int16Array(pcm), out = new Int16Array(a.length)
    for (let i = 0; i < a.length; i++) {
      const x = (a[i] / 0x8000) * (from + ((to - from) * i) / a.length)
      const m = Math.abs(x)
      const y = m <= 0.7 ? m : 0.7 + 0.3 * Math.tanh((m - 0.7) / 0.3)
      out[i] = Math.round((x < 0 ? -y : y) * 0x7fff)
    }
    return out.buffer
  }
}
