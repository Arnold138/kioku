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
  /(en fran[cç]ais|explique|expliquer|pourquoi|r[ée]{1,2}cri[st]|r[ée]p[èe]te|redis|je (ne )?comprends? pas|j'?ai pas (bien )?compris|je n'ai pas (bien )?compris|pas compris|c'est quoi|prononc|c'est (bien |bon )?(correct|juste)|c'est bien dit|je (le )?dis bien|[çc]a veut dire|veut dire quoi|comment on (le )?dit|comment (je |on )?(le )?dis|comment [çc]a se dit|trop vite|フランス語)/i.test(t)

/** v1.45.3 : une phrase en français (≥ 3 mots, presque pas de japonais) = il pose une question à Sora. */
export const isFrench = (t: string) => {
  const s = t.trim()
  if ((s.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) ?? []).length > 4) return false
  const words = s.match(/[a-zàâçéèêëîïôûùüœ']+/gi) ?? []
  return words.length >= 3 && /(^|[^a-zà-ü])(je|j'|tu|est|c'est|que|qu'|pas|le|la|les|une?|des?|du|comment|quoi|pourquoi|[çc]a|il|elle|on|bien|dis|dit|veut|mais|et|moi|toi)(?![a-zà-ü])/i.test(s)
}

/** v1.45.3 : il demande de l'aide (en français) → Sora s'arrête et répond en français. */
export const wantsHelp = (t: string) => asksExplain(t) || isFrench(t)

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
  /** v1.47.1 : faute qui change le sens ou empêche de comprendre (absent si le serveur est plus ancien) */
  grave?: boolean
  /** v1.45.6 : points faibles employés correctement dans cette phrase */
  used?: string[]
  /** v1.48.1 : objectifs servis par cette phrase (n = numéro, k = nombre de phrases) */
  goals?: Array<{ n: number; k?: number }>
}

/** Une vraie erreur à expliquer tout de suite : phrase en japonais, jugée incorrecte, avec une correction. */
export const needsPause = (c: CheckResult | null | undefined): c is CheckResult =>
  !!c && c.lang === 'ja' && c.verdict === 'big' && !!c.correct && !sameAsSaid(c)

/** v1.47.1 : faute grave = elle change le sens ou on ne comprend plus. Sans avis du serveur : tout sauf une particule. */
export const isGrave = (c: CheckResult) => c.grave ?? c.type !== 'particule'

/**
 * v1.47.1 : quand couper la conversation ? Une faute grave : tout de suite. Une petite faute : Sora redit la bonne
 * forme sans s'arrêter ; si la même revient dans la séance, là elle fait la pause.
 */
export class PauseRule {
  private seen = new Set<string>()

  judge(c: CheckResult | null | undefined): 'pause' | 'soft' | null {
    if (!needsPause(c)) return null
    const k = bare(c.point).replace(/particule/gi, '') || bare(c.correct)
    const again = this.seen.has(k)
    if (again) this.seen.delete(k)
    else this.seen.add(k)
    return again || isGrave(c) ? 'pause' : 'soft'
  }
}

/** v1.44.1 : « on va un peu plus loin » → il veut que ça monte d'un cran. */
export const asksHarder = (t: string) =>
  /(plus loin|plus difficile|plus dur\b|augmente|monte (un peu )?le niveau|niveau au-dessus|plus compliqu)/i.test(t)

/** v1.44.1 : « plus simple », « moins vite », « trop dur » → il veut que ça redescende. */
export const asksEasier = (t: string) =>
  /(plus simple|plus facile|moins vite|plus lentement|trop dur|trop compliqu|trop vite|baisse le niveau)/i.test(t)

/** v1.47 : il parle de la vitesse (« moins vite », « ゆっくり ») → la voix de Sora ralentit d'un cran. */
export const asksSlower = (t: string) => /(moins vite|plus lentement|trop vite|ralenti|ゆっくり)/i.test(t)

export const bare = (t = '') => t.replace(/[\s、。！？!?「」『』…・,.]/g, '')
/** v1.47 : le correcteur propose exactement ce qu'il a dit → ce n'est pas une faute (vu le 24/12 avec 「車がありますか」). */
export const sameAsSaid = (c: { heard?: string; said?: string; correct?: string }) =>
  !!bare(c.correct) && (bare(c.correct) === bare(c.heard) || bare(c.correct) === bare(c.said))

/** v1.44.1 : chaque séance démarre en facile (palier 2), quoi qu'il se soit passé la dernière fois. */
export const EASY_START = 2
