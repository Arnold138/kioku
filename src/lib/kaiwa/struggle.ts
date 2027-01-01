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

/** v1.77 : ce qui fait baisser le palier : ni une phrase juste mais raide, ni une simple particule. */
export const graveErrors = (errs: Array<{ type?: string }>) => errs.filter((e) => e.type !== 'naturel' && e.type !== 'particule').length

/** Nombre de vraies erreurs dans une liste (les phrases justes mais raides, type « naturel », ne comptent pas). */
export const realErrors = (errs: Array<{ type?: string }>) => errs.filter((e) => e.type !== 'naturel').length

/**
 * v1.44.1 : le « code » d'Arnold. Il demande une explication en français → Sora passe en français et y reste ;
 * il dit « c'est bon » → Sora repasse en japonais et reprend la scène là où elle était.
 */
export const asksExplain = (t: string) =>
  /(en fran[cç]ais|explique|expliquer|pourquoi|r[ée]{1,2}cri[st]|r[ée]p[èe]te|redis|je (ne )?comprends? pas|j'?ai pas (bien )?compris|je n'ai pas (bien )?compris|pas compris|c'est quoi|prononc|c'est (bien |bon )?(correct|juste)|c'est bien dit|je (le )?dis bien|[çc]a veut dire|veut dire quoi|comment on (le )?dit|comment (je |on )?(le )?dis|comment [çc]a se dit|trop vite|フランス語)/i.test(t) || /c'est [çc]a\s*\?/i.test(t)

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

/**
 * v1.73.1 : « je n'ai pas dit ça », « tu m'as mal entendu » : la faute qu'on vient de lui expliquer n'est pas la sienne.
 * « Ce n'est pas ce que je voulais dire » n'en fait pas partie : là, il a bien dit la phrase.
 */
export const deniesFault = (t: string) => {
  if (/(comment|qu'?est-ce)[^.?!]{0,25}(dit|dire|dis)[^.?!]*(pas dit|mal entendu)|(ce que|qu'est-ce que) je n'?ai pas dit/i.test(t)) return false
  const s = t.replace(/[’]/g, "'").replace(/[.,!?…。、！？:「」\s]+/g, ' ')
  return /(j'?ai|je n'?ai) (jamais|pas) (dit|utilis[ée]|employ[ée]|mis) (?!bien|correctement|comme il faut|assez|juste)\S/i.test(s)
    || /(m'as|m'a|as|a) (d[ûu] )?mal (entendre|entendu)/i.test(s)
    || /([çc]a|micro|tu)( ne| n')?( m')? ?(a|as) pas (bien )?[ée]cout[ée]( correctement)?( |$)/i.test(s)
    || /言って(い)?(ない|ません)/.test(t)
}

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
  /** v1.45.6 : points faibles employés correctement dans cette phrase */
  used?: string[]
  /** v1.74 : une deuxième écoute a confirmé la faute, même si Google a écrit la phrase juste */
  sure?: boolean
  /** v1.53.1 : entendu seulement à la deuxième écoute */
  again?: boolean
  /** v1.77 : petite faute (une remarque en passant) ou vraie faute (pause). Absent = vraie faute, comme avant. */
  gravity?: 'none' | 'light' | 'heavy'
  /** v1.77 : la remarque à dire en passant. v1.78 : elle dit aussi pourquoi, et existe pour toute faute. */
  tip?: string
  /** v1.78 : une astuce pour retenir la règle, prise par le serveur dans une liste relue */
  trick?: string
  /** v1.48.1 : objectifs servis par cette phrase (n = numéro, k = nombre de phrases) */
  goals?: Array<{ n: number; k?: number }>
}

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
/** v1.66.1 : Sora parle-t-elle français ? Les exemples entre guillemets ne comptent pas. */
export const speaksFrench = (t: string) => {
  const own = t.replace(/「[^」]*」?|«[^»]*»?/g, '')
  return !JP.test(own) && /[a-zà-ÿ]{2}/i.test(own)
}

const digits = (t: string) => (t.normalize('NFKC').match(/\d+/g) ?? []).join(',')
const letters = (t: string) => [...t].sort().join('')
/**
 * v1.69.1 : la correction est-elle abîmée ? Vu le 29/12 : 「元気asuperior_error_correction_skip」, et Sora en a tiré une
 * phrase fausse. Du code, ou aucun japonais. Les vrais noms (Suica, Netflix) passent.
 */
export const broken = (c: CheckResult) => c.lang === 'ja' && c.verdict !== 'ok' && !!c.correct?.trim() && (!JP.test(c.correct) || /[_{}<>\\|]|[a-z]{12,}/i.test(c.correct))

/** v1.69.1 : il répète, mot pour mot, la dernière phrase que Sora vient de donner entre guillemets. */
export function repeatsModel(transcript: string, sora: string): boolean {
  const model = bare([...sora.matchAll(/「([^」]+)」/g)].pop()?.[1])
  return model.length >= 4 && bare(transcript) === model
}

/**
 * v1.66.1 : le correcteur a-t-il mal entendu ? Vu le 29/12 : il « corrigeait » des phrases jamais dites, et Sora
 * l'arrêtait pour rien. On compare avec la transcription de Google, qui vient d'une autre écoute.
 */
export function doubtful(c: CheckResult, transcript: string, sora = ''): boolean {
  const t = bare(transcript)
  // aucune parole transcrite, ou il parlait français : cette phrase japonaise n'existe pas
  if (!t || wantsHelp(transcript)) return true
  // Google transcrit souvent le bon mot malgré une mauvaise prononciation : là, le correcteur garde la main
  if (c.type === 'prononciation' && digits(transcript) === digits(c.correct ?? '')) return false
  // v1.69.1 : Sora vient de lui donner cette phrase, la corriger serait la contredire
  if (repeatsModel(transcript, sora)) return true
  const parts = (c.correct ?? '').split(/[。！？!?]/).map(bare).filter(Boolean)
  if (parts.length && parts.every((p) => t.includes(p))) return true
  if (c.type !== 'ordre' && letters(t) === letters(bare(c.correct))) return true
  // il a dit 11 heures, la « correction » dit 10 heures
  const a = digits(transcript), b = digits(c.correct ?? '')
  return !!a && !!b && a !== b
}

/** Une vraie erreur, petite ou grosse (depuis la v1.77, isSlip met les petites à part) : phrase en japonais, jugée incorrecte, avec une correction. */
export const needsPause = (c: CheckResult | null | undefined): c is CheckResult =>
  !!c && c.lang === 'ja' && c.verdict === 'big' && !!c.correct && !sameAsSaid(c)

/** v1.77 : petite faute (Arnold, 01/01 : « quand c'est juste une particule, il ne faut pas me compter toute la phrase de faux »). */
export const isLight = (c: CheckResult | null | undefined): c is CheckResult => needsPause(c) && c.gravity === 'light'

/** v1.78 : à partir de cette longueur, une vraie faute mérite de redire la phrase (Arnold, 01/01 : « à part quand c'est des grandes phrases »). */
export const BIG_PHRASE = 18

/**
 * Faute dite en passant : Sora explique en deux ou trois phrases et continue, sans rien faire redire.
 * v1.78 : une vraie faute aussi, si la phrase est courte. Sans gravité (serveur d'avant) : pause, comme avant.
 */
export const isSlip = (c: CheckResult | null | undefined): c is CheckResult =>
  needsPause(c) && (c.gravity === 'light' || (c.gravity === 'heavy' && bare(wrongPart(c)).length < BIG_PHRASE))

/** v1.77 : la partie de la correction qu'il n'a pas dite. De trois phrases dont une fausse, il ne redit que celle-là. */
export function wrongPart(c: { heard?: string; correct?: string }): string {
  const all = (c.correct ?? '').match(/[^。！？!?]+[。！？!?]*/g) ?? []
  const said = bare(c.heard)
  const bad = all.filter((p) => bare(p) && !said.includes(bare(p)))
  return said && bad.length && bad.length < all.length ? bad.join('').trim() : (c.correct ?? '').trim()
}

/** Un texte du correcteur que Sora peut dire : en français, pas trop long, pas abîmé. */
const sayable = (x: string | undefined, max: number) => {
  const t = (x ?? '').replace(/^\[Kioku\]/, '').replace(/\s+/g, ' ').trim()
  return /[a-zà-ÿ]{2}/i.test(t) && t.length <= max && !/[_{}<>\\|]/.test(t) ? t : ''
}
const closed = (t: string) => (/[.!?。！？]$/.test(t) ? t : `${t}.`)

/** La remarque à dire : celle du correcteur ; sinon le pourquoi (v1.78), puis la bonne phrase. */
export function slipTip(c: CheckResult): string {
  const t = sayable(c.tip, 280)
  if (t) return closed(t)
  const why = sayable(c.explain, 200)
  return `${why ? `${closed(why)} ` : ''}On dit : 「${wrongPart(c).replace(/。$/, '')}」.`
}

/** v1.78 : l'astuce pour retenir, ou rien. */
export const trickOf = (c: CheckResult | null | undefined) => {
  const t = needsPause(c) ? sayable(c.trick, 180) : ''
  return t && closed(t)
}

/** v1.78 : l'explication gardée à l'écran, dans le bilan et sous la bulle, avec l'astuce. */
export const explainOf = (c: CheckResult) => [(c.explain ?? '').trim(), trickOf(c) && `Astuce : ${trickOf(c)}`].filter(Boolean).join(' ')

/**
 * v1.77 : « N'oublie pas を : 「寿司を食べた」. いいですね！どこで？ » → la remarque en français, puis la réplique en japonais.
 * null si on ne trouve pas où l'une finit.
 */
export function splitSlip(text: string): [string, string] | null {
  const t = text.trim()
  // on ne coupe jamais entre 「 et 」, et un exemple cité n'est pas sa réponse
  const m = /^([\s\S]*[a-zà-ÿ][^a-zà-ÿ.!?。]*[.!?。]+[\s»"”]*)([^a-zà-ÿ]+)$/i.exec(t.replace(/「[^」]*」/g, (q) => '_'.repeat(q.length)))
  return m && (m[2].match(/[\u3040-\u30ff\u4e00-\u9fff]/g) ?? []).length >= 2 ? [t.slice(0, m[1].length).trim(), t.slice(m[1].length).trim()] : null
}

/** v1.78 : pendant une pause, Sora donne (ou redonne) un bout de la phrase à redire : la scène n'a pas repris. */
export function stillTeaching(text: string, correct = ''): boolean {
  if (/(redi[st]|redire|r[ée]p[èe]t|essaie|essaye|à toi|(premi[èe]re|deuxi[èe]me|seconde) partie)/i.test(text)) return true
  const jp = bare(text.replace(/「[^」]*」|«[^»]*»/g, '').replace(/^[\s\S]*[a-zà-ÿ]/i, '')).replace(/[:;»"'’]/g, '')
  return jp.length >= 2 && bare(correct).includes(jp)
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

/**
 * v1.73.1 : à la fin de la séance, transcription complète : la phrase corrigée est exactement celle qu'il avait dite.
 * S'il a dit la faute puis s'est repris tout seul, la faute reste. La prononciation aussi : Google écrit le bon mot malgré elle.
 */
export function saidRight(c: CheckResult, transcript: string): boolean {
  if (c.type === 'prononciation') return false
  const t = bare(transcript)
  const parts = (c.correct ?? '').split(/[。！？!?]/).map(bare).filter(Boolean)
  if (!parts.length || !parts.every((p) => t.includes(p))) return false
  const said = bare(c.said)
  return !said || parts.some((p) => p.includes(said)) || !t.includes(said)
}
