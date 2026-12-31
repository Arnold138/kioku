// v1.57.1 — Kioku 会話 : Sora ne s'entend plus lui-même.
// Vu dans le journal du 27/12 : le micro a repris la voix de Sora par le haut-parleur, Google l'a prise pour Arnold,
// et Sora a répondu à sa propre question. Tant que sa voix joue, le micro n'envoie que du silence, sauf si quelqu'un
// parle nettement plus fort que l'écho (Arnold peut toujours lui couper la parole).
import { copied } from './oral'
import { bare } from './struggle'

/** après la voix de Sora, le temps que le son meure dans la pièce (et le retard du Bluetooth) */
export const ECHO_TAIL = 350
/** niveau du micro au-dessus duquel c'est une vraie voix, pas l'écho */
export const BARGE = 0.15
const VOICE = 0.06
/** morceaux de 100 ms gardés : le début de sa phrase part avec le reste */
const KEEP = 8

export class EchoGuard {
  /** il a coupé la parole à Sora : le micro reste ouvert jusqu'à la fin de sa voix */
  open = false
  /** la réplique en cours a commencé pendant que Sora parlait */
  over = false
  private floor = BARGE
  private echo = 0
  private top = 0
  private kept: Array<{ pcm: ArrayBuffer; peak: number }> = []
  private lastPlay = -Infinity

  private bar() { return Math.max(this.floor, this.echo * 2) }

  /** Les morceaux à envoyer, ou null : envoyer du silence à la place. */
  /** `hold` : Sora explique une faute → rien ne la coupe, même une vraie voix (il se parle à lui-même, quelqu'un à côté). */
  feed(pcm: ArrayBuffer, peak: number, playing: boolean, now: number, hold = false): ArrayBuffer[] | null {
    if (hold) { this.open = false; this.lastPlay = now; this.kept = [...this.kept, { pcm, peak }].slice(-3); return null }
    if (playing) this.lastPlay = now
    const closed = playing || now - this.lastPlay < ECHO_TAIL
    if (!closed) {
      const kept = this.kept
      this.kept = []
      const was = this.open
      this.open = false
      // il s'est mis à parler juste à la fin, ou a dit un court « はい » : on rend le début de sa phrase
      return !was && kept.length && (peak > VOICE || kept.some((k) => k.peak > this.bar())) ? [...kept.map((k) => k.pcm), pcm] : [pcm]
    }
    if (this.open) { this.top = Math.max(this.top, peak); return [pcm] }
    this.kept.push({ pcm, peak })
    // seule la fin compte pour une réponse rapide : ce qui a joué avec la voix de Sora n'est pas à lui
    if (this.kept.length > (playing ? KEEP : 3)) this.kept.splice(0, this.kept.length - (playing ? KEEP : 3))
    const bar = this.bar()
    if (playing && this.kept.slice(-5).filter((k) => k.peak > bar).length >= 4) {
      this.open = this.over = true
      this.top = peak
      const all = this.kept.map((k) => k.pcm)
      this.kept = []
      return all
    }
    if (playing && peak <= bar) this.echo = this.echo * 0.9 + peak * 0.1
    return null
  }

  /** Ce qui est passé était la voix de Sora : la prochaine fois, il faudra parler plus fort que ça. */
  wasEcho() { this.floor = Math.min(0.5, Math.max(this.floor, this.top * 1.3)); this.open = false }
}

/** Ce que le micro a « entendu » est-il ce que Sora vient de dire ? */
export function isEcho(heard: string, sora: string): boolean {
  const a = bare(heard)
  return a.length >= 5 && (bare(sora).includes(a) || copied(heard, [sora]) >= 0.95)
}
