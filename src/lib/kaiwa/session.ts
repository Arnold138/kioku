// v1.36 — Kioku 会話 : une séance de conversation, en mode Fluide (Gemini Live, voix en direct)
// ou Strict (chaque réplique vérifiée avant d'être lue).
import { call, reportUsage, KaiwaError } from './api'
import { resetTally } from './tally'
import { openMic, newAudioContext, Player, toBase64, fromBase64, toWav, rateOf, cleanVoice, type Mic } from './audio'
import { checkReply, jpLength, maxLen } from './vocab'
import { clampLevel, nextLevel, RATE_OF, slowerThan, type Jlpt, type Level, type LevelState, type Speed } from './level'
import { askedAgain, asksRepeat, GoalTracker, isBye } from './mission'
import { needFor } from './scenes'
import { EchoGuard, isEcho } from './echo'
import { STAY_EVERY, stayNote, watchOf, type Game, type Lies, type Watch } from './activities'
import { ideaTexts, isCopy, oral } from './oral'
import { startNote, emptyNote, closeNote, nextGoalNote, repeatNote, tooHardNote, silenceNote, voiceHelpNote, struggleNote, explainNote, slipNote, SLIP_CUT_NOTE, resumeNote, harderNote } from './prompt'
import { asksDeeper, deeperNote, DepthCoach, lastTold, RESUME_CHAT } from './chat'
import { backNote, threadNote, carCommand, carTalk, REVIEWING, UNHEARD, type CarCommand, chime, retryDelay, STUCK_BYTES } from './car'
import { CarEar } from './carear'
import { RoomEar } from './room'
import { hunks, withHeard } from './hear'
import { tripNote, type Take } from './trip'
import { cutAloud, aloudNote } from './aloud'
import { bare, explainOf, stillTeaching, isLight, needsPause, isSlip, slipTip, trickOf, splitSlip, graveErrors, StruggleWatch, realErrors, asksExplain, saysDone, asksHarder, asksEasier, asksSlower, sameAsSaid, wantsHelp, deniesFault, saidRight, doubtful, broken, speaksFrench, type CheckResult } from './struggle'


/** v1.45.2 : la limite gratuite de Google (quota, 429) */
export const QUOTA_RE = /quota|exhaust|rate.?limit|429|too many/i
/** v1.45.4 : du silence (PCM 16 bits à zéro), pour garder le flux audio de Gemini Live continu quand le micro est coupé. */
const silenceCache = new Map<number, string>()
function silenceB64(bytes: number): string {
  let s = silenceCache.get(bytes)
  if (!s) { s = toBase64(new ArrayBuffer(bytes)); silenceCache.set(bytes, s) }
  return s
}
function joinPcm(chunks: ArrayBuffer[]): ArrayBuffer {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0))
  let at = 0
  for (const c of chunks) { out.set(new Uint8Array(c), at); at += c.byteLength }
  return out.buffer
}

export const DROPPED_MSG = "La conversation s'est coupée pendant que tu étais sorti de l'app. Touche « Reprendre » pour continuer."
/** v1.61.1 : Kioku a réessayé, la connexion ne revient pas */
export const LOST_MSG = 'La connexion avec Sora est perdue, et elle ne revient pas toute seule. Touche « Reprendre » pour reparler avec Sora.'
/** v1.61.1 : téléphone oublié → on ne laisse pas filer ses minutes du mois */
export const IDLE_MSG = "Tu n'as rien dit depuis 5 minutes, alors j'ai mis la conversation en pause."
export const QUOTA_MSG = "Tu as atteint la limite gratuite de Google pour l'instant. Elle se recharge toute seule : réessaie un peu plus tard."

export type KaiwaMode = 'fluide' | 'strict'
export type Status = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'ended' | 'error'

export interface Line {
  id: number
  who: 'sora' | 'me'
  text: string
  /** lecture en kana (mode Strict, ou demandée pour l'affichage) */
  kana?: string
  lang?: 'ja' | 'fr'
  /** v1.38 : traduction française (mode Strict : donnée avec la réplique ; Fluide : demandée à l'affichage) */
  fr?: string
  /** mots trop difficiles repérés par Kioku */
  unknown?: string[]
  done?: boolean
  /** v1.53 : les idées qu'il avait sous les yeux en disant cette phrase */
  ideas?: string[]
  /** v1.74 : ce que le correcteur a entendu, pour montrer une particule que Google n'a pas écrite */
  heard?: string
}

export interface ErrorRec {
  type: string
  point: string
  said: string
  correct: string
  correct_kana?: string
  natural?: string
  fr: string
  explain: string
  /** v1.77 : petite faute, dite en passant : elle ne compte pas comme une phrase fausse */
  light?: boolean
}

export interface NewWord { word: string; reading: string; meaning: string }

/** v1.37 : une idée de début de phrase quand Arnold bloque. */
export interface Hint { start: string; full: string; kana: string; fr: string; point?: string; /** v1.48.1 : la phrase en kana, mot par mot */ words?: string[] }

/** v1.48.1 : la lecture avec un espace entre les mots (rōmaji lisible). Sans découpage fiable, la lecture telle quelle. */
export function hintKana(h: Hint): string {
  const w = (Array.isArray(h.words) ? h.words : []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim())
  return w.length && bare(w.join('')) === bare(h.kana) ? w.join(' ') : h.kana
}

export interface Snapshot {
  status: Status
  lines: Line[]
  level: Level
  goals: number[]
  /** v1.48.1 : objectifs comptés par Kioku pendant l'appel (et pas seulement cochés par Sora) */
  goalsSure?: boolean
  /** v1.48.1 : tous les objectifs sont atteints */
  mission?: boolean
  /** v1.48.1 : la faute affichée ; elle disparaît dès qu'il passe à une autre phrase */
  card?: ErrorRec
  /** v1.48.1 : questions reposées par Sora alors qu'il y avait déjà répondu, pour le journal */
  repeats?: number
  errors: ErrorRec[]
  successes: string[]
  facts: string[]
  newWord: NewWord | null
  elapsed: number
  maxSec: number
  /** le micro capte (mode Appuyer : bouton tenu ; Strict : écoute en cours) */
  hearing: boolean
  /** v1.40.1 : micro coupé à la main (icône micro, comme ChatGPT) */
  muted?: boolean
  /** niveau sonore du micro, 0 → 1 */
  peak: number
  error?: string
  errorKind?: KaiwaError['kind']
  summary?: string
  sceneEnded: boolean
  /** v1.37 : c'est à lui de parler et il n'a encore rien dit depuis quelques secondes */
  stuck?: boolean
  /** v1.44.1 : Sora explique en français et y reste jusqu'à ce qu'il dise « c'est bon » */
  explaining?: boolean
  /** v1.45.3 : la conversation s'est coupée pendant qu'il était sorti de l'app → bouton « Reprendre » */
  dropped?: boolean
  /** v1.37 : idées de début de phrase pour la réplique en cours */
  hints?: Hint[]
  hintsState?: 'loading' | 'error'
  /** v1.37 : toutes les idées montrées pendant la séance (pour le bilan) */
  allHints?: Hint[]
  /** v1.45.5 : temps entre la fin de sa phrase et la voix de Sora (ms), pour le journal */
  waits?: number[]
  /** v1.52.1 : temps de réponse du correcteur (ms, -1 = pas de réponse), pour le journal */
  checks?: number[]
  /** v1.53.1 : contrôles où le correcteur n'a rien entendu, et ceux rattrapés par la réécoute */
  deaf?: number
  /** v1.66.1 : ses questions en français, celles où Sora partait en japonais, et les corrections écartées (mal entendues ou trop tard) */
  asked?: number
  askedJa?: number
  doubts?: number
  /** v1.73.1 : fautes retirées du bilan, car il ne les a pas faites (pour le journal) */
  undone?: string[]
  reheard?: number
  /** v1.74, pour le journal : fautes que Google n'avait pas écrites, réécoutées et confirmées sur le total ; volume du micro */
  settled?: { n: number; ok: number }
  micro?: { floor: number; voice: number; gain: number }
  /** Voiture : réseau perdu, Kioku se reconnecte tout seul */
  offline?: boolean
  /** Voiture : il a dit « pause » ; Sora se tait jusqu'à « reprends » */
  paused?: boolean
  /** v1.47 : niveau choisi et vitesse en cours ; répliques japonaises de Sora (au total, trop longues) ; « Plus simple » demandés */
  jlpt: Jlpt
  speed: Speed
  said?: { n: number; long: number }
  eased?: number
  /** v1.46.1 (voiture) : chaque coupure et sa cause, pour le journal */
  cuts?: string[]
  /** v1.63 (voiture) : fois où il a parlé sans être compris, et phrases dites sans réseau */
  unheard?: number
  takes?: number
  /** v1.61.1 : connexions remplacées sans que ça s'entende, et ce qui a mis fin à la conversation, pour le journal */
  swaps?: string[]
  why?: 'au revoir' | 'temps' | 'bouton'
  /** v1.61.1 : il a dit au revoir ; la conversation se ferme dans quelques secondes, sauf s'il reparle */
  bye?: boolean
  /** v1.51 : relances soufflées à Sora en discussion libre, pour le journal */
  digs?: number
  /** v1.47.1 : pauses demandées par l'app, pour le journal */
  pauses?: number
  /** v1.77, pour le journal : petites fautes dites en une phrase, sans pause */
  slips?: number
  /** v1.53, pour le journal : modèle de Google, outils appelés par Sora, répliques qu'elle a redites, tours vides relancés */
  model?: string
  tools?: number
  twice?: number
  empties?: number
  /** v1.57.1 : fois où le micro avait repris la voix de Sora */
  echoes?: number
  /** explications coupées par un bruit, et reprises */
  saved?: number
  /** v1.64.1 : réflexions de Sora en anglais, coupées */
  aloud?: number
}

export interface SessionOpts {
  /** v1.40.1 : micro demandé pendant le tap (iPhone) */
  micStream?: Promise<MediaStream>
  mode: KaiwaMode
  ptt: boolean
  system: string
  runs: Set<string>
  /** v1.45.6 : ses points faibles, pour que le correcteur dise lesquels il vient de réussir */
  weak?: string[]
  /** v1.48.1 : les objectifs de la séance ; closing = scène avec une fin (v1.61.1 : Sora est prévenue quand ils sont tous atteints, mais ne conclut plus) */
  goals?: string[]
  closing?: boolean
  /** v1.49.1 : discussion libre → aucun rôle à jouer, et aucun objectif soufflé à Sora pendant l'appel */
  chat?: boolean
  /** v1.50.2 : la consigne d'ouverture de cette séance, et le rappel de ce qu'elle est (jeu, débat, scène…) */
  start?: string
  stay?: string
  /** v1.53 : séance de jeu → Kioku suit la manche */
  game?: Game | Lies
  /** Voiture : mode voiture (reconnexion automatique, ordres à la voix). Absent = comportement inchangé. */
  car?: boolean
  /** v1.63 : les phrases dites sans réseau : combien attendent, les faire corriger, noter que Sora en a parlé */
  trip?: { waiting: () => Promise<number>; correct: () => Promise<Take[]>; told: (t: Take[]) => Promise<void> }
  level: Level
  voice?: string
  /** v1.38 : aide à voix haute (voiture) : traduction dite après chaque réplique, idée de réponse dite quand il bloque */
  voiceHelp?: boolean
  /** v1.47 : niveau choisi (N5 si absent) et vitesse de la voix (Lent si absente) */
  jlpt?: Jlpt
  speed?: Speed
  onUpdate: (s: Snapshot) => void
}

/** v1.53 : une réplique finie ; pour Arnold, sans les points mis là où il cherchait ses mots */
const closeLine = (l: Line): Line => ({ ...l, done: true, ...(l.who === 'me' ? { text: oral(l.text) } : {}) })

