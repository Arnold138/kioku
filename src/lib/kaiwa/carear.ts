// v1.46.1 — Voiture : repérer le début et la fin d'une vraie phrase malgré le bruit de la route.
// C'est Kioku qui décide (et plus Gemini) : un bruit bref n'est jamais envoyé, et Sora ne peut pas être coupée.

/** Volume moyen d'un morceau de 100 ms (0 → 1). Plus fiable que le pic, qu'un simple choc fait monter. */
export function loudness(pcm: ArrayBuffer): number {
  const a = new Int16Array(pcm)
  if (!a.length) return 0
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * a[i]
  return Math.sqrt(s / a.length) / 0x8000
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

const at = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0

export type EarEvent = { type: 'start'; chunks: ArrayBuffer[] } | { type: 'voice' } | { type: 'end' } | null

export class CarEar {
  private levels: number[] = []
  private before: Array<{ pcm: ArrayBuffer; loud: boolean }> = []
  private said: number[] = []
  private quiet = 0
  talking = false

  /** Bruit de fond : le niveau des moments les plus calmes des 5 dernières secondes. */
  private floor() { return at(this.levels, 0.15) }

  /** Nouvelle réplique. Le bruit de fond déjà appris est gardé. */
  reset() {
    this.before = []
    this.said = []
    this.quiet = 0
    this.talking = false
  }

  /** Micro fermé : on note seulement le bruit ambiant. */
  learn(pcm: ArrayBuffer): number {
    const v = loudness(pcm)
    this.levels.push(v)
    if (this.levels.length > HISTORY) this.levels.shift()
    return v
  }

  feed(pcm: ArrayBuffer): EarEvent {
    const v = this.learn(pcm)
    const floor = this.floor()
    if (!this.talking) {
      this.before.push({ pcm, loud: v > Math.max(0.01, floor * 2.2) })
      if (this.before.length > BEFORE + START_WINDOW) this.before.shift()
      if (this.before.slice(-START_WINDOW).filter((b) => b.loud).length < START_LOUD) return null
      const chunks = this.before.map((b) => b.pcm)
      this.reset()
      this.talking = true
      this.said = [v]
      return { type: 'start', chunks }
    }
    this.said.push(v)
    // silence = proche du bruit de fond, ou très en dessous de sa voix
    const loud = at(this.said, 0.8)
    this.quiet = v < Math.max(0.008, floor * 1.7, loud * 0.22) ? this.quiet + 1 : 0
    if (this.quiet < END_QUIET && this.said.length < MAX_CHUNKS) return { type: 'voice' }
    this.reset()
    return { type: 'end' }
  }
}
