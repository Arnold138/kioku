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