const DEFAULT_MAX = 14 * 60
/** le temps laissé à Sora pour commencer son explication, micro fermé */
const LESSON_WAIT = 8000
/** les mots d'une vraie pause */
const PAUSE_WORDS = /(petite pause|attends|presque|je t'arr[êe]te|il faut dire|si tu veux dire)/i
/** v1.77 : après la consigne, Google met jusqu'à ce temps-là pour couper l'ancienne réplique */
const SLIP_CUT = 1500
export const CUT_NOTE = "[Kioku] Un bruit t'a coupé au milieu de ton explication : Arnold n'a rien dit et il ne l'a pas entendue en entier. Reprends-la maintenant depuis le début, en français, avec la bonne phrase japonaise, sans mentionner cette note."
/** La conversation continue d'une connexion à l'autre, 1 h au plus (v1.46 en voiture, v1.61.1 partout) */
const LONG_MAX = 60 * 60
/** v1.61.1 : après l'au revoir, le temps laissé pour changer d'avis */
const BYE_WAIT = 3500
const IDLE_MAX = 5 * 60_000
/** v1.61.1 : essais de reconnexion hors voiture (environ 45 s), puis « Reprendre » */
const MAX_TRIES = 8
/** v1.46.1 : après la voix de Sora, on laisse mourir l'écho (et le retard du Bluetooth) avant de rouvrir le micro */
const ECHO_TAIL = 500
/** le petit son « à toi » ne doit pas être pris pour sa voix */
const DING_TAIL = 250
/** Sora n'a pas réagi à sa phrase : on la renvoie, puis on refait la connexion */
const NO_REPLY = 8000

export class KaiwaSession {
  private s: Snapshot
  private o: SessionOpts
  private player = new Player()
  /** créé avec la séance, donc pendant le tap : sur iPhone, un son ou un micro lancé plus tard resterait muet */
  private micCtx = newAudioContext()
  private mic: Mic | null = null
  private ws: WebSocket | null = null
  private t0 = 0
  private tick?: ReturnType<typeof setInterval>
  private reported = 0
  private seq = 0
  private lv: LevelState
  private closed = false
  // Fluide
  private silenceTimer?: ReturnType<typeof setTimeout>
  private nudgedThisTurn = false
  private streaming = false
  private checked = new Set<number>()
  // Strict
  private history: Array<{ role: 'user' | 'model'; text: string }> = []
  private rec: ArrayBuffer[] = []
  private recOn = false
  private speechSeen = 0
  private quiet = 0
  private waitQuiet = 0
  private lastAudio: { x: Float32Array; rate: number } | null = null
  private hintSeq = 0
  private helped = false
  // v1.41.1 : quand il rate deux tours de suite, Sora s'arrête et explique en français
  private struggle = new StruggleWatch()
  private errsAtTurn = 0
  // v1.47.1 : un seul décideur pour les pauses (le correcteur)
  private judged = false
  private turnNo = 0
  // v1.48.1 : objectifs comptés en direct, consigne à donner à Sora entre deux tours, tour de la faute affichée
  private tracker: GoalTracker | null = null
  private goalDue = false
  private cardTurn = -1
  private cardHeard = false
  /** une consigne vient de demander à Sora de redire sa question : ce n'est pas une répétition */
  private repeatOk = false
  private strictNote = ''
  private lastMeTurn?: number
  // v1.44.1 : correcteur à part (audio + texte de sa dernière phrase) et mode explication
  private turnAudio: ArrayBuffer[] = []
  private meTurnText = ''
  private turnChecked = false
  // v1.44.2 : la vérification part dès qu'il se tait, et la réponse de Sora attend son verdict (2,5 s au plus)
  private checkSeq = 0
  private pending: { seq: number; done: boolean; result: CheckResult | null; sora: string; audio?: ArrayBuffer[] } | null = null
  private lastVoice = 0
  /** v1.74 : sa voix, séparée du bruit de la route, et rendue plus forte s'il parle bas */
  private room = new RoomEar()
  private spoke = false
  /** v1.45.4 : début de sa phrase, dernière réaction de Gemini, phrase déjà renvoyée une fois */
  private speechAt = 0
  private lastServer = 0
  private resent = false
  private modelStarted = false
  /** v1.45.5 : attente de cette réplique déjà mesurée ; fin de sa phrase (Pas à pas) */
  private waited = false
  private askedAt = 0
  private gated: Array<{ buf: ArrayBuffer; rate: number }> | null = null
  private gateTimer?: ReturnType<typeof setTimeout>
  private dropOld = false
  private dropTimer?: ReturnType<typeof setTimeout>
  // v1.44.2 : idées « que dire » préparées en avance, pour arriver tout de suite
  private prefetch: { seq: number; p: Promise<Hint[]> } | null = null
  private known?: string
  private turnActed = false
  /** v1.45.3 : il pose une question en français ; Sora y répond dès qu'il a fini de parler */
  private helpPending = false
  private lastCheck: CheckResult | null = null
  private explainAt = 0
  /** v1.78 : la pause vient d'une faute (il n'a rien demandé) : la scène reprend dès que sa phrase est redite */
  private fixing = false
  /** la phrase à redire, et sa dernière réplique avant la pause */
  private fix = { correct: '', line: 0 }
  private startFix(c: CheckResult | null) {
    this.fixing = true
    this.fix = { correct: c?.correct ?? '', line: this.seq }
  }
  private busy = false
  /** v1.47 : le plus haut palier où Sora peut remonter seule (il monte si Arnold demande « plus loin ») */
  private ceil: Level
  private slowedFor = -1
  private live = false
  // Voiture : fil de la conversation gardé par Google, et reconnexion en cours
  private handle?: string
  private connGen = 0
  private reconnecting = false
  private retryNow?: () => void
  /** Google va fermer la connexion : on attend la fin de la réplique en cours pour en changer sans que ça s'entende */
  private leaving?: ReturnType<typeof setTimeout>
  /** ce qu'il dit pendant le changement prévu de connexion, envoyé juste après */
  private held: ArrayBuffer[] | null = null
  // v1.46.1 (voiture) : chacun son tour. Le micro est fermé tant que Sora parle, puis se rouvre tout seul.
  private ear = new CarEar()
  private quietSince = 0
  private openAt = 0
  /** une consigne vient de partir : Sora va parler, on n'ouvre pas le micro entre-temps */
  private expectUntil = 0
  private endedAt = 0
  private stuckSince = 0
  private offTimer?: ReturnType<typeof setTimeout>
  private orderTimer?: ReturnType<typeof setTimeout>

  constructor(o: SessionOpts) {
    this.o = o
    this.lv = { level: o.level, streak: 0, misses: 0 }
    this.ceil = o.level
    if (o.game) this.game = watchOf(o.game)
    this.coach = new DepthCoach(!!o.stay)
    if (o.goals?.length) this.tracker = new GoalTracker(o.goals)
    this.player.speed = RATE_OF[o.speed ?? 'lent']
    this.s = { status: 'connecting', lines: [], level: o.level, goals: [], errors: [], successes: [], facts: [], newWord: null, elapsed: 0, maxSec: LONG_MAX, hearing: false, peak: 0, sceneEnded: false, jlpt: o.jlpt ?? 'N5', speed: o.speed ?? 'lent', ...(this.tracker ? { goalsSure: true } : {}) }
  }

  get snapshot() { return this.s }

  private set(p: Partial<Snapshot>) {
    if (this.closed && p.status !== 'ended') return
    // v1.48.1 : la pause est finie → la faute expliquée quitte l'écran
    if (p.explaining === false && this.s.explaining) p = { card: undefined, ...p }
    this.s = { ...this.s, ...p }
    if (p.explaining === false) this.fixing = false
    if ('explaining' in p) this.applyRate()
    this.o.onUpdate(this.s)
  }

  private fail(e: unknown) {
    // v1.40.1 : refus du micro par Safari → un message clair en français, avec « Réessayer »
    const denied = e instanceof Error && (e.name === 'NotAllowedError' || /not allowed by the user agent|denied permission/i.test(e.message))
    const err = e instanceof KaiwaError ? e : denied ? new KaiwaError('Le micro ne s\'est pas ouvert. Touche « Réessayer » (si ça revient, autorise le micro pour Kioku dans Réglages → Safari).', 'mic') : new KaiwaError(e instanceof Error ? e.message : String(e))
    this.set({ status: 'error', error: err.message, errorKind: err.kind })
  }

  /** À appeler depuis un tap. */
  async start() {
    try {
      // les deux réveils partent tout de suite, pendant le tap (règle de Safari)
      const wake = Promise.all([this.player.unlock(), this.micCtx.state === 'suspended' ? this.micCtx.resume().catch(() => {}) : Promise.resolve()])
      await wake
      this.t0 = this.heardAt = Date.now()
      this.tick = setInterval(() => this.onTick(), 1000)
      if (this.o.mode === 'fluide') await this.startLive()
      else await this.startStrict()
    } catch (e) {
      this.fail(e)
    }
  }

  private onTick() {
    const elapsed = Math.round((Date.now() - this.t0) / 1000)
    this.set({ elapsed })
    if (this.o.car) this.carWatch()
    // les minutes sont comptées au fil de l'eau (mode Fluide), pour que le plafond tienne même si l'app se ferme
    if (this.o.mode === 'fluide' && elapsed - this.reported >= 60) {
      const sec = elapsed - this.reported
      this.reported = elapsed
      void reportUsage(sec).catch(() => { this.reported -= sec })
    }
    if (this.closed || this.s.status === 'error') return
    // v1.61.1 : la limite de temps attend la fin de la phrase en cours (45 s au plus)
    const busy = this.s.status !== 'listening' || this.player.playing || this.spoke || this.streaming || (this.recOn && this.speechSeen >= 2)
    if (elapsed >= this.s.maxSec && (!busy || elapsed >= this.s.maxSec + 45)) void this.stop(undefined, 'temps')
    else if (!this.o.car && Date.now() - this.heardAt > IDLE_MAX) void this.stop(IDLE_MSG)
  }

  // ───────── Lignes de la conversation ─────────
  private push(who: Line['who'], text: string, extra: Partial<Line> = {}): Line {
    const line: Line = { id: ++this.seq, who, text, ...extra }
    // v1.37 : quand quelqu'un parle, les idées de la réplique précédente disparaissent
    // v1.47.1 : en Direct, une seule aide tant qu'il n'a pas parlé (l'aide elle-même est une réplique de Sora)
    if (who === (this.o.mode === 'fluide' ? 'me' : 'sora')) { this.helped = false; this.nudgedThisTurn = false }
    if (who === 'me') {
      this.repeatOk = false
      this.heardAt = Date.now()
      if (this.s.bye) this.set({ bye: undefined }) // il reparle : on reste
      // v1.53 : les idées qu'il a sous les yeux ; un petit mot avant de se lancer (« あ ») ne les fait pas oublier
      const prev = [...this.s.lines].reverse().find((l) => l.who === 'me')
      const ideas = this.s.hints && this.ideasSeen ? ideaTexts(this.s.hints) : prev && bare(prev.text).length < 4 ? prev.ideas : undefined
      if (ideas?.length) line.ideas = ideas
      // v1.48.1 : nouvelle phrase d'Arnold → la correction de la précédente disparaît (pendant une pause, elle reste pour qu'il la redise)
      if (this.s.card && !this.s.explaining && (this.turnNo !== this.cardTurn || this.cardHeard)) this.set({ card: undefined })
    }
    if (who === 'sora' || text.trim()) { this.hintSeq++; this.set({ lines: [...this.s.lines, line], stuck: false, hints: undefined, hintsState: undefined }) }
    else this.set({ lines: [...this.s.lines, line] })
    return line
  }

  private appendTo(who: Line['who'], chunk: string) {
    const lines = this.s.lines
    const last = lines[lines.length - 1]
    if (last && last.who === who && !last.done) {
      this.set({ lines: [...lines.slice(0, -1), { ...last, text: last.text + chunk }] })
    } else {
      // une nouvelle réplique : la précédente de l'autre personne est terminée
      const closedLines = last && !last.done ? [...lines.slice(0, -1), closeLine(last)] : lines
      this.s = { ...this.s, lines: closedLines }
      this.push(who, chunk)
    }
  }

  private updateLine(id: number, p: Partial<Line>) {
    this.set({ lines: this.s.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) })
  }

  // ───────── Ce que Sora note pendant la séance (outils du mode Fluide, champs du mode Strict) ─────────
  private onTool(name: string, a: Record<string, unknown>, turn = this.turnNo) {
    const str = (k: string) => (typeof a[k] === 'string' ? (a[k] as string) : '')
    if (name === 'set_level') {
      // v1.44.1 : Sora ne monte jamais d'elle-même au-dessus du niveau choisi (v1.47 : elle peut y revenir après une descente)
      const level = clampLevel(Math.min(Number(a.level), this.ceil))
      this.lv = { level, streak: 0, misses: 0 }
      this.set({ level })
    } else if (name === 'log_error') {
      const e: ErrorRec = { type: str('type') || 'particule', point: str('point'), said: str('said'), correct: str('correct'), correct_kana: str('correct_kana') || undefined, natural: str('natural') || undefined, fr: str('fr'), explain: str('explain'), ...(a.light === true ? { light: true } : {}) }
      // v1.47.1 : Sora et le correcteur notent souvent la même faute, à un détail près → une seule au bilan
      const same = (x: ErrorRec) => { const [a, b] = [bare(x.correct), bare(e.correct)].sort((p, q) => p.length - q.length); return a === b || (a.length >= 4 && b.includes(a)) }
      if (e.correct && !this.s.errors.slice(-3).some(same)) {
        this.set({ errors: [...this.s.errors, e] })
        // il a déjà commencé la phrase suivante : la faute va au bilan, pas à l'écran
        const heard = !!this.meTurnText.trim()
        if (e.type !== 'naturel' && (turn === this.turnNo || !heard)) { this.cardTurn = turn; this.cardHeard = heard; this.set({ card: e }) }
      }
    } else if (name === 'success') {
      if (str('point')) this.set({ successes: [...this.s.successes, str('point')] })
    } else if (name === 'objective_done') {
      const n = Number(a.n)
      // v1.48.1 : un objectif à plusieurs phrases se compte, Sora ne peut pas le cocher seule
      if (n >= 1 && n <= 3 && !(this.tracker && needFor(this.o.goals![n - 1] ?? '') > 1)) this.reach([n])
    } else if (name === 'new_word') {
      if (!this.s.newWord && str('word')) this.set({ newWord: { word: str('word'), reading: str('reading'), meaning: str('meaning') } })
    } else if (name === 'remember') {
      // v1.57 : au jeu du mensonge, ce qu'il dit sur lui peut être faux → jamais dans la mémoire de Sora
      if (str('fact') && !(this.o.game && 'says' in this.o.game)) this.set({ facts: [...this.s.facts, str('fact')] })
    } else if (name === 'end_scene') {
      this.set({ sceneEnded: true, summary: str('summary') || undefined })
    }
  }

  // ───────── v1.48.1 : la mission ─────────
  private reach(ns: number[]) {
    const goals = [...new Set([...this.s.goals, ...ns])].sort()
    if (goals.length === this.s.goals.length) return
    const all = this.o.goals?.length ?? 0
    this.set({ goals, ...(all && goals.length >= all ? { mission: true } : {}) })
    this.goalDue = !!all
  }

  /** Ce que Sora doit savoir : l'objectif suivant, ou « tout est rempli, il part quand il veut ». */
  private goalNote(): string | null {
    if (!this.goalDue || this.s.explaining) return null
    this.goalDue = false
    if (this.s.mission) return this.o.closing ? closeNote(!!this.o.car) : null
    if (this.o.chat) return null
    return nextGoalNote(this.o.goals!, this.s.goals)
  }

  /** v1.50.2 : toutes les quelques répliques, on redit à Sora ce que vous êtes en train de faire. */
  private stayDue(reply: string): string | null {
    if (!this.o.stay || this.s.explaining) return null
    if (this.game) return this.game.after(reply)
    return ++this.sinceStay % STAY_EVERY === 0 ? stayNote(this.o.stay) : null
  }
  private sinceStay = 0
  /** v1.53 : la manche en cours, et la règle à redire après une pause */
  private game: Watch | null = null
  private get stay() { return this.game?.rule() ?? this.o.stay }

  /** v1.53 : les idées sont-elles vraiment à l'écran (pas rabattues) ? */
  private ideasOpen = true
  private ideasSeen = false
  showIdeas(open: boolean) {
    this.ideasOpen = open
    if (open && this.s.hints?.length) this.ideasSeen = true
  }

  /**
   * v1.53 : répondre aux outils de Sora sans la faire parler deux fois. Par défaut, Google lance une nouvelle réplique à
   * chaque réponse d'outil : Sora redisait sa phrase (「せいかい！…」 deux fois, 26/12). On répond à la fin de sa réplique :
   * SILENT si elle a parlé, WHEN_IDLE si elle n'a fait qu'appeler l'outil (là, elle doit encore répondre).
   */
  private toolsDue: Array<{ id: string; name: string }> = []
  private toolTimer?: ReturnType<typeof setTimeout>
  private spokeNow = false
  /** il vient de couper Sora : la fin de tour qui suit est normale */
  private cutNow = false
  private answerTools() {
    clearTimeout(this.toolTimer)
    const due = this.toolsDue
    this.toolsDue = []
    if (!due.length || !this.ws || this.ws.readyState !== WebSocket.OPEN) return
    const scheduling = this.spokeNow ? 'SILENT' : 'WHEN_IDLE'
    this.ws.send(JSON.stringify({ toolResponse: { functionResponses: due.map((f) => ({ id: f.id, name: f.name, response: { result: 'ok' }, scheduling })) } }))
  }
  /** un modèle plus ancien attend la réponse avant de parler : on ne le laisse pas bloqué */
  private toolsSoon() {
    clearTimeout(this.toolTimer)
    this.toolTimer = setTimeout(() => { if (!this.spokeNow) this.answerTools() }, 1200)
  }
  /** v1.51 : en discussion libre, l'angle à creuser à la prochaine réplique (`ja` : Sora vient de parler japonais). */
  private coach: DepthCoach
  private digDue(reply: string, ja: boolean): string | null {
    if (!this.o.chat || this.s.explaining) return null
    // aide à voix haute : la réplique japonaise est suivie de sa traduction, ce n'est pas une explication
    const spoke = ja || (!!this.o.voiceHelp && /[\u3040-\u30ff\u4e00-\u9fff]/.test(reply))
    const n = this.coach.after(this.s.lines, spoke ? reply : null)
    if (n) this.s = { ...this.s, digs: (this.s.digs ?? 0) + 1 }
    return n
  }

  /** Donnée entre deux tours, sans faire parler Sora. */
  private sendGoal() {
    if (this.spoke || this.streaming || this.s.paused) return
    // v1.77 : une petite faute jugée trop tard ouvre la réplique suivante, jamais celle d'après
    const due = this.slipDue && !this.s.explaining && this.turnNo - this.slipDue.turn <= 1 ? this.slipDue.c : null
    this.slipDue = null
    const trick = due ? this.trick(due) : ''
    if (due) this.startSlip(true, `${slipTip(due)} ${trick}`)
    const n = [due && slipNote(due, true, trick), this.goalNote()].filter(Boolean).join(' ')
    if (n) this.sendText(n, false)
  }

  // ═════════ Mode Fluide : Gemini Live ═════════
  private async startLive() {
    resetTally()
    // v1.40 : le micro s'ouvre pendant que le jeton arrive (gain de temps, et Safari l'accepte mieux près du tap)
    const micP = openMic((pcm, peak) => {
      if (this.o.car) { this.carMic(pcm); return }
      if (this.s.muted) {
        if (this.s.peak) this.set({ peak: 0 })
        // v1.45.4 : micro coupé → on envoie du silence au lieu de rien. Gemini Live a besoin d'un flux audio
        // continu : quand il s'arrête net, sa détection de parole reste bloquée et Sora ne l'entend plus après.
        if (!this.o.ptt && this.ws && this.ws.readyState === WebSocket.OPEN && this.live) this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: silenceB64(pcm.byteLength), mimeType: 'audio/pcm;rate=16000' } } }))
        return
      }
      this.set({ peak })
      const voice = this.room.hear(pcm, peak, this.player.playing)
      if (this.held) {
        // v1.61.1 : on change de connexion → ce qu'il dit est gardé et partira juste après
        if (this.o.ptt ? !this.streaming : this.player.playing) return
        if (this.held.length < 300) this.held.push(this.room.boost(pcm))
        if (voice) { this.lastVoice = Date.now(); if (!this.spoke) { this.spoke = true; this.speechAt = this.lastVoice } }
        return
      }
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.live) return
      if (this.o.ptt && !this.streaming) return
      // v1.57.1 : tant que la voix de Sora joue, on n'envoie pas ce que le micro en reprend (sinon elle se répond)
      const loud = this.room.boost(pcm)
      const go = this.o.ptt ? [loud] : this.echo.feed(loud, peak, this.player.playing, Date.now(), this.teaching())
      if (!go) { this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: silenceB64(pcm.byteLength), mimeType: 'audio/pcm;rate=16000' } } })); return }
      // v1.44.1 : on garde l'audio de sa réplique (15 s max) pour le correcteur
      this.turnAudio.push(...go)
      if (this.turnAudio.length > 150) this.turnAudio.splice(0, this.turnAudio.length - 150)
      // v1.44.2 : il se tait depuis 1 s après avoir parlé → le correcteur part tout de suite (avant que Sora réponde)
      if (this.s.status === 'listening' && !this.s.explaining && !this.turnActed && !this.s.paused) {
        const now = Date.now()
        if (voice) {
          if (!this.spoke) this.speechAt = now
          this.lastVoice = now
          this.spoke = true
          if (this.pending) this.pending = null // il reprend la parole : on revérifiera sa phrase entière
        } else if (this.spoke && !this.pending && now - this.lastVoice > 1000) this.startCheck()
        // v1.45.4 : il a parlé, mais Gemini n'a rien entendu (ni transcription ni réponse) 4 s après → on lui
        // renvoie sa phrase en entier, une seule fois, pour que Sora réponde quand même
        if (this.spoke && !this.resent && this.lastServer < this.speechAt && this.lastVoice - this.speechAt > 600 && now - this.lastVoice > 4000) this.resendTurn()
      }
      for (const c of go) this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: toBase64(c), mimeType: 'audio/pcm;rate=16000' } } }))
      if (!this.o.ptt && voice) this.clearSilence()
    }, this.micCtx, this.o.micStream)
    // le micro est rangé dès qu'il est prêt : stop() le fermera même si la connexion échoue
    micP.then((m) => { if (this.closed) m.stop(); else this.mic = m }).catch(() => {})
    try {
      await (this.o.car ? this.withTimeout(this.connectLive(), 12_000) : this.connectLive())
    } catch (e) {
      if (!this.o.car || this.closed || !(e instanceof KaiwaError) || e.kind !== 'network') throw e
      // v1.63 : départ en zone blanche → le trajet commence sans Sora, elle arrive dès que le réseau revient
      this.connGen++
      this.mic = await micP
      void this.reconnect(false, 'départ sans réseau')
      return
    }
    this.mic = await micP
    this.live = true
    this.set({ status: 'thinking', hearing: !this.o.ptt && !this.o.car })
    this.lastServer = Date.now()
    this.begun = true
    this.sendText(startNote(!!this.o.chat, this.o.start), true)
  }

  /** v1.63 : Sora a reçu sa consigne d'ouverture (pas encore, si le trajet a démarré sans réseau) */
  private begun = false
  /** Sora relit les phrases dites sans réseau : le micro et les relances attendent */
  private reviewing = false
  /** v1.63 : sans réseau, le micro va à la révision (KaiwaCar.tsx) */
  offlineMic: ((pcm: ArrayBuffer) => void) | null = null
  /** Le petit son « à toi », pendant la révision. */
  ding() { this.signal('turn') }
  noteTake() { this.s = { ...this.s, takes: (this.s.takes ?? 0) + 1 } }

  /** v1.63 : le réseau est revenu. D'abord ses phrases dites tout seul, puis la conversation. */
  private async comeBack() {
    const ws = this.ws
    const trip = this.o.trip
    let done: Take[] = []
    if (trip && (await trip.waiting().catch(() => 0)) > 0 && !this.closed && this.ws === ws) {
      this.reviewing = true
      this.sendText(REVIEWING, true)
      const t0 = Date.now()
      done = await Promise.race([trip.correct().catch(() => []), new Promise<Take[]>((ok) => setTimeout(() => ok([]), 15_000))])
      // on laisse Sora finir sa phrase
      while (!this.closed && this.ws === ws && Date.now() - t0 < 25_000 && (this.player.playing || this.s.status !== 'listening')) await new Promise((ok) => setTimeout(ok, 200))
      this.reviewing = false
    }
    if (this.closed || this.ws !== ws) return // le réseau est reparti : ce sera pour la prochaine fois
    const said = tripNote(done)
    const next = this.begun ? backNote(this.s.lines, !!this.handle) : startNote(!!this.o.chat, this.o.start)
    this.begun = true
    this.set({ status: 'thinking', explaining: false })
    this.sendText(said ? `[Kioku] ${said}\nEnsuite seulement : ${next}` : next, true)
    if (done.length) void trip!.told(done)
  }

  /** v1.63 : on n'a pas compris → Sora le dit. Une fois par réplique, pour ne pas insister. */
  private unheardAt = -1
  private notHeard() {
    if (this.unheardAt === this.turnNo || this.s.paused) return
    this.unheardAt = this.turnNo + 1 // la demande de Sora compte elle-même pour un tour
    this.set({ unheard: (this.s.unheard ?? 0) + 1, status: 'thinking' })
    this.sendText(UNHEARD, true)
  }

  /** Demande un jeton et ouvre la connexion à Gemini (`handle` : pour reprendre la même conversation). */
  private async connectLive(handle?: string): Promise<void> {
    const gen = ++this.connGen
    let hinted = false
    const t = await call<{ wsUrl: string; setup: unknown; maxSec: number; model?: string; langs?: boolean }>('token', { langs: !this.plain, lean: true, system: this.o.system, voice: this.o.voice ?? 'Puck', ptt: this.o.ptt || !!this.o.car, resume: true, handle })
    if (gen !== this.connGen || this.closed) throw new KaiwaError('Connexion remplacée.', 'network')
    hinted = !!t.langs
    this.toolsDue = []
    this.aloud = false
    this.set({ model: t.model, maxSec: this.o.car || (t.maxSec || DEFAULT_MAX) >= DEFAULT_MAX ? LONG_MAX : this.s.elapsed + Math.max(60, t.maxSec) })
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(t.wsUrl)
      this.ws = ws
      let ready = false
      const guard = setTimeout(() => { if (!ready) reject(new KaiwaError('Gemini ne répond pas. Réessaie dans un instant.', 'network')) }, 15000)
      ws.onopen = () => ws.send(JSON.stringify(t.setup))
      ws.onerror = () => { if (!ready) { clearTimeout(guard); reject(new KaiwaError('Connexion à Gemini impossible.', 'network')) } }
      ws.onclose = (ev) => {
        clearTimeout(guard)
        if (!ready) reject(QUOTA_RE.test(ev.reason) ? new KaiwaError(QUOTA_MSG, 'capped') : new KaiwaError(`Gemini a refusé la séance${ev.reason ? ` : ${ev.reason}` : ''}.`))
        // v1.45.2 : Google coupe parce que la limite gratuite est atteinte → on le dit clairement
        else if (!this.closed && this.ws === ws) {
          if (QUOTA_RE.test(ev.reason)) this.fail(new KaiwaError(QUOTA_MSG, 'capped'))
          // Voiture : en voiture, on ne s'arrête pas, on se reconnecte
          else if (this.o.car) void this.reconnect(false, `fermée (${ev.code ?? '?'}${ev.reason ? ` ${ev.reason}` : ''})`)
          // v1.45.3 : coupée pendant qu'il était sorti de l'app → « Reprendre » au lieu du bilan
          else if (this.wasAway()) void this.stop(DROPPED_MSG)
          // v1.61.1 : avant, toute coupure de Google finissait la conversation, même au milieu de sa phrase
          else this.dropped(`fermée (${ev.code ?? '?'}${ev.reason ? ` ${ev.reason}` : ''})`)
        }
      }
      ws.onmessage = async (ev) => {
        const txt = typeof ev.data === 'string' ? ev.data : await (ev.data as Blob).text()
        let msg: Record<string, unknown>
        try { msg = JSON.parse(txt) } catch { return }
        if (msg.setupComplete && !ready) {
          ready = true
          clearTimeout(guard)
          resolve()
          return
        }
        if (this.ws === ws) this.onLive(msg)
      }
    }).catch((e) => {
      // v1.74 : Google n'accepte pas l'indication « japonais ou français » → la même connexion, sans elle
      if (!hinted || this.closed || gen !== this.connGen || (e as KaiwaError).kind !== 'other') throw e
      this.plain = true
      return this.connectLive(handle)
    })
  }
  private plain = false

  /** v1.61.1 (hors voiture) : coupure imprévue. On rouvre tout de suite ; si Google raccroche en boucle, on le dit. */
  private drops: number[] = []
  private dropped(why: string) {
    const now = Date.now()
    this.drops = [...this.drops.filter((t) => now - t < 60_000), now]
    if (this.drops.length > 3) void this.stop(LOST_MSG)
    else void this.reconnect(true, why)
  }

  /**
   * Voiture : la connexion est tombée (tunnel, zone blanche) ou Google va la fermer (au bout d'environ 10 min).
   * On en ouvre une autre et on reprend le même fil, sans que personne touche l'écran.
   */
  private async reconnect(planned: boolean, why = 'réseau') {
    if (this.reconnecting || this.closed) return
    this.reconnecting = true
    this.live = false
    clearTimeout(this.leaving)
    this.leaving = undefined
    clearTimeout(this.orderTimer)
    // changement prévu pendant qu'il parle : sa phrase repart du début sur la nouvelle connexion
    // hors voiture, c'est Google qui repère la fin de sa phrase : tant que Sora n'a pas commencé à répondre, elle repart aussi
    const midTalk = this.o.car ? this.streaming : this.spoke && !this.modelStarted
    // Sora parlait, ou allait parler : elle devra reprendre
    const owed = !this.o.car && (this.modelStarted || (this.s.status === 'thinking' && !this.spoke))
    const awaiting = planned && this.s.status === 'thinking' && this.spoke
    this.held = planned ? (midTalk ? this.turnAudio.slice() : []) : null
    clearTimeout(this.offTimer)
    this.closeCarMic()
    this.expectUntil = 0
    this.stuckSince = 0
    if (!planned) this.set({ cuts: [...(this.s.cuts ?? []), `${Math.round((Date.now() - this.t0) / 1000)} s : ${why}`] })
    if (!this.o.car) {
      this.set({ swaps: [...(this.s.swaps ?? []), `${Math.round((Date.now() - this.t0) / 1000)} s : ${why}`] })
      // sa phrase sera réécoutée en entier : sa transcription à moitié faite ne doit pas rester en double
      const last = this.s.lines[this.s.lines.length - 1]
      if (midTalk && last?.who === 'me' && !last.done) this.set({ lines: this.s.lines.slice(0, -1) })
      this.meTurnText = ''
      this.turnActed = false
      this.helpPending = false
    }
    const old = this.ws
    this.ws = null
    try { old?.close() } catch { /* déjà fermée */ }
    this.clearSilence()
    this.endModelTurn()
    this.pending = null
    if (!planned) {
      this.player.stop()
      this.turnAudio = []
      this.meTurnText = ''
      this.spoke = false
      this.set({ offline: true, status: 'connecting' })
      this.signal('lost')
    }
    for (let i = 0; !this.closed; i++) {
      await new Promise<void>((done) => {
        const t = setTimeout(done, retryDelay(i) * 1000)
        this.retryNow = () => { clearTimeout(t); done() }
      })
      if (this.closed) return
      try {
        await this.withTimeout(this.connectLive(this.handle), 12_000)
        break
      } catch (e) {
        this.connGen++ // un essai trop lent ne doit pas revenir plus tard
        const w = this.ws as WebSocket | null
        this.ws = null
        try { w?.close() } catch { /* déjà fermée */ }
        if (e instanceof KaiwaError && (e.kind === 'capped' || e.kind === 'login')) { this.reconnecting = false; this.fail(e); return }
        // le fil n'est plus valable (ou refusé) : on repart avec un résumé des dernières répliques
        if (e instanceof KaiwaError && e.kind === 'other' && /a refusé la séance/.test(e.message)) this.handle = undefined
        this.held = null
        if (!this.o.car && i + 1 >= MAX_TRIES) { this.reconnecting = false; void this.stop(LOST_MSG); return }
        if (!this.s.offline) {
          this.set({ offline: true, status: 'connecting', ...(this.o.car ? {} : { cuts: [...(this.s.cuts ?? []), `${Math.round((Date.now() - this.t0) / 1000)} s : ${why}`] }) })
          this.signal('lost')
        }
      }
    }
    this.retryNow = undefined
    this.reconnecting = false
    if (this.closed) return
    this.live = true
    this.lastServer = Date.now()
    if (!this.o.car) { this.backLive(owed); return }
    if (this.s.offline) {
      this.set({ offline: false, status: 'thinking' })
      this.signal('back')
      void this.comeBack()
    } else if (!this.handle) this.sendText(backNote(this.s.lines, false), true)
    else if (awaiting) {
      // il venait de finir sa phrase : on la renvoie, Sora n'y avait pas encore répondu
      this.endedAt = Date.now()
      this.resendTurn()
    } else {
      // changement prévu, sans coupure : on lui envoie ce qui a été dit entre-temps, et on écoute
      this.set({ status: 'listening' })
      const held: ArrayBuffer[] = this.held ?? []
      this.held = null
      this.openAt = Date.now()
      this.set({ hearing: true })
      for (const pcm of held) this.hearCar(pcm)
    }
    this.held = null
  }

  /** v1.61.1 (hors voiture) : la nouvelle connexion est prête. Sans vraie coupure, il ne doit rien remarquer. */
  private backLive(owed: boolean) {
    const held = this.held ?? []
    this.held = null
    if (this.s.offline || owed) {
      this.spoke = false
      this.turnAudio = []
      this.set({ offline: false, status: 'thinking', hearing: !this.o.ptt || this.streaming })
      this.sendText(backNote(this.s.lines, !!this.handle), true)
      return
    }
    if (!this.handle) this.sendText(threadNote(this.s.lines), false)
    this.set({ status: 'listening', hearing: !this.o.ptt || this.streaming })
    if (!this.spoke && !this.streaming) { this.armIdle(); return }
    this.resent = false
    this.turnAudio = held.slice(-150)
    if (this.o.ptt) this.sendRt({ activityStart: {} })
    for (const c of held) this.sendRt({ audio: { data: toBase64(c), mimeType: 'audio/pcm;rate=16000' } })
    if (this.o.ptt && !this.streaming) { this.sendRt({ activityEnd: {} }); this.set({ status: 'thinking' }) }
  }

  /** Google prévient avant de fermer : on change de connexion à la fin de la réplique, ou juste avant l'échéance. */
  private leaveSoon(timeLeft: unknown) {
    if (this.leaving || this.reconnecting) return
    const sec = parseFloat(String(timeLeft ?? '')) || 10
    const ms = this.s.status === 'listening' && !this.spoke ? 0 : Math.max(0, Math.min(sec - 3, 45)) * 1000
    this.leaving = setTimeout(() => { this.leaving = undefined; void this.reconnect(true, 'prévue') }, ms)
  }

  private withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return new Promise((ok, no) => {
      const t = setTimeout(() => no(new KaiwaError('Trop long.', 'network')), ms)
      p.then((v) => { clearTimeout(t); ok(v) }, (e) => { clearTimeout(t); no(e) })
    })
  }

  private signal(kind: 'lost' | 'back' | 'turn') {
    if (!this.o.car) return
    try { chime(this.micCtx, kind) } catch { /* pas de son : tant pis */ }
  }

  // ───────── v1.46.1 : voiture, chacun son tour ─────────
  /** Le micro est-il à lui ? Jamais pendant que Sora parle, réfléchit, ou va parler. */
  private carTurn(): boolean {
    if (this.player.playing || this.gated || this.reviewing) return false
    return this.s.status === 'listening' && (!!this.s.paused || Date.now() > this.expectUntil)
  }

  private closeCarMic() {
    this.ear.reset()
    this.quietSince = 0
    this.openAt = 0
    if (!this.o.car) return
    // une phrase commencée est toujours refermée, sinon Gemini attendrait la suite sans fin
    if (this.streaming) this.sendRt({ activityEnd: {} })
    this.streaming = false
    if (this.s.hearing) this.set({ hearing: false, peak: 0 })
  }

  private carMic(pcm: ArrayBuffer) {
    if (this.closed) return
    if (this.s.offline) { this.offlineMic?.(pcm); return }
    if (this.held) { if (this.held.length < 300) this.held.push(pcm); return }
    // tant que le micro est fermé, on apprend seulement le bruit de la route (jamais la voix de Sora)
    if (!this.player.playing && !this.openAt) this.ear.learn(pcm)
    if (!this.live || !this.ws || this.ws.readyState !== WebSocket.OPEN) return
    if (!this.carTurn()) { if (this.quietSince || this.openAt) this.closeCarMic(); return }
    const now = Date.now()
    if (!this.quietSince) this.quietSince = now
    if (!this.openAt) {
      if (now - this.quietSince < ECHO_TAIL) return
      this.openAt = now + (this.s.paused ? 0 : DING_TAIL)
      if (!this.s.paused) this.signal('turn')
      this.set({ hearing: true })
      return
    }
    if (now >= this.openAt) this.hearCar(pcm)
  }

  /** Micro ouvert : une vraie phrase part au fil de l'eau, un bruit bref ne part jamais. */
  private hearCar(pcm: ArrayBuffer) {
    const e = this.ear.feed(pcm)
    if (!e) return
    if (e.type === 'faint') { this.notHeard(); return }
    const now = Date.now()
    const send = (c: ArrayBuffer) => {
      this.turnAudio.push(c)
      if (this.turnAudio.length > 200) this.turnAudio.shift()
      this.sendRt({ audio: { data: toBase64(c), mimeType: 'audio/pcm;rate=16000' } })
    }
    if (e.type === 'start') {
      this.streaming = true
      this.clearSilence()
      this.pending = null
      this.turnAudio = []
      this.spoke = true
      this.speechAt = now
      this.sendRt({ activityStart: {} })
      e.chunks.forEach(send)
      return
    }
    send(pcm)
    if (e.type === 'voice') {
      // l'audio s'empile sans partir pendant 4 s (tunnel) → la connexion est morte, même si le téléphone ne le dit pas
      if ((this.ws?.bufferedAmount ?? 0) < STUCK_BYTES) this.stuckSince = 0
      else if (!this.stuckSince) this.stuckSince = now
      else if (now - this.stuckSince > 4000) void this.reconnect(false, 'audio bloqué')
      return
    }
    // phrase finie : le micro se ferme tout de suite, et la phrase entière part à Sora
    this.lastVoice = now
    this.endedAt = now
    this.set({ status: 'thinking' })
    this.closeCarMic()
    if (!this.s.explaining && !this.turnActed && !this.s.paused) this.startCheck()
  }

  private sendRt(realtimeInput: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ realtimeInput }))
  }

  /** Une fois par seconde : le micro ne doit jamais rester fermé parce que Sora n'a pas répondu. */
  private carWatch() {
    if (!this.live || this.reconnecting || this.player.playing || this.gated) return
    const now = Date.now()
    const quiet = now - Math.max(this.lastServer, this.endedAt, this.expectUntil - NO_REPLY)
    if (quiet < NO_REPLY) return
    if (this.s.status === 'speaking' || this.s.paused) { if (this.s.status !== 'listening') this.onLiveTurnDone(); return }
    if (this.s.status !== 'thinking') return
    if (quiet > NO_REPLY * 2) void this.reconnect(false, 'Sora ne répond plus')
    else if (this.spoke && !this.resent) this.resendTurn()
  }

  /** Voiture : le téléphone annonce que le réseau est coupé ou revenu (à brancher sur « offline » / « online »). */
  network(online: boolean) {
    if (!this.o.car || this.closed) return
    clearTimeout(this.offTimer)
    if (online) this.retryNow?.()
    // v1.46.1 : d'une antenne à l'autre, le téléphone annonce souvent une coupure d'une seconde. On attend 4 s,
    // et on ne se reconnecte que si Google ne donne vraiment plus signe de vie.
    else if (this.live) {
      const since = Date.now()
      this.offTimer = setTimeout(() => {
        if (this.live && navigator.onLine === false && this.lastServer < since && !this.player.playing) void this.reconnect(false, 'téléphone sans réseau')
      }, 4000)
    }
  }

  /**
   * Un ordre n'est suivi qu'après 0,8 s sans autre mot : la transcription arrive par morceaux, et « on arrête »
   * peut être le début de « on arrête la voiture ici ».
   */
  private carOrder(t: string): boolean {
    if (!this.o.car) return false
    clearTimeout(this.orderTimer)
    const c = carCommand(t)
    const useful = c && (c === 'end' || (c === 'resume') === !!this.s.paused)
    if (useful) {
      this.helpPending = false // un ordre en français n'est pas une question pour Sora
      this.orderTimer = setTimeout(() => this.obey(c), 800)
    }
    return !!useful || !!this.s.paused
  }

  private obey(c: CarCommand) {
    if (this.closed) return
    if (c === 'end') { void this.stop(); return }
    this.turnActed = true
    this.pending = null
    clearTimeout(this.gateTimer)
    this.gated = null
    this.expectUntil = 0
    this.player.stop()
    this.clearSilence()
    if (c === 'repeat') { void this.replay(); return }
    this.set(c === 'pause' ? { paused: true, status: 'listening' } : { paused: false })
    if (c === 'resume') this.sendText('[Kioku] Arnold est de retour après une pause. Dis « On reprend ! », puis redis ta dernière question en japonais. Ne mentionne pas cette note.', true)
  }

  /** v1.45.4 : Gemini n'a pas réagi à sa phrase → on la lui renvoie comme un tour complet. */
  private resendTurn() {
    this.resent = true
    const chunks = this.turnAudio.slice()
    if (chunks.length < 5 || !this.ws || this.ws.readyState !== WebSocket.OPEN) return
    if (!this.o.car && !this.o.ptt) this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }))
    this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/pcm;rate=16000', data: toBase64(joinPcm(chunks)) } }] }], turnComplete: true } }))
  }

  private sendText(text: string, turnComplete: boolean) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    // un nouvel ordre à Sora (« C'est bon », « Plus simple »…) : l'explication d'avant n'est plus à protéger
    if (turnComplete) { this.repeatOk = true; this.lesson = null }
    if (this.o.car && turnComplete) { this.expectUntil = Date.now() + NO_REPLY; this.closeCarMic() }
    this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete } }))
  }

  /**
   * L'explication en cours (Arnold, 30/12 : « il entend ce que je dis sans faire exprès et je n'entends pas ses
   * explications »). Tant qu'elle n'est pas finie, le micro n'envoie que du silence. Les boutons, eux, marchent toujours.
   * `on` : sa voix a commencé ; `again` : déjà relancée une fois après une coupure.
   */
  private lesson: { from: number; on: boolean; again: boolean } | null = null
  private teaching(): boolean {
    // v1.78 : la partie en français d'une remarque aussi, pas la réponse en japonais qui suit
    if (this.remark && !this.o.ptt && this.player.playing && Date.now() < this.remark.until) return true
    if (!this.s.explaining || this.o.ptt) return false
    // elle prépare son explication, puis elle parle (français compris dans ses réponses suivantes)
    return this.player.playing || (this.modelStarted && !this.dropOld) || (!!this.lesson && !this.lesson.on && Date.now() - this.lesson.from < LESSON_WAIT)
  }
  /** v1.78 : la remarque en cours, et jusqu'à quand dure à peu près sa partie en français (0 : pas commencée). */
  private remark: { ms: number; until: number; again: boolean } | null = null
  private resumeRemark(): boolean {
    const r = this.remark
    if (!r?.until || Date.now() >= r.until || r.again || this.s.explaining || this.o.ptt || this.o.car) return false
    const last = this.s.lines[this.s.lines.length - 1]
    if (last?.who === 'me' && !last.done) this.set({ lines: this.s.lines.slice(0, -1) })
    this.sendText(SLIP_CUT_NOTE, true)
    this.remark = { ...r, until: 0, again: true }
    this.slip = { at: Date.now(), on: false }
    this.turnActed = true
    this.set({ status: 'thinking', saved: (this.s.saved ?? 0) + 1 })
    return true
  }
  /** Un mot parti juste avant l'explication l'a quand même coupée : elle la reprend, une seule fois. */
  private resumeLesson(): boolean {
    const l = this.lesson
    if (!l?.on || l.again || !this.s.explaining || this.o.ptt || this.o.car) return false
    const last = this.s.lines[this.s.lines.length - 1]
    if (last?.who === 'me' && !last.done) this.set({ lines: this.s.lines.slice(0, -1) })
    this.sendText(CUT_NOTE, true)
    this.lesson = { from: Date.now(), on: false, again: true }
    this.explainAt = Date.now()
    this.set({ status: 'thinking', saved: (this.s.saved ?? 0) + 1 })
    return true
  }

  private echo = new EchoGuard()
  /**
   * v1.57.1 : un écho plus fort que prévu est quand même passé. Sora commence à répondre à sa propre phrase :
   * on retire la fausse réplique d'Arnold, on n'entend pas la réponse, et on lui dit d'attendre.
   */
  private dropEcho() {
    const lines = this.s.lines
    const i = lines.length - 1
    const sora = [...lines].reverse().find((l) => l.who === 'sora')
    if (!this.echo.over || lines[i]?.who !== 'me' || !sora || !isEcho(lines[i].text, sora.text)) return
    this.echo.over = false
    this.echo.wasEcho()
    this.set({ lines: lines.slice(0, -1), echoes: (this.s.echoes ?? 0) + 1 })
    this.selfTalk = true
    this.pending = null
    this.turnAudio = []
    this.spoke = false
    this.meTurnText = ''
    this.sendText("[Kioku] Le micro a repris ta propre voix : Arnold n'a rien dit. Oublie cette réplique et ta réponse, et attends sa vraie réponse à ta dernière question. Ne réponds pas à cette note.", false)
  }
  /** le tour en cours est une réponse de Sora à elle-même : ni son, ni texte */
  private selfTalk = false

  /**
   * v1.64.1 : Google envoie parfois la réflexion de Sora à la place de sa réplique. On garde le japonais du début,
   * et le reste du tour n'est ni affiché ni entendu. « tout » : rien n'était pour Arnold.
   */
  private aloud: false | 'fin' | 'tout' = false
  private hushAloud() {
    const last = this.s.lines[this.s.lines.length - 1]
    const kept = last?.who === 'sora' && !last.done ? cutAloud(last.text) : null
    if (kept === null) return
    this.aloud = kept ? 'fin' : 'tout'
    const lines = this.s.lines.slice(0, -1)
    this.set({ lines: kept ? [...lines, { ...last, text: kept }] : lines, aloud: (this.s.aloud ?? 0) + 1 })
    if (kept) return
    this.player.stop()
    if (this.gated) this.gated = []
  }

  private onLive(msg: Record<string, unknown>) {
    const sc = msg.serverContent as Record<string, unknown> | undefined
    if (sc) {
      if (sc.modelTurn || sc.outputTranscription) this.dropEcho()
      if (sc.inputTranscription || sc.modelTurn || sc.turnComplete || sc.interrupted) this.lastServer = Date.now()
      const parts = ((sc.modelTurn as { parts?: Array<{ inlineData?: { data: string; mimeType?: string } }> } | undefined)?.parts) ?? []
      for (const p of parts) {
        if (p.inlineData?.data) {
          this.spokeNow = true
          // v1.44.2 : la fin d'une réponse coupée pour une correction ne doit pas s'entendre
          if (this.dropOld || this.s.paused || this.selfTalk || this.aloud) continue
          // v1.46.1 : en voiture, Sora ne parle jamais par-dessus sa phrase
          if (this.o.car && this.streaming) continue
          if (!this.modelStarted) {
            this.modelStarted = true
            if ((this.spoke || this.meTurnText.trim()) && !this.pending && !this.s.explaining && !this.turnActed) this.startCheck()
            // la réponse de Sora attend le verdict du correcteur : une faute est reprise avant qu'elle enchaîne
            if (this.pending && !this.pending.done) {
              this.gated = []
              clearTimeout(this.gateTimer)
              this.gateTimer = setTimeout(() => this.releaseGate(), 2500)
            }
          }
          const buf = fromBase64(p.inlineData.data)
          const rate = rateOf(p.inlineData.mimeType ?? '')
          if (this.gated) { this.gated.push({ buf, rate }); continue }
          this.expectUntil = 0
          // les tout premiers instants peuvent encore être la fin de sa réplique d'avant
          if (this.lesson && Date.now() - this.lesson.from > 700) this.lesson.on = true
          if (this.slip && Date.now() - this.slip.at > 300) {
            this.slip.on = true
            if (this.remark && !this.remark.until) this.remark.until = Date.now() + this.remark.ms
          }
          this.player.push(buf, rate)
          this.noteWait()
          if (this.s.status !== 'speaking') this.set({ status: 'speaking' })
          this.clearSilence()
        }
      }
      const out = (sc.outputTranscription as { text?: string } | undefined)?.text
      if (out) { this.spokeNow = true; this.replyNow += out }
      if (out && !this.s.paused && !(this.slip && this.dropOld) && !this.selfTalk && !this.aloud) { this.appendTo('sora', out); this.hushAloud() }
      const inp = (sc.inputTranscription as { text?: string } | undefined)?.text
      // le bruit qui vient de couper l'explication, transcrit après coup : ce n'est pas une phrase à lui
      if (inp && !(this.lesson?.again && !this.lesson.on) && !(this.remark?.again && !this.remark.until && this.slip && Date.now() - this.slip.at < LESSON_WAIT)) {
        this.selfTalk = false
        this.appendTo('me', inp)
        this.clearSilence()
        this.meTurnText += inp
        this.heardIn[this.turnNo] = (this.heardIn[this.turnNo] ?? '') + inp
        if (deniesFault(this.meTurnText)) this.undoFault()
        this.onHeard(this.meTurnText)
      }
      if (sc.interrupted) {
        this.aloud = false
        // v1.40 : il a coupé la parole à Sora, comme dans un vrai appel → elle se tait tout de suite et l'écoute
        this.player.stop()
        const last = this.s.lines[this.s.lines.length - 1]
        if (last && last.who === 'sora' && !last.done) this.updateLine(last.id, { done: true })
        this.spokeNow = true // sa réplique est coupée : rien à relancer
        this.answerTools()
        this.spokeNow = false
        this.cutNow = true
        this.set({ status: 'listening' })
        this.meTurnText = ''
        this.helpPending = false
        this.turnChecked = false
        this.turnActed = false
        this.endModelTurn()
        if (this.slip && Date.now() - this.slip.at < SLIP_CUT) {
          // c'était encore l'ancienne réplique : la remarque n'a pas commencé
          this.slip.on = false
          if (this.remark) this.remark.until = 0
          if (last && last.who === 'sora' && !this.checked.has(last.id)) this.set({ lines: this.s.lines.filter((l) => l.id !== last.id) })
        }
        if (this.resumeLesson() || this.resumeRemark()) return
      }
      if (sc.turnComplete) {
        if (this.lesson?.on) this.lesson = null
        this.selfTalk = false
        const lost = this.aloud === 'tout'
        this.aloud = false
        if (lost) this.spokeNow = false
        if (!this.gated) this.player.flush()
        // v1.53 : Google finit parfois son tour sans rien dire alors qu'il a bien entendu Arnold → on redemande, une fois
        const empty = !this.spokeNow && !this.cutNow && Date.now() - this.lastVoice > 800 && !this.toolsDue.length && !this.nudgedEmpty && (lost || !!this.meTurnText.trim()) && !this.turnActed && !this.helpPending && !this.s.paused && !(this.o.car && this.streaming)
        this.answerTools()
        this.spokeNow = false
        this.cutNow = false
        if (empty) {
          this.nudgedEmpty = true
          this.set({ status: 'thinking', empties: (this.s.empties ?? 0) + 1 })
          this.sendText((lost ? aloudNote : emptyNote)(oral(this.meTurnText.trim())), true)
        } else { this.nudgedEmpty = false; this.onLiveTurnDone() }
      }
    }
    const tc = msg.toolCall as { functionCalls?: Array<{ id: string; name: string; args?: Record<string, unknown> }> } | undefined
    if (tc?.functionCalls?.length) {
      for (const f of tc.functionCalls) this.onTool(f.name, f.args ?? {})
      this.set({ tools: (this.s.tools ?? 0) + tc.functionCalls.length })
      this.toolsDue.push(...tc.functionCalls)
      this.toolsSoon()
    }
    const ru = msg.sessionResumptionUpdate as { resumable?: boolean; newHandle?: string } | undefined
    if (ru?.resumable && ru.newHandle) this.handle = ru.newHandle
    // v1.61.1 : Google ferme chaque connexion au bout d'environ 10 min. On en change, la conversation continue.
    if (msg.goAway) this.leaveSoon((msg.goAway as { timeLeft?: string }).timeLeft)
  }

  /**
   * v1.77 : Sora dit une petite faute en passant (français), puis répond (japonais), dans la même réplique.
   * `on` : cette réplique a commencé (avant, c'est encore la fin de celle qu'on vient de couper).
   */
  private slip: { at: number; on: boolean } | null = null
  private slipDue: { c: CheckResult; turn: number } | null = null
  private startSlip(on: boolean, said = '') {
    // environ 14 signes par seconde en français
    this.remark = said ? { ms: said.length * 70, until: 0, again: false } : null
    this.slip = { at: Date.now(), on }
    this.set({ slips: (this.s.slips ?? 0) + 1 })
  }
  /** v1.78 : les fautes déjà dites en passant : elles ne comptent pas comme « il galère » */
  private told = new Set<string>()
  private tricks = new Set<string>()
  /** v1.78 : la même astuce n'est dite qu'une fois par conversation */
  private trick(c: CheckResult): string {
    const t = trickOf(c)
    if (!t || this.tricks.has(t)) return ''
    this.tricks.add(t)
    return t
  }
  private saySlip(c: CheckResult, turn: number) {
    this.turnActed = true
    this.told.add(c.correct ?? '')
    // il a déjà entendu (le début de) sa réponse : on ne la coupe pas pour si peu. Retenue en entier, elle n'a pas été entendue.
    const held = !!this.gated
    if (!held && (turn !== this.turnNo || this.modelStarted)) {
      this.slipDue = { c, turn }
      if (turn !== this.turnNo) { this.turnActed = false; this.sendGoal() }
      return
    }
    this.dropReply()
    // sa réponse, jamais entendue, quitte l'écran : elle va la refaire après la remarque
    const last = this.s.lines[this.s.lines.length - 1]
    if (last?.who === 'sora' && (held || !this.checked.has(last.id))) this.set({ lines: this.s.lines.slice(0, -1) })
    this.clearSilence()
    const trick = this.trick(c)
    this.startSlip(false, `${slipTip(c)} ${trick}`)
    this.set({ status: 'thinking', stuck: false, hints: undefined, hintsState: undefined })
    this.sendText(slipNote(c, false, trick), true)
  }

  private nudgedEmpty = false
  private onLiveTurnDone() {
    if (this.slip && !this.slip.on && Date.now() - this.slip.at < LESSON_WAIT) {
      // la réplique coupée se termine : rien à envoyer ici, ça couperait la remarque
      this.endModelTurn()
      this.set({ status: 'thinking' })
      return
    }
    // une remarque dite d'elle-même compte pareil, sauf si elle fait redire (là, c'est une vraie pause)
    // v1.78 : après une phrase redite, « Voilà ! », puis le japonais : la scène a repris
    const redone = this.fixing && this.s.lines.some((l) => l.who === 'me' && l.id > this.fix.line)
    const own = this.s.explaining && !redone ? undefined : [...this.s.lines].reverse().find((x) => x.who === 'sora' && !this.checked.has(x.id))
    const slip = !!this.slip || (!!own && !PAUSE_WORDS.test(own.text) && !/(redis|r[ée]p[èe]te)/i.test(own.text) && !(this.fixing && stillTeaching(own.text, this.fix.correct)) && !!splitSlip(own.text))
    this.slip = null
    if (this.remark && !this.remark.until && !this.gated) this.remark = null // elle n'a rien dit
    if (slip) {
      // la remarque et la réponse deviennent deux répliques : la traduction et les mots à toucher marchent sur la réponse
      const l = [...this.s.lines].reverse().find((x) => x.who === 'sora' && !this.checked.has(x.id))
      const two = l && splitSlip(l.text)
      if (l && two) {
        this.checked.add(l.id)
        this.set({ lines: this.s.lines.flatMap((x) => (x.id === l.id ? [{ ...x, text: two[0], lang: 'fr' as const, done: true }, { id: ++this.seq, who: 'sora' as const, text: two[1] }] : [x])) })
      }
    }
    const lines = this.s.lines
    const last = [...lines].reverse().find((l) => l.who === 'sora' && !this.checked.has(l.id))
    if (last) {
      this.checked.add(last.id)
      const text = last.text.trim()
      const ja = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text) && !/[a-zA-Zàéèç]{4,}/.test(text)
      const c = ja ? checkReply(text, this.s.level, this.o.runs, this.s.newWord ? [this.s.newWord.word] : [], this.o.chat) : null
      this.updateLine(last.id, { done: true, lang: ja ? 'ja' : 'fr', unknown: c?.unknown.length ? c.unknown : undefined })
      // v1.44.1 : l'écran suit la langue de Sora (français = explication en cours, japonais = scène reprise)
      // v1.63 : en voiture, chaque réplique est suivie de sa traduction. Elle passait pour une explication, et le
      // correcteur restait éteint pendant tout le trajet.
      // v1.78 : hors voiture aussi, avec l'aide à voix haute
      const scene = (ja && !(this.fixing && stillTeaching(text, this.fix.correct))) || slip || ((!!this.o.car || !!this.o.voiceHelp) && (!this.fixing || (redone && !stillTeaching(text, this.fix.correct))) && carTalk(text))
      if (text && !this.reviewing && Date.now() - this.explainAt > 4000 && !!this.s.explaining === scene) this.set({ explaining: !scene })
      this.countSaid(text)
      const prior = lines[lines.findIndex((l) => l.id === last.id) - 1]
      if (prior?.who === 'sora' && bare(prior.text) && (bare(text).startsWith(bare(prior.text)) || bare(prior.text).startsWith(bare(text)))) this.s = { ...this.s, twice: (this.s.twice ?? 0) + 1 }
      // v1.48.1 : elle a reposé une question déjà répondue → on lui rappelle la réponse, pour qu'elle avance
      const before = lines.slice(0, lines.findIndex((l) => l.id === last.id))
      const again = ja && !this.s.explaining && !this.repeatOk && !asksRepeat([...before].reverse().find((l) => l.who === 'me')?.text ?? '') ? askedAgain(before, text, this.o.chat) : null
      if (again) { this.set({ repeats: (this.s.repeats ?? 0) + 1 }); this.sendText(repeatNote(again.q, again.answer, false, this.o.chat), false) }
      if (c && !c.ok) this.sendText(tooHardNote(c.unknown, c.tooLong, c.questions, this.s.level, false, this.o.chat), false)
      // v1.41.1 : erreurs notées par Sora pendant ce tour ; deux tours ratés de suite → pause en français tout de suite
      // v1.47.1 : si le correcteur a jugé cette phrase, c'est lui qui décide ; sinon (réseau, quota) ce filet reste là
      const errs = this.judged ? 0 : realErrors(this.s.errors.slice(this.errsAtTurn).filter((e) => !e.light && !this.told.has(e.correct)))
      this.errsAtTurn = this.s.errors.length
      const heardMe = lines.some((l) => l.who === 'me' && l.id > (this.lastMeTurn ?? -1))
      if (heardMe) {
        this.lastMeTurn = Math.max(...lines.filter((l) => l.who === 'me').map((l) => l.id))
        if (this.struggle.turn(errs, !scene)) {
          this.sendText(struggleNote(this.s.level), true)
          this.slip = { at: Date.now(), on: false } // v1.78 : une courte explication, puis le japonais, comme une remarque
        } else {
          // elle vient de se répéter : « creuse encore » dirait le contraire de la consigne déjà partie
          const dig = () => { const n = this.digDue(text, ja); return again ? null : n }
          const stay = this.stayDue(text) ?? dig()
          if (stay) this.sendText(stay, false)
        }
      }
    }
    this.showHeard(this.turnNo)
    this.turnNo++
    this.judged = false
    this.set({ status: 'listening' })
    const bye = !this.s.explaining && isBye(this.meTurnText)
    // v1.66.1 : Sora a déjà fini de répondre à sa question, mais en japonais → elle la reprend en français
    const question = this.helpPending && !this.turnActed && !this.s.explaining && !speaksFrench(this.replyNow) ? this.meTurnText.trim() : ''
    this.replyNow = ''
    // v1.44.1 : nouvelle réplique d'Arnold à venir
    if (!(this.o.car && this.streaming)) { this.turnAudio = []; this.spoke = false }
    if (!this.echo.open) this.echo.over = false
    this.meTurnText = ''
    this.helpPending = false
    this.turnChecked = false
    this.turnActed = false
    this.waited = false
    this.resent = false
    this.modelStarted = false
    if (this.dropOld) { this.dropOld = false; clearTimeout(this.dropTimer) }
    if (bye) { this.sayBye(); return }
    if (question) { this.answerHelp(question, true); return }
    if (this.leaving) { clearTimeout(this.leaving); this.leaving = undefined; void this.reconnect(true, 'prévue'); return }
    this.sendGoal()
    this.armIdle()
  }

  /** v1.61.1 : il a dit au revoir et Sora a répondu → on raccroche après sa voix, sauf s'il reparle ou touche « Continuer ». */
  private heardAt = 0
  private byeTimer?: ReturnType<typeof setInterval>
  private sayBye() {
    this.clearSilence()
    this.set({ bye: true })
    let since = Date.now()
    clearInterval(this.byeTimer)
    this.byeTimer = setInterval(() => {
      if (this.closed || !this.s.bye) { clearInterval(this.byeTimer); return }
      const now = Date.now()
      const talking = this.streaming || now - this.lastVoice < 2500 || (this.recOn && this.speechSeen >= 2) || (this.o.ptt && this.s.hearing)
      if (this.player.playing || talking || this.s.status !== 'listening') since = now
      else if (now - since >= BYE_WAIT) void this.stop(undefined, 'au revoir')
    }, 250)
  }
  keepTalking() {
    if (this.closed || !this.s.bye) return
    this.set({ bye: undefined })
    if (this.o.mode === 'fluide') this.armIdle()
  }

  /** Il ne dit rien : les idées, puis une relance. */
  private armIdle() {
    // v1.37 : Sora attend qu'il ait fini de chercher ses mots. Après 7 s sans rien dire, les idées de début
    // de phrase apparaissent ; Sora ne relance (plus simplement) qu'après 40 s, et seulement en mode Libre.
    const wait = (ms: number, then: () => void) => {
      this.clearSilence()
      this.silenceTimer = setTimeout(() => {
        if (this.player.playing || this.reviewing || (this.o.car && this.streaming)) return wait(ms, then)
        if (this.s.status !== 'listening' || this.s.paused) return
        then()
      }, ms)
    }
    // v1.52.2 : les idées ne sont demandées que s'il se tait depuis 2 s (avant : à chaque réplique de Sora, même
    // quand il répondait tout de suite). Elles s'affichent toujours après 4 s.
    // v1.46.1 : en voiture, on lui laisse le temps (Sora ne doit pas reprendre la parole quand il réfléchit)
    wait(this.o.car ? 7000 : 2000, () => {
      if (!this.s.explaining && !this.o.car) this.prefetchHints()
      wait(2000, () => this.onStuck(wait))
    })
  }

  /** Il ne dit rien depuis un moment : les idées s'affichent, puis une seule relance de Sora. */
  private onStuck(wait: (ms: number, then: () => void) => void) {
    this.set({ stuck: true })
    // v1.38 : aide à voix haute → Sora lui souffle en français ce qu'il pourrait dire
    if (this.o.voiceHelp && !this.helped) {
      this.helped = true
      this.sendText(voiceHelpNote(this.s.level), true)
      return
    }
    if (!this.o.ptt) {
      wait(33000, () => {
        // v1.48.1 : une seule relance tant qu'il se tait ; jamais pendant une pause, ni une fois la mission finie
        if (this.nudgedThisTurn || this.s.explaining || (this.s.mission && this.o.closing)) return
        this.nudgedThisTurn = true
        this.sendText(silenceNote(this.s.level), true)
      })
    }
  }

  /** v1.47 : combien de répliques de Sora dépassent la longueur du niveau (français mis à part), pour le journal. */
  private countSaid(text: string) {
    const jp = text.replace(/[^\u3040-\u30ff\u3400-\u9fff\u3005]+/g, '')
    if (!jp || this.s.explaining) return
    const p = this.s.said ?? { n: 0, long: 0 }
    this.s = { ...this.s, said: { n: p.n + 1, long: p.long + (jpLength(jp) > maxLen(this.s.level, this.o.chat) ? 1 : 0) } }
  }

  /** v1.45.5 : mesure de la réactivité, sans redessiner l'écran. */
  private addWait(ms: number) { this.s = { ...this.s, waits: [...(this.s.waits ?? []), ms] } }
  private noteWait() {
    if (this.waited || !this.spoke) return
    this.waited = true
    this.addWait(Date.now() - this.lastVoice)
  }

  private clearSilence() {
    if (this.silenceTimer) clearTimeout(this.silenceTimer)
    this.silenceTimer = undefined
  }

  // ═════════ Mode Strict : réplique écrite, vérifiée, puis lue ═════════
  private async startStrict() {
    resetTally()
    this.mic = await openMic((pcm, peak) => this.onStrictAudio(pcm, peak), this.micCtx, this.o.micStream)
    await this.strictTurn({})
  }

  private onStrictAudio(pcm: ArrayBuffer, peak: number) {
    if (this.s.muted) { if (this.s.peak) this.set({ peak: 0 }); return }
    this.set({ peak })
    if (!this.recOn) return
    this.rec.push(pcm)
    if (this.o.ptt) return
    // v1.37 : mode Libre plus patient. La fin de ta phrase = 2,2 s de silence après avoir parlé (tu peux chercher
    // tes mots) ; rien pendant 7 s → les idées apparaissent ; Sora ne relance qu'après 45 s de silence.
    if (peak > 0.05) { this.speechSeen++; this.quiet = 0; if (this.s.stuck) this.set({ stuck: false }) } else this.quiet++
    if (this.speechSeen >= 2 && this.quiet >= 22) void this.finishListening(false)
    else if (this.speechSeen < 2) {
      this.waitQuiet++
      if (this.waitQuiet === 20 && !this.s.explaining) this.prefetchHints() // v1.52.2 : seulement s'il hésite
      if (this.waitQuiet === 40) { this.set({ stuck: true }); if (this.o.voiceHelp) void this.voiceHint() }
      if (this.waitQuiet >= 450) void this.finishListening(true)
    }
    if (this.rec.length >= 400) void this.finishListening(false) // 40 s au plus
  }

  private listen() {
    this.rec = []
    this.speechSeen = 0
    this.quiet = 0
    this.waitQuiet = 0
    this.recOn = !this.o.ptt
    this.set({ status: 'listening', hearing: this.recOn })
    // mode Appuyer : il réfléchit tranquillement, les idées viennent au bout de 7 s
    if (this.o.ptt) {
      if (!this.s.explaining) this.prefetchHints()
      this.clearSilence()
      this.silenceTimer = setTimeout(() => {
        if (this.s.status !== 'listening' || this.s.hearing) return
        this.set({ stuck: true })
        if (this.o.voiceHelp) void this.voiceHint()
      }, 4000)
    }
  }

  private async finishListening(silent: boolean) {
    if (!this.recOn || this.busy) return
    this.recOn = false
    this.set({ hearing: false })
    const chunks = this.rec
    this.rec = []
    if (silent || !chunks.length) await this.strictTurn({ silent: true })
    else {
      this.askedAt = Date.now()
      await this.strictTurn({ wav: toWav(chunks), sec: chunks.length / 10 })
    }
  }

  private async strictTurn(t: { wav?: ArrayBuffer; sec?: number; silent?: boolean; note?: string }) {
    if (this.closed) return
    this.busy = true
    if (t.wav) this.turnNo++
    this.set({ status: 'thinking' })
    try {
      const lvlNote = `[Kioku] Palier à utiliser pour ta réplique : ${this.lv.level}.`
      const base = t.silent ? `[Kioku] Arnold n'a rien dit depuis 10 secondes. ${lvlNote}` : t.note ? `${t.note} ${lvlNote}` : lvlNote
      const explaining = this.s.explaining && this.fixing && !t.note
        ? "[Kioku] PAUSE en cours : Arnold vient de redire la phrase, ou te pose une question. Une question : réponds en français. S'il reste une deuxième partie à lui faire dire : donne-la, avec son explication en français. Sinon, bien dite ou non, reprends la scène en japonais : toute ta réplique est en japonais. " + (this.fix.correct ? `La phrase entière : 「${this.fix.correct}」. ` : '')
        : this.s.explaining ? "[Kioku] MODE EXPLICATION en cours : réponds en français. Si Arnold dit « c'est bon » (ou « j'ai compris », « on reprend »), repasse en japonais et reprends la scène là où elle s'était arrêtée. " : ''
      const text = explaining + (this.strictNote ? `${this.strictNote} ${base}` : base)
      this.strictNote = ''
      const audio = t.wav ? toBase64(t.wav) : undefined
      // v1.44.1 : le correcteur écoute sa phrase en même temps (pas de temps perdu quand tout va bien)
      const sora = this.history.filter((h) => h.role === 'model').pop()?.text ?? ''
      const [r0, chk0] = await Promise.all([
        call<StrictReply>('strict', { system: this.o.system, history: this.history, audio, mime: 'audio/wav', text, sec: Math.round((t.sec ?? 0) + 6) }),
        audio && !this.s.explaining ? call<CheckResult>('check', { audio, mime: 'audio/wav', sora, level: this.lv.level, jlpt: this.s.jlpt, weak: this.o.weak, goals: this.o.goals }).catch(() => null) : Promise.resolve(null),
      ])
      let r = r0
      let remark = ''
      let light = false
      this.countGoals(chk0, this.turnNo)
      const chk = chk0 && broken(chk0) ? null : chk0
      const wrong = !this.s.explaining && needsPause(chk)
      const heard = oral((r.heard ?? '').trim())
      if (this.s.explaining && deniesFault(heard)) this.undoFault()
      if (this.s.explaining && heard && saysDone(heard) && !asksExplain(heard)) this.set({ explaining: false })
      // v1.78 : Sora a repris en japonais → la pause est finie, comme en Direct
      if (this.s.explaining && !t.note && t.wav && r.lang !== 'fr' && !(this.fixing && stillTeaching(r.reply, this.fix.correct))) this.set({ explaining: false })
      if (!this.s.explaining && !t.note && heard && wantsHelp(heard)) {
        // v1.45.3 : il pose une question en français → Sora y répond vraiment, en français
        this.set({ explaining: true })
        const r2 = await call<StrictReply>('strict', { system: this.o.system, history: [...this.history, { role: 'user', text: heard }], text: explainNote(this.lastCheck ?? undefined, true, this.helpContext(heard), this.stay), sec: 3 })
        this.lastCheck = null
        r = { ...r, reply: r2.reply, kana: r2.kana, fr: r2.fr, lang: 'fr' }
      } else if (chk && isSlip(chk) && wrong && r.lang !== 'fr') {
        // v1.77 : petite faute → la remarque est dite juste avant sa réponse, sans rien demander de plus à Google
        this.noteCheck(chk)
        this.set({ slips: (this.s.slips ?? 0) + 1 })
        remark = [slipTip(chk), this.trick(chk)].filter(Boolean).join(' ')
        light = isLight(chk)
        // le correcteur a jugé toute sa réponse : la même faute notée par Sora ne compte pas une deuxième fois
        r = { ...r, errors: (r.errors ?? []).filter((e) => e.type === 'naturel') }
      } else if (chk && wrong && r.lang !== 'fr') {
        // phrase fausse que Sora allait laisser passer → elle s'arrête et explique en français
        this.noteCheck(chk)
        this.set({ explaining: true, pauses: (this.s.pauses ?? 0) + 1 })
        this.startFix(chk)
        const r2 = await call<StrictReply>('strict', { system: this.o.system, history: [...this.history, { role: 'user', text: heard || chk.heard || '' }], text: explainNote({ ...chk, heard: heard || chk.heard, trick: this.trick(chk) }), sec: 3 })
        r = { ...r, reply: r2.reply, kana: r2.kana, fr: r2.fr, lang: 'fr' }
      } else if (chk) {
        this.noteCheck(chk)
      }
      if (!t.wav && !t.silent) {
        // début de séance ou consigne (« Plus simple ») : gardée dans l'historique pour que les tours restent alternés
        this.history.push({ role: 'user', text: t.note ?? '(début de la séance)' })
      } else {
        if (heard) this.push('me', heard, { done: true, fr: (chk?.lang === 'ja' && chk.fr) || undefined })
        this.history.push({ role: 'user', text: heard || '(silence)' })
        const soraLen = (this.history.filter((h) => h.role === 'model').pop()?.text ?? '').length
        const nl = nextLevel(this.lv, { heard, errors: remark ? (light ? 0 : 1) : graveErrors(r.errors ?? []), soraLen, silent: t.silent })
        // v1.44.1 : pas de montée automatique au-dessus du niveau choisi (il la demande : « on va un peu plus loin »)
        this.lv = nl.level > this.ceil ? { ...nl, level: this.ceil } : nl
        if (this.o.chat && asksDeeper(heard)) this.strictNote = deeperNote(lastTold(this.s.lines))
        else if (asksHarder(heard) && !this.s.explaining) { this.lv = { level: clampLevel(this.lv.level + 1), streak: 0, misses: 0 }; this.ceil = clampLevel(Math.max(this.ceil, this.lv.level)); this.strictNote = harderNote(this.lv.level) }
        if (asksSlower(heard)) this.setSpeed(slowerThan(this.s.speed))
        if (asksEasier(heard)) this.lv = { level: clampLevel(this.lv.level - 1), streak: 0, misses: 0 }
        // v1.41.1 : deux tours ratés de suite → au prochain tour, Sora fait la pause en français
        if (heard && this.struggle.turn(remark ? 0 : graveErrors(r.errors ?? []), r.lang === 'fr')) this.strictNote = struggleNote(this.lv.level, false)
      }
      if (remark) this.push('sora', remark, { done: true, lang: 'fr' })
      // contrôle de la réplique, une seule réécriture si besoin
      if (r.lang !== 'fr') {
        const allow = this.s.newWord ? [this.s.newWord.word] : r.new_word?.word ? [r.new_word.word] : []
        let c = checkReply(r.reply, this.lv.level, this.o.runs, allow, this.o.chat)
        const again = t.wav && !asksRepeat(heard) ? askedAgain(this.s.lines, r.reply, this.o.chat) : null
        if (again) this.set({ repeats: (this.s.repeats ?? 0) + 1 })
        if (!c.ok || again) {
          const fix = (c.ok ? '' : tooHardNote(c.unknown, c.tooLong, c.questions, this.lv.level, true, this.o.chat)) + (again ? ` ${repeatNote(again.q, again.answer, true, this.o.chat)}` : '') + ` Ta réplique était : 「${r.reply}」. Arnold avait dit : 「${heard || '(rien)'}」. Ne note aucune erreur cette fois (errors vide).`
          const r2 = await call<StrictReply>('strict', { system: this.o.system, history: this.history, text: fix, sec: 3 })
          const c2 = r2.lang === 'fr' ? null : checkReply(r2.reply, this.lv.level, this.o.runs, allow, this.o.chat)
          // on garde l'analyse du premier passage (erreurs, objectifs…) et seulement la nouvelle réplique
          if (!c2 || c2.unknown.length <= c.unknown.length) {
            r = { ...r, reply: r2.reply, kana: r2.kana, lang: r2.lang, new_word: r.new_word ?? r2.new_word ?? null }
            c = c2 ?? c
          }
        }
        this.applyStrict(r, c.unknown)
      } else this.applyStrict(r, [])
      this.history.push({ role: 'model', text: r.reply })
      const gn = [heard ? this.stayDue(r.reply) ?? this.digDue(r.reply, r.lang !== 'fr') : null, this.goalNote()].filter(Boolean).join(' ')
      if (gn) this.strictNote = this.strictNote ? `${this.strictNote} ${gn}` : gn
      this.busy = false
      if (remark) { await this.say(remark, 'fr', false); if (this.closed) return }
      await this.say(r.reply, r.lang === 'fr' ? 'fr' : 'ja')
      // v1.38 : aide à voix haute → la traduction juste après
      if (this.o.voiceHelp && r.lang !== 'fr' && r.fr && !this.closed) await this.say(r.fr, 'fr', false)
      // v1.61.1 : la scène finie ne coupe plus la conversation ; seul son au revoir la termine
      if (this.closed) return
      this.listen()
      if (!this.s.explaining && isBye(heard)) this.sayBye()
    } catch (e) {
      this.busy = false
      this.fail(e)
    }
  }

  private applyStrict(r: StrictReply, unknown: string[]) {
    for (const e of r.errors ?? []) this.onTool('log_error', { ...e, light: e.type === 'particule' })
    for (const p of r.successes ?? []) this.onTool('success', { point: p })
    for (const n of r.objectives_done ?? []) this.onTool('objective_done', { n })
    if (r.new_word?.word) this.onTool('new_word', r.new_word as unknown as Record<string, unknown>)
    for (const f of r.remember ?? []) this.onTool('remember', { fact: f })
    if (r.scene_end) this.onTool('end_scene', { summary: r.summary ?? '' })
    this.set({ level: this.lv.level })
    if (r.lang !== 'fr') this.countSaid(r.reply)
    this.push('sora', r.reply, { kana: r.kana || undefined, fr: r.fr || undefined, lang: r.lang === 'fr' ? 'fr' : 'ja', unknown: unknown.length ? unknown : undefined, done: true })
  }

  private async say(text: string, lang: 'ja' | 'fr', keep = true) {
    this.set({ status: 'speaking' })
    try {
      const a = await call<{ audio: string; mime: string }>('tts', { text, voice: this.o.voice ?? 'Puck', lang })
      if (!a.audio) return
      const rate = rateOf(a.mime)
      // v1.37 : souffle de fin coupé ; v1.47 : vitesse choisie, sans changer la hauteur de la voix (le français reste normal)
      const speed = lang === 'fr' ? 1 : RATE_OF[this.s.speed]
      const x = cleanVoice(fromBase64(a.audio), rate, speed)
      if (keep) this.lastAudio = { x, rate } // « Réécouter » = la phrase japonaise, pas la traduction
      if (this.askedAt) { this.addWait(Date.now() - this.askedAt); this.askedAt = 0 }
      await this.player.playFloat(x, rate)
    } catch {
      /* pas de voix : le texte reste à l'écran */
    }
  }

  // ───────── Boutons ─────────
  /** Mode Appuyer : bouton tenu. */
  pressStart() {
    if (this.closed) return
    this.player.stop()
    if (this.o.mode === 'fluide') {
      this.streaming = true
      this.sendRt({ activityStart: {} })
      this.set({ hearing: true, status: 'listening' })
    } else if (!this.busy) {
      this.rec = []
      this.recOn = true
      this.set({ hearing: true, status: 'listening' })
    }
  }

  pressEnd() {
    if (this.closed) return
    if (this.o.mode === 'fluide') {
      if (!this.streaming) return
      this.streaming = false
      this.sendRt({ activityEnd: {} })
      this.set({ hearing: false, status: 'thinking' })
    } else void this.finishListening(false)
  }

  /** v1.37 : idées de début de phrase pour répondre à la dernière réplique de Sora. */
  async hints(known?: string) {
    if (this.closed || this.s.hintsState === 'loading') return
    if (this.s.hints?.length) return
    const seq = this.hintSeq
    this.set({ hintsState: 'loading', stuck: true })
    try {
      if (known) this.known = known
      if (this.prefetch?.seq !== seq) this.prefetchHints()
      const hs = await this.prefetch!.p
      if (seq !== this.hintSeq) return // la conversation a avancé entre-temps
      this.ideasSeen = this.ideasOpen
      this.set({ hints: hs, hintsState: undefined, allHints: [...(this.s.allHints ?? []), ...hs] })
    } catch {
      this.prefetch = null
      if (seq === this.hintSeq) this.set({ hintsState: 'error' })
    }
  }

  /** v1.38 (mode Strict, aide à voix haute) : il bloque → Sora lui dit une idée de réponse, en français puis en japonais. */
  private async voiceHint() {
    if (this.helped || this.closed || this.busy) return
    this.helped = true
    const seq = this.hintSeq
    await this.hints()
    const h = this.s.hints?.[0]
    if (!h || seq !== this.hintSeq || this.closed || this.s.status !== 'listening' || this.speechSeen >= 2) return
    this.recOn = false
    this.set({ hearing: false })
    await this.say(`Tu peux dire par exemple : ${h.fr}`, 'fr', false)
    if (this.closed || seq !== this.hintSeq) return
    await this.say(h.full, 'ja', false)
    if (!this.closed && seq === this.hintSeq) this.listen()
  }

  /** Mode Strict, écoute libre : « J'ai fini ». */
  doneSpeaking() {
    if (this.o.mode === 'strict' && this.recOn) void this.finishListening(false)
  }

  /** Réécouter la dernière réplique de Sora. */
  async replay() {
    if (this.o.mode === 'strict' && this.lastAudio && !this.busy) {
      this.recOn = false
      await this.player.playFloat(this.lastAudio.x, this.lastAudio.rate)
      this.listen()
    } else if (this.o.mode === 'fluide') {
      this.sendText('[Kioku] Arnold demande : もう一回. Répète exactement ta dernière réplique, plus lentement.', true)
    }
  }

  /** « Plus simple » : Sora redit sa dernière réplique plus simplement, un palier plus bas. */
  /** v1.40.1 : volume de la voix de Sora (0 → 1), lu par l'écran à chaque image. */
  voiceLevel(): number { return this.player.level() }

  /** v1.40.1 : couper / rouvrir le micro (Sora n'entend plus rien tant qu'il est coupé). */
  setMuted(muted: boolean) {
    this.set({ muted, peak: 0 })
    if (muted) this.clearSilence()
    // v1.45.4 : en rouvrant le micro, on repart d'une réplique propre (rien d'à moitié entendu avant la coupure)
    else if (this.o.mode === 'fluide' && this.s.status === 'listening') {
      this.turnAudio = []
      this.spoke = false
      this.pending = null
      this.resent = false
      void this.wake()
    }
  }

  // ───────── v1.44.1 : correcteur et mode explication ─────────

  /** Ce qu'il dit, au fil de la transcription : « explique en français » ou « c'est bon ». */
  private onHeard(t: string) {
    // v1.47 : « moins vite », « ゆっくり » → la voix ralentit d'un cran (une fois par phrase)
    if (asksSlower(t)) {
      const id = [...this.s.lines].reverse().find((l) => l.who === 'me')?.id ?? 0
      if (id !== this.slowedFor) { this.slowedFor = id; this.setSpeed(slowerThan(this.s.speed)) }
    }
    if (this.turnActed) return
    if (this.carOrder(t)) return
    // v1.51 : « aller plus loin dans la discussion » = de vraies questions, pas un japonais plus difficile
    // La transcription arrive par morceaux (« plus loin… » puis « dans la discussion ») : on attend la fin pour choisir.
    if (!this.s.explaining && this.o.chat && (asksDeeper(t) || asksHarder(t))) {
      this.turnActed = true
      clearTimeout(this.orderTimer)
      this.orderTimer = setTimeout(() => {
        if (this.closed) return
        const said = [...this.s.lines].reverse().find((l) => l.who === 'me')?.text ?? t
        if (asksDeeper(said)) this.deeper()
        else this.harder()
      }, 900)
      return
    }
    if (!this.s.explaining && asksHarder(t)) { this.turnActed = true; this.harder(); return }
    if (asksEasier(t)) { this.turnActed = true; void this.simpler(); return }
    if (this.s.explaining) {
      if (saysDone(t) && !asksExplain(t)) { this.turnActed = true; this.done() }
    } else if (wantsHelp(t)) {
      // v1.45.3 : on attend la fin de sa question (1 s de silence) pour que Sora l'entende en entier
      this.helpPending = true
      // v1.46.1 : en voiture la transcription arrive après la fin de sa phrase, donc on y répond d'ici
      // v1.66.1 : hors voiture aussi, elle arrive souvent après le départ du correcteur. Sa question restait alors
      // sans suite, et Sora répondait en japonais.
      if (this.o.car || this.pending || this.modelStarted) {
        clearTimeout(this.orderTimer)
        this.orderTimer = setTimeout(() => {
          if (!this.helpPending || this.turnActed || this.s.explaining || this.closed) return
          if (!this.o.car && !this.pending && !this.modelStarted) return // il a repris la parole : on attend la fin
          this.answerHelp()
        }, 600)
      }
    }
  }

  /** v1.45.3 : sa question en français est finie → Sora répond en français, sur ce qu'il demande. */
  private answerHelp(question = this.meTurnText.trim(), late = false) {
    this.helpPending = false
    this.turnActed = true
    this.s = { ...this.s, asked: (this.s.asked ?? 0) + 1 }
    if (speaksFrench(this.replyNow)) {
      // v1.66.1 : elle répond déjà en français : on la laisse finir
      this.explainAt = Date.now()
      this.clearSilence()
      this.set({ explaining: true, stuck: false, hints: undefined, hintsState: undefined })
      this.releaseGate()
      return
    }
    late ||= !!this.replyNow.trim()
    if (late) this.s = { ...this.s, askedJa: (this.s.askedJa ?? 0) + 1 }
    clearTimeout(this.gateTimer)
    this.gated = null
    if (this.modelStarted) {
      this.dropOld = true
      clearTimeout(this.dropTimer)
      this.dropTimer = setTimeout(() => { this.dropOld = false }, 3000)
    }
    const c = this.lastCheck
    this.lastCheck = null
    this.enterExplain(c, true, this.helpContext(question))
  }
  /** v1.66.1 : ce que Sora a dit depuis le début de sa réponse (sa bulle est coupée en deux quand la transcription tarde) */
  private replyNow = ''
  /** v1.66.1 : ce que Google a transcrit pendant ce tour (meTurnText est vidé dès que Sora a fini) */
  private heardIn: Record<number, string> = {}

  private helpContext(question: string) {
    const done = this.s.lines.filter((l) => l.done && l.text.trim())
    const sora = [...done].reverse().find((l) => l.who === 'sora' && l.lang !== 'fr')?.text
    const mine = [...done].reverse().find((l) => l.who === 'me' && /[\u3040-\u30ff\u4e00-\u9fff]/.test(l.text))?.text
    return { question, sora, mine }
  }

  /** v1.73.1 : les fautes du correcteur, avec le tour où il les a entendues */
  private faults: Array<{ c: CheckResult; turn: number; at: number }> = []

  /** v1.73.1 : « je n'ai pas dit ça » → la dernière faute expliquée ne compte plus (ni bilan, ni carte, ni niveau). */
  private undoFault() {
    const f = this.faults[this.faults.length - 1]
    // seulement juste après l'explication : une minute plus tard, il parle d'autre chose
    if (!f || !(this.s.explaining || this.turnNo - f.turn <= 3) || Date.now() - f.at > 90_000) return
    this.drop(f, 'il ne l’a pas dit')
  }

  private drop(f: { c: CheckResult; turn: number }, why: string) {
    this.faults = this.faults.filter((x) => x !== f)
    if (this.lastCheck === f.c) this.lastCheck = null
    if (!this.s.errors.some((e) => e.correct === f.c.correct)) return
    const undone = [...(this.s.undone ?? []), `${why} : ${f.c.heard || f.c.said || ''} → ${f.c.correct} (Google : ${(this.heardIn[f.turn] ?? '').trim() || 'rien'})`]
    const errors = this.s.errors.filter((e) => e.correct !== f.c.correct)
    this.s = { ...this.s, errors, undone, ...(this.s.card?.correct === f.c.correct ? { card: undefined } : {}) }
    if (!this.closed) this.o.onUpdate(this.s)
  }

  /** v1.73.1 : à la fin, la transcription est complète : les fautes que le correcteur avait mal entendues s'en vont. */
  private sift() {
    for (const f of [...this.faults]) if (!f.c.sure && saidRight(f.c, this.heardIn[f.turn] ?? '')) this.drop(f, 'mal entendu')
  }

  /** v1.44.2 : le correcteur écoute sa dernière phrase (Direct) dès qu'il se tait. */
  private startCheck() {
    const p = { seq: ++this.checkSeq, done: false, result: null as CheckResult | null, sora: this.lastSora(), audio: undefined as ArrayBuffer[] | undefined }
    this.pending = p
    if (this.helpPending && !this.s.explaining && !this.turnActed) { p.done = true; this.answerHelp(); return }
    const turn = this.turnNo
    const audio = this.turnAudio.slice()
    this.heardBy = null
    void this.check(audio, oral(this.meTurnText.trim())).then((c) => {
      p.done = true
      p.result = c
      if (this.pending === p) { p.audio = audio; this.onCheck(p.result, turn) }
    })
  }

  /** v1.74 : ce que le correcteur a entendu dans ce tour, montré sur la ligne « Toi » */
  private heardBy: { turn: number; text: string } | null = null
  private showHeard(turn: number) {
    const h = this.heardBy
    const google = bare(oral(this.heardIn[turn] ?? ''))
    if (!h || h.turn !== turn || !google) return
    const me = [...this.s.lines].reverse().find((l) => l.who === 'me')
    if (me && me.heard !== h.text && bare(oral(me.text)).includes(google)) this.updateLine(me.id, { heard: h.text })
  }

  /** v1.74 : Google a écrit la phrase juste, le correcteur a entendu une particule de plus ou de moins. Une autre écoute tranche. */
  private async settle(c: CheckResult, google: string, audio?: ArrayBuffer[]): Promise<boolean> {
    const hs = c.heard && !wantsHelp(google) ? hunks(google, c.heard) : []
    if (!hs.length || !audio || audio.length < 5) return false
    const pair = [bare(withHeard(google, hs)), bare(google)]
    const r = await Promise.race([
      call<{ pick?: number }>('check', { audio: toBase64(toWav(audio)), mime: 'audio/wav', pair }).catch(() => null),
      new Promise<null>((ok) => setTimeout(() => ok(null), 6000)),
    ])
    const n = this.s.settled ?? { n: 0, ok: 0 }
    this.s = { ...this.s, settled: { n: n.n + 1, ok: n.ok + (r?.pick === 1 ? 1 : 0) } }
    return r?.pick === 1
  }

  private lastSora() { return [...this.s.lines].reverse().find((l) => l.who === 'sora' && l.done)?.text ?? '' }

  private async check(chunks: ArrayBuffer[], heard: string): Promise<CheckResult | null> {
    if (this.s.explaining || this.turnActed || (/[a-zàâçéèêîôûù]{4,}/i.test(heard) && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(heard))) return null
    if (chunks.length < 5 && !heard) return null
    const sora = this.lastSora()
    const t0 = Date.now()
    const note = (ms: number) => { this.s = { ...this.s, checks: [...(this.s.checks ?? []), ms] } }
    try {
      const r = await call<CheckResult>('check', { audio: chunks.length >= 5 ? toBase64(toWav(chunks)) : undefined, mime: 'audio/wav', heard, sora, level: this.s.level, jlpt: this.s.jlpt, weak: this.o.weak, goals: this.o.goals })
      note(Date.now() - t0)
      if (r && !r.heard?.trim()) this.s = { ...this.s, deaf: (this.s.deaf ?? 0) + 1 }
      else if (r?.again) this.s = { ...this.s, reheard: (this.s.reheard ?? 0) + 1 }
      return r
    } catch { note(-1); return null }
  }

  /** Verdict : phrase fausse → Sora s'arrête tout de suite et explique en français ; sinon sa réponse part. */
  private onCheck(c: CheckResult | null, turn = this.turnNo, waited = false) {
    if (this.closed) return
    const heard = this.heardIn[turn] ?? ''
    if (c?.lang === 'ja' && c.heard && !broken(c)) { this.heardBy = { turn, text: c.heard }; this.showHeard(turn) }
    if (c && broken(c)) {
      // v1.69.1 : rien n'est jugé, donc les fautes notées par Sora comptent
      this.s = { ...this.s, doubts: (this.s.doubts ?? 0) + 1 }
      this.lastCheck = null
      this.countGoals(c, turn)
      if (turn === this.turnNo) this.releaseGate()
      else this.sendGoal()
      return
    }
    if (needsPause(c) && !this.s.explaining && !this.turnActed) {
      // v1.66.1 : la transcription peut arriver un peu après le verdict
      if (!heard.trim() && !waited) {
        const p = this.pending
        setTimeout(() => { if (this.pending === p) this.onCheck(c, turn, true) }, 1000)
        return
      }
      if (!c.sure && doubtful(c, heard, this.pending?.sora)) {
        const p = this.pending
        // une seule réécoute, pendant que la réponse de Sora attend (2,5 s au plus)
        if (p?.audio && c.heard && !wantsHelp(heard) && bare(heard).includes(bare(c.correct)) && hunks(oral(heard), c.heard).length) {
          p.done = false
          const audio = p.audio
          p.audio = undefined
          void this.settle(c, oral(heard), audio).then((ok) => {
            p.done = true
            if (this.pending !== p) { if (ok && !this.closed) this.noteCheck({ ...c, sure: true }, turn); return }
            this.onCheck(ok ? { ...c, sure: true } : c, turn, true)
          })
          return
        }
        if (this.heardBy?.turn === turn) {
          // Google avait raison : on ne montre pas une différence qui n'existe pas
          this.heardBy = null
          const l = this.s.lines.find((x) => x.who === 'me' && x.heard === c.heard)
          if (l) this.updateLine(l.id, { heard: undefined })
        }
        this.s = { ...this.s, doubts: (this.s.doubts ?? 0) + 1 }
        this.lastCheck = null
        this.countGoals(c, turn)
        if (turn === this.turnNo) { this.judged = true; this.releaseGate() } else this.sendGoal()
        return
      }
      // il parle déjà d'autre chose : la correction va au bilan, sans l'interrompre
      if (turn !== this.turnNo && (this.meTurnText.trim() || (this.spoke && Date.now() - this.lastVoice < 1500))) {
        this.s = { ...this.s, doubts: (this.s.doubts ?? 0) + 1 }
        this.noteCheck(c, turn)
        this.countGoals(c, turn)
        return
      }
    }
    // v1.66.1 : sa question en français a été transcrite de travers, mais le correcteur l'a comprise
    if (c?.lang === 'fr' && turn === this.turnNo && !this.s.explaining && !this.turnActed && !this.s.paused && wantsHelp(c.heard ?? '')) { this.answerHelp(c.heard!.trim()); return }
    // v1.52.2 : le correcteur donne aussi le sens de sa phrase, plus besoin d'une traduction à part
    if (c?.lang === 'ja' && c.fr && turn === this.turnNo) {
      const me = [...this.s.lines].reverse().find((l) => l.who === 'me')
      const said = bare(this.meTurnText)
      if (me && said && bare(me.text).includes(said)) this.updateLine(me.id, { fr: c.fr })
    }
    this.noteCheck(c, turn)
    this.countGoals(c, turn)
    if (turn !== this.turnNo) this.sendGoal() // Sora a déjà fini de répondre
    // v1.53.1 : s'il n'a rien entendu, il n'a rien jugé : les fautes notées par Sora comptent
    if (c && c.heard?.trim() !== '' && turn === this.turnNo) this.judged = true
    // v1.63 : en voiture, ni le correcteur ni Google n'ont compris un mot → Sora ne doit pas répondre au hasard
    if (this.o.car && c && !c.heard?.trim() && !this.meTurnText.trim() && turn === this.turnNo && this.unheardAt !== turn && !this.s.explaining && !this.turnActed) {
      this.turnActed = true
      this.dropReply()
      this.notHeard()
      return
    }
    // v1.50.1 : chaque vraie erreur, même petite, est reprise à voix haute
    // v1.77 : sauf une petite faute : une phrase, et la conversation continue
    const wrong = !this.s.explaining && !this.turnActed && needsPause(c)
    if (wrong && isSlip(c)) {
      if (this.soraPauses(turn)) { this.turnActed = true; this.startSlip(true); this.releaseGate() } // elle l'a déjà dite d'elle-même
      else this.saySlip(c, turn)
    } else if (wrong && this.soraPauses(turn)) {
      // Sora a déjà commencé la pause d'elle-même : on la laisse finir au lieu de la faire recommencer
      this.turnActed = true
      this.explainAt = Date.now()
      this.startFix(c)
      this.set({ explaining: true, stuck: false, hints: undefined, hintsState: undefined, pauses: (this.s.pauses ?? 0) + 1 })
      this.releaseGate()
    } else if (wrong) {
      this.set({ pauses: (this.s.pauses ?? 0) + 1 })
      this.turnActed = true
      this.dropReply()
      this.enterExplain(c, false)
    } else this.releaseGate()
  }

  private dropReply() {
    clearTimeout(this.gateTimer)
    this.gated = null
    if (this.modelStarted) {
      // la réponse en cours de Sora est jetée jusqu'à ce que Gemini la coupe
      this.dropOld = true
      clearTimeout(this.dropTimer)
      this.dropTimer = setTimeout(() => { this.dropOld = false }, 3000)
    }
  }

  /** Sa dernière réplique (en cours ou tout juste finie) est-elle déjà une pause en français ? */
  private soraPauses(turn: number): boolean {
    const last = this.s.lines[this.s.lines.length - 1]
    // une réplique d'avant sa phrase ne compte pas ; en voiture, une réplique japonaise suivie de sa traduction non plus
    if (!last || last.who !== 'sora' || (turn === this.turnNo && this.checked.has(last.id))) return false
    return /^\s*[a-zà-ÿ]/i.test(last.text) && PAUSE_WORDS.test(last.text)
  }

  private releaseGate() {
    clearTimeout(this.gateTimer)
    const g = this.gated
    this.gated = null
    if (!g?.length) return
    for (const x of g) this.player.push(x.buf, x.rate)
    if (this.remark && !this.remark.until) this.remark.until = Date.now() + this.remark.ms
    this.noteWait()
    this.expectUntil = 0
    // la réplique était déjà complète. v1.78 : c'est à lui de parler ; l'écran restait sur « parle » et sa phrase suivante n'était pas vérifiée
    if (!this.modelStarted) { this.player.flush(); return }
    this.set({ status: 'speaking' })
    this.clearSilence()
  }

  /** Fin (ou coupure) d'une réponse de Sora. */
  private endModelTurn() {
    this.replyNow = ''
    this.modelStarted = false
    this.gated = null
    clearTimeout(this.gateTimer)
    if (this.dropOld) { this.dropOld = false; clearTimeout(this.dropTimer) }
  }

  /** v1.44.2 : les idées « que dire » sont préparées dès que Sora a parlé, pour s'afficher tout de suite. */
  private prefetchHints() {
    const known = this.known
    const seq = this.hintSeq
    if (this.prefetch?.seq === seq || this.closed) return
    const lines = this.s.lines.filter((l) => l.text.trim()).slice(-8).map((l) => ({ role: l.who === 'sora' ? 'model' : 'user', text: l.text }))
    if (!lines.length) return
    const p = call<{ hints?: Hint[] }>('hints', { lines, level: this.s.level, jlpt: this.s.jlpt, known }).then((r) => (r.hints ?? []).filter((h) => h.start && h.full).slice(0, 3))
    p.catch(() => {})
    this.prefetch = { seq, p }
  }

  /** La correction va dans le bilan (et s'affiche à l'écran), sans doublon avec ce que Sora a noté. */
  private countGoals(c: CheckResult | null, turn: number) {
    if (this.tracker && c?.lang === 'ja') this.reach(this.tracker.add(turn, oral(c.heard || this.meTurnText), c.goals))
  }

  private noteCheck(c: CheckResult | null, turn = this.turnNo) {
    // v1.53 : un point faible lu dans une idée n'est pas un point réussi
    const me = turn === this.turnNo ? [...this.s.lines].reverse().find((l) => l.who === 'me') : undefined
    for (const p of c?.lang === 'ja' && !(me && isCopy(me)) ? c.used ?? [] : []) if (this.o.weak?.includes(p) && !this.s.successes.includes(p)) this.onTool('success', { point: p })
    if (!c || c.lang !== 'ja' || c.verdict === 'ok' || !c.correct || sameAsSaid(c)) { if (c) this.lastCheck = null; return }
    this.lastCheck = c
    if (this.s.errors.some((e) => e.correct === c.correct)) return
    this.faults.push({ c, turn, at: Date.now() })
    const type = c.verdict === 'small' ? 'naturel' : c.type || 'autre'
    this.onTool('log_error', { type, point: c.point ?? '', said: c.said || c.heard || '', correct: c.correct, correct_kana: c.correct_kana ?? '', fr: c.fr ?? '', explain: explainOf(c), light: isLight(c) }, turn)
  }

  private enterExplain(c: CheckResult | null, asked: boolean, q?: { question?: string; sora?: string; mine?: string }) {
    this.set({ explaining: true, stuck: false, hints: undefined, hintsState: undefined })
    this.explainAt = Date.now()
    this.clearSilence()
    this.slip = this.slipDue = null
    if (asked) this.fixing = false
    else this.startFix(c)
    this.remark = null
    // il demande l'explication : l'astuce est redonnée, même déjà dite
    const note = explainNote(c ? { ...c, trick: asked ? trickOf(c) : this.trick(c) } : undefined, asked, q, this.stay)
    if (this.o.mode === 'fluide') {
      this.player.stop()
      this.sendText(note, true)
      this.lesson = { from: Date.now(), on: false, again: false }
    } else if (!this.busy) {
      this.recOn = false
      this.player.stop()
      void this.strictTurn({ note })
    } else this.strictNote = note
  }

  /** « Explique » (bouton ou à la voix) : Sora passe en français sur sa dernière phrase. */
  async explain(asked = true) {
    if (this.s.explaining) return
    this.enterExplain(asked ? this.lastCheck : null, asked)
    this.lastCheck = null
  }

  /** « C'est bon » (bouton ou à la voix) : retour en japonais, au même moment de la scène. */
  done() {
    if (!this.s.explaining) return
    this.set({ explaining: false })
    this.explainAt = Date.now()
    const note = resumeNote(this.s.level, this.stay ?? (this.o.chat ? RESUME_CHAT : ''))
    if (this.o.mode === 'fluide') {
      this.player.stop()
      this.sendText(note, true)
    } else if (!this.busy) {
      this.recOn = false
      this.player.stop()
      void this.strictTurn({ note })
    }
  }

  private deeper() {
    const note = deeperNote(lastTold(this.s.lines))
    this.player.stop()
    this.sendText(note, true)
  }

  /** v1.44.1 : « on va un peu plus loin » → un palier au-dessus, et Sora le confirme en français. */
  harder() {
    const level = clampLevel(this.s.level + 1)
    this.lv = { level, streak: 0, misses: 0 }
    this.ceil = clampLevel(Math.max(this.ceil, level))
    this.set({ level })
    if (this.o.mode === 'fluide') {
      this.player.stop()
      this.sendText(harderNote(level), true)
    } else this.strictNote = harderNote(level)
  }

  async simpler() {
    const level = clampLevel(this.s.level - 1)
    this.lv = { level, streak: 0, misses: 0 }
    this.set({ level, eased: (this.s.eased ?? 0) + 1 })
    const note = `[Kioku] Arnold n'a pas compris et touche « Plus simple ». Redis ta dernière réplique plus simplement, au palier ${level}.`
    if (this.o.mode === 'fluide') {
      this.player.stop()
      this.sendText(note, true)
    } else if (!this.busy) {
      this.recOn = false
      this.player.stop()
      await this.strictTurn({ note })
    }
  }

  /** v1.47 : vitesse de la voix, changée par l'app elle-même (rien n'est envoyé à Sora, donc elle n'est pas coupée). */
  setSpeed(speed: Speed) {
    if (speed === this.s.speed) return
    this.set({ speed })
    this.applyRate()
  }

  /** Le français (explications) reste à vitesse normale. */
  private applyRate() { this.player.speed = this.s.explaining ? 1 : RATE_OF[this.s.speed] }

  /** Fin de la séance (bouton, au revoir, temps écoulé). */
  /** v1.45.3 : l'app est revenue au premier plan → on relance le son (iPhone le met en pause, « interrupted ») et on vérifie le micro. */
  async wake(): Promise<void> {
    if (this.closed) return
    await Promise.all([this.player.unlock(), (this.micCtx.state as string) !== 'running' ? this.micCtx.resume().catch(() => {}) : Promise.resolve()])
    if (this.closed) return
    const wsDead = this.o.mode === 'fluide' && this.ws !== null && this.ws.readyState > 1
    if (wsDead && this.o.car) { void this.reconnect(false, 'retour dans l\'app'); return }
    if (wsDead || (this.mic && this.mic.alive && !this.mic.alive())) void this.stop(DROPPED_MSG)
  }

  /** v1.45.3 : l'app vient de passer en arrière-plan (ou en revient à l'instant). */
  hiddenAt = 0
  private wasAway() {
    return (typeof document !== 'undefined' && document.hidden) || Date.now() - this.hiddenAt < 4000
  }

  async stop(dropped?: string, why: NonNullable<Snapshot['why']> = 'bouton'): Promise<void> {
    if (this.closed) return
    this.closed = true
    clearInterval(this.tick)
    clearInterval(this.byeTimer)
    this.retryNow?.()
    clearTimeout(this.leaving)
    clearTimeout(this.orderTimer)
    clearTimeout(this.offTimer)
    clearTimeout(this.toolTimer)
    this.clearSilence()
    this.recOn = false
    try { this.ws?.close() } catch { /* déjà fermée */ }
    this.ws = null
    this.mic?.stop()
    this.mic = null
    this.player.close()
    const elapsed = Math.round((Date.now() - this.t0) / 1000)
    if (this.o.mode === 'fluide' && this.t0) {
      const rest = elapsed - this.reported
      this.reported = elapsed
      if (rest > 0) void reportUsage(rest).catch(() => {})
    }
    const lines = this.s.lines.map((l) => (l.done ? l : closeLine(l)))
    this.sift()
    if (this.room.floor() || this.room.voiceLevel()) this.s = { ...this.s, micro: { floor: this.room.floor(), voice: this.room.voiceLevel(), gain: this.room.gain } }
    this.s = dropped
      ? { ...this.s, lines, elapsed, status: 'error', error: dropped, errorKind: 'network', dropped: true, hearing: false, peak: 0 }
      : { ...this.s, lines, elapsed, status: 'ended', why, bye: undefined, hearing: false, peak: 0 }
    this.o.onUpdate(this.s)
  }
}

interface StrictReply {
  heard: string
  reply: string
  lang: 'ja' | 'fr'
  kana: string
  fr?: string
  level: number
  errors?: ErrorRec[]
  successes?: string[]
  objectives_done?: number[]
  new_word?: NewWord | null
  remember?: string[]
  scene_end?: boolean
  summary?: string
}
