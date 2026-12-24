/**
 * v1.28 — Change la vitesse d'une voix sans changer sa hauteur (méthode WSOLA) :
 * on recoud de petits morceaux de 30 ms qui se recouvrent, en choisissant à chaque fois
 * celui qui s'enchaîne le mieux avec le précédent. Une voix ralentie reste naturelle, pas grave ni « robot ».
 * `speed` > 1 = plus rapide, < 1 = plus lent.
 */
export function timeStretch(x: Float32Array, sr: number, speed: number): Float32Array {
  if (!(speed > 0) || Math.abs(speed - 1) < 0.01) return x
  const N = Math.max(64, Math.round(sr * 0.03)) // un morceau
  const Hs = N >> 1 // pas de sortie (50 % de recouvrement)
  const Ha = Hs * speed // pas de lecture
  const tol = Math.max(4, Math.round(sr * 0.008)) // recherche de ±8 ms
  if (x.length < N * 2) return x
  const win = new Float32Array(N)
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
  const outLen = Math.round(x.length / speed)
  const y = new Float32Array(outLen + N)
  const w = new Float32Array(outLen + N)
  let prev = 0
  for (let k = 0, out = 0; out < outLen; k++, out += Hs) {
    const nominal = Math.round(k * Ha)
    if (nominal + N > x.length) break
    let pos = nominal
    if (k > 0) {
      const ref = prev + Hs // ce qui suivrait naturellement le morceau précédent
      let best = -Infinity
      for (let d = -tol; d <= tol; d += 2) {
        const p = nominal + d
        if (p < 0 || p + N > x.length) continue
        let c = 0
        for (let i = 0; i < N; i += 4) {
          const r = ref + i
          if (r >= x.length) break
          c += x[r] * x[p + i]
        }
        if (c > best) { best = c; pos = p }
      }
    }
    for (let i = 0; i < N; i++) {
      y[out + i] += x[pos + i] * win[i]
      w[out + i] += win[i]
    }
    prev = pos
  }
  for (let i = 0; i < y.length; i++) if (w[i] > 1e-3) y[i] /= w[i]
  return y.subarray(0, outLen)
}

/** Vitesses proposées dans l'écoute en boucle (1 = la voix telle qu'enregistrée). */
export const SPEED_MIN = 0.7
export const SPEED_MAX = 1.3
export const clampSpeed = (s: unknown): number => {
  const n = typeof s === 'number' && Number.isFinite(s) ? s : 1
  return Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, n)) * 20) / 20
}
export const speedLabel = (s: number): string =>
  Math.abs(s - 1) < 0.01 ? 'normale' : `${s < 1 ? 'plus lente' : 'plus rapide'} · ×${s.toFixed(2).replace('.', ',')}`

/**
 * v1.47 — La même méthode, morceau par morceau, pour la voix de Sora en direct (les morceaux arrivent au fil de l'eau).
 * Rend ce qui est prêt et garde environ 50 ms de côté pour bien recoudre avec le morceau suivant.
 * Le début et la fin sont le son d'origine, donc aucun clic quand on change de vitesse.
 */
export class StreamStretch {
  private readonly N: number
  private readonly H: number
  private readonly tol: number
  private readonly win: Float32Array
  private buf = new Float32Array(0)
  /** prochaine lecture, et début du dernier morceau posé (dans buf) */
  private at = 0
  private prev = -1
  private tail: Float32Array | null = null

  constructor(sr: number, readonly speed: number) {
    this.H = Math.max(32, Math.round(sr * 0.015))
    this.N = this.H * 2
    this.tol = Math.max(4, Math.round(sr * 0.008))
    this.win = new Float32Array(this.N)
    for (let i = 0; i < this.N; i++) this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / this.N)
  }

  push(x: Float32Array): Float32Array {
    const b = new Float32Array(this.buf.length + x.length)
    b.set(this.buf)
    b.set(x, this.buf.length)
    this.buf = b
    const { N, H, tol, win } = this
    const out: Float32Array[] = []
    while (Math.round(this.at) + tol + N <= b.length) {
      const nominal = Math.round(this.at)
      let pos = nominal
      if (this.prev >= 0) {
        const ref = this.prev + H // la suite naturelle du morceau précédent
        let best = -Infinity
        for (let d = -tol; d <= tol; d += 2) {
          const p = nominal + d
          if (p < 0) continue
          let c = 0
          for (let i = 0; i < H; i += 4) c += b[ref + i] * b[p + i]
          if (c > best) { best = c; pos = p }
        }
      }
      const y = new Float32Array(H)
      const tail = new Float32Array(H)
      for (let i = 0; i < H; i++) {
        y[i] = this.tail ? this.tail[i] + b[pos + i] * win[i] : b[pos + i]
        tail[i] = b[pos + H + i] * win[H + i]
      }
      this.tail = tail
      this.prev = pos
      this.at += H * this.speed
      out.push(y)
    }
    // on oublie ce qui ne servira plus
    const cut = Math.min(this.prev < 0 ? 0 : this.prev, Math.max(0, Math.round(this.at) - tol))
    if (cut > 0) { this.buf = b.slice(cut); this.at -= cut; this.prev -= cut }
    return concat(out)
  }

  /** Fin de la réplique : le reste, tel quel. */
  flush(): Float32Array {
    const rest = this.buf.slice(this.prev < 0 ? 0 : this.prev + this.H)
    this.buf = new Float32Array(0)
    this.at = 0
    this.prev = -1
    this.tail = null
    return rest
  }
}

function concat(xs: Float32Array[]): Float32Array {
  const y = new Float32Array(xs.reduce((n, x) => n + x.length, 0))
  let at = 0
  for (const x of xs) { y.set(x, at); at += x.length }
  return y
}
