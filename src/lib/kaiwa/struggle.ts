/**
 * v1.41.1 : repère quand Arnold galère (deux tours de suite avec une vraie erreur) pour que Sora
 * s'arrête et lui explique en français, au lieu de laisser passer. Après une pause, on attend
 * au moins deux tours avant d'en redemander une, pour ne pas casser la conversation.
 */
export class StruggleWatch {
  private streak = 0
  private cooldown = 0

  /** À appeler une fois par tour d'Arnold, avec le nombre de vraies erreurs (hors « naturel »). Renvoie true s'il faut une pause. */
  turn(errors: number, soraExplained = false): boolean {
    if (this.cooldown > 0) this.cooldown--
    if (soraExplained) {
      // Sora a déjà fait la pause d'elle-même : on repart de zéro
      this.streak = 0
      this.cooldown = 2
      return false
    }
    this.streak = errors > 0 ? this.streak + 1 : 0
    if (this.streak >= 2 && this.cooldown === 0) {
      this.streak = 0
      this.cooldown = 2
      return true
    }
    return false
  }
}

/** Nombre de vraies erreurs dans une liste (les phrases justes mais raides, type « naturel », ne comptent pas). */
export const realErrors = (errs: Array<{ type?: string }>) => errs.filter((e) => e.type !== 'naturel').length
