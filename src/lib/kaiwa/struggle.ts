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

/**
 * v1.44.1 : le « code » d'Arnold. Il demande une explication en français → Sora passe en français et y reste ;
 * il dit « c'est bon » → Sora repasse en japonais et reprend la scène là où elle était.
 */
export const asksExplain = (t: string) =>
  /(en fran[cç]ais|explique|expliquer|pourquoi|r[ée]{1,2}cri[st]|r[ée]p[èe]te en fran|je (ne )?comprends? pas|j'?ai pas compris|c'est quoi|フランス語)/i.test(t)

export const saysDone = (t: string) =>
  /(c'?est bon|j'?ai compris|ok(ay)?\b|d'accord|on reprend|on continue|on y retourne|vas-?y|c'?est clair|わかった|わかりました|大丈夫)/i.test(t)

/** Ce que le correcteur renvoie pour une phrase d'Arnold. */
export interface CheckResult {
  heard?: string
  lang?: 'ja' | 'fr' | 'none'
  verdict?: 'ok' | 'small' | 'big'
  type?: string
  point?: string
  said?: string
  correct?: string
  correct_kana?: string
  fr?: string
  explain?: string
}

/** Une vraie erreur à expliquer tout de suite : phrase en japonais, jugée incorrecte, avec une correction. */
export const needsPause = (c: CheckResult | null | undefined): c is CheckResult =>
  !!c && c.lang === 'ja' && c.verdict === 'big' && !!c.correct

/** v1.44.1 : « on va un peu plus loin » → il veut que ça monte d'un cran. */
export const asksHarder = (t: string) =>
  /(plus loin|plus difficile|plus dur\b|augmente|monte (un peu )?le niveau|niveau au-dessus|plus compliqu)/i.test(t)

/** v1.44.1 : « plus simple », « moins vite », « trop dur » → il veut que ça redescende. */
export const asksEasier = (t: string) =>
  /(plus simple|plus facile|moins vite|plus lentement|trop dur|trop compliqu|trop vite|baisse le niveau)/i.test(t)

/** v1.44.1 : chaque séance démarre en facile (palier 2), quoi qu'il se soit passé la dernière fois. */
export const EASY_START = 2
