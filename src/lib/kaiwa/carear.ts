// v1.46.1 — Voiture : repérer le début et la fin d'une vraie phrase malgré le bruit de la route.
// C'est Kioku qui décide (et plus Gemini) : un bruit bref n'est jamais envoyé, et Sora ne peut pas être coupée.

/**
 * v1.63 : le grondement de la route est surtout grave (sous 400 Hz), et il comptait comme du volume de voix. On mesure
 * donc sans les graves : ce qui fait comprendre une voix est au-dessus, au téléphone comme en Bluetooth (300 à 3400 Hz).
 * Sert seulement à mesurer : Sora reçoit toujours le son complet.
 */
export class VoiceBand {
  private z = [0, 0, 0, 0]
  run(pcm: ArrayBuffer): Float32Array {
    const a = new Int16Array(pcm)
    const out = new Float32Array(a.length)
    // deux filtres passe-haut Butterworth à la suite (400 Hz, micro à 16 kHz)
    const w = Math.tan((Math.PI * 400) / 16000)
    const n = 1 / (1 + Math.SQRT2 * w + w * w)
    const a1 = 2 * (w * w - 1) * n
    const a2 = (1 - Math.SQRT2 * w + w * w) * n
    const z = this.z
    for (let i = 0; i < a.length; i++) {
      let x = a[i] / 0x8000
      for (let k = 0; k < 4; k += 2) {
        const y = n * x + z[k]
        z[k] = -2 * n * x - a1 * y + z[k + 1]
        z[k + 1] = n * x - a2 * y
        x = y
      }
      out[i] = x
    }
    return out
  }
}

/** Volume moyen d'un morceau de 100 ms (0 → 1). Plus fiable que le pic, qu'un simple choc fait monter. */
export function loudness(a: Float32Array): number {
  if (!a.length) return 0
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * a[i]
  return Math.sqrt(s / a.length)
}

/** Morceaux de 100 ms gardés avant le début repéré, pour ne pas manger la première syllabe. */
const BEFORE = 6
/** Il faut 300 ms de voix sur les 600 dernières : un clignotant ou une porte ne suffit pas. */
const START_LOUD = 3
const START_WINDOW = 6
/** 1,4 s de silence = phrase finie (il peut chercher ses mots). */
export const END_QUIET = 14
/** 20 s au plus : une fenêtre ouverte ne doit pas garder le micro occupé pour toujours. */
const MAX_CHUNKS = 200
const HISTORY = 50
/** Sous ce volume, même sans bruit, ce n'est pas lui. */
const LOUD = 0.006
/** v1.63 : il a parlé trop bas. 0,8 s un peu au-dessus du bruit, puis 1,2 s de calme. */
const HUM = 8
const HUM_QUIET = 12

const at = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0

export type EarEvent = { type: 'start'; chunks: ArrayBuffer[] } | { type: 'voice' } | { type: 'end' } | { type: 'faint' } | null

export class CarEar {
  private levels: number[] = []
  private before: Array<{ pcm: ArrayBuffer; loud: boolean }> = []
  private said: number[] = []
  private quiet = 0
  talking = false
  private band = new VoiceBand()
  /** v1.63 : morceaux un peu au-dessus du bruit, sans jamais assez pour être sûr que c'est sa voix */
  private hum: boolean[] = []

  /** Bruit de fond : le niveau des moments les plus calmes des 5 dernières secondes. */
  private floor() { return at(this.levels, 0.15) }

  /** Nouvelle réplique. Le bruit de fond déjà appris est gardé. */
  reset() {
    this.before = []
    this.said = []
    this.quiet = 0
    this.talking = false
    this.hum = []
  }

  /** Micro fermé : on note seulement le bruit ambiant. */
  learn(pcm: ArrayBuffer): number {
    const v = loudness(this.band.run(pcm))
    this.levels.push(v)
    if (this.levels.length > HISTORY) this.levels.shift()
    return v
  }

  feed(pcm: ArrayBuffer): EarEvent {
    const v = this.learn(pcm)
    const floor = this.floor()
    if (!this.talking) {
      this.before.push({ pcm, loud: v > Math.max(LOUD, floor * 2.2) })
      if (this.before.length > BEFORE + START_WINDOW) this.before.shift()
      if (this.before.slice(-START_WINDOW).filter((b) => b.loud).length < START_LOUD) {
        this.hum.push(v > Math.max(LOUD * 0.7, floor * 1.8))
        if (this.hum.length > 30) this.hum.shift()
        if (this.hum.slice(-HUM_QUIET).some(Boolean) || this.hum.filter(Boolean).length < HUM) return null
        this.hum = []
        return { type: 'faint' }
      }
      const chunks = this.before.map((b) => b.pcm)
      this.reset()
      this.talking = true
      this.said = [v]
      return { type: 'start', chunks }
    }
    this.said.push(v)
    // silence = proche du bruit de fond, ou très en dessous de sa voix
    const loud = at(this.said, 0.8)
    this.quiet = v < Math.max(LOUD * 0.8, floor * 1.7, loud * 0.22) ? this.quiet + 1 : 0
    if (this.quiet < END_QUIET && this.said.length < MAX_CHUNKS) return { type: 'voice' }
    this.reset()
    return { type: 'end' }
  }
}
