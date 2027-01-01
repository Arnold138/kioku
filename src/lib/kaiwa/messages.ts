// v1.75 — Kioku 会話 : parler avec Sora par messages, en silence (texte ou message vocal).
// Même moteur que « Pas à pas » : la fonction Supabase « kaiwa » (actions strict, check, hints), sans rien y changer.
// La conversation en cours est gardée sur l'appareil (IndexedDB) : on peut fermer l'app et reprendre plus tard.
// Rien n'entre dans la progression avant la fin, et la fin passe par le même bilan que la voix.
import { kv } from '../talks'
import { stayNote, STAY_EVERY, watchOf, type Game, type Lies, type Watch } from './activities'
import { call, KaiwaError } from './api'
import { toBase64 } from './audio'
import { asksDeeper, DepthCoach, lastTold } from './chat'
import { ideaTexts, isCopy } from './oral'
import { clampLevel, isLost, nextLevel, type Jlpt, type Level, type LevelState, type Speed } from './level'
import { askedAgain, asksRepeat, GoalTracker, isBye } from './mission'
import { closeNote, deeperWriteNote, explainLastNote, harderWriteNote, nextGoalNote, repeatNote, simplerNote, startNote, textNote, tooHardNote, voiceNote } from './prompt'
import { isChat, needFor, sceneById } from './scenes'
import type { ErrorRec, Hint, Line, NewWord, Snapshot } from './session'
import { asksEasier, asksHarder, broken, doubtful, explainOf, graveErrors, isLight, sameAsSaid, wantsHelp, type CheckResult } from './struggle'
import { checkReply, jpLength, maxLen } from './vocab'

/** Une bulle. `state` absent = envoyée. */
export interface Msg extends Line {
  at: number
  state?: 'wait' | 'failed' | 'unheard'
  /** message vocal : durée (s) et volume de la voix, pour dessiner l'onde */
  voice?: { sec: number; peaks: number[] }
  /** la correction affichée sous sa bulle */
  fix?: ErrorRec
  /** le correcteur a répondu pour cette bulle */
  checked?: boolean
  /** objectifs servis par cette phrase (pour recompter après une fermeture de l'app) */
  hits?: Array<{ n: number; k?: number }>
}

/** Une conversation écrite, telle qu'elle est gardée sur l'appareil. */
export interface Thread {
  id: string
  scene: string
  /** combien de fois la scène avait été jouée au départ : ses objectifs ne changent pas en route */
  played: number
  jlpt: Jlpt
  level: Level
  ceil: Level
  started: number
  last: number
  /** temps passé à écrire (s), sans les pauses */
  active: number
  lines: Msg[]
  /** discussions : les bulles de la conversation d'avant, juste pour les relire */
  past: Msg[]
  errors: ErrorRec[]
  successes: string[]
  facts: string[]
  goals: number[]
  newWord: NewWord | null
  hints: Hint[]
  eased: number
  said: { n: number; long: number }
  bye?: boolean
}

export interface MsgOpts {
  system: string
  runs: Set<string>
  weak: string[]
  goals: string[]
  start?: string
  stay?: string
  game?: Game | Lies
  known?: string
  onUpdate: (v: View) => void
}

export interface View { thread: Thread; typing: boolean; error?: { text: string; kind: KaiwaError['kind']; /** « Réessayer » a quelque chose à renvoyer */ again?: boolean }; hints?: Hint[]; hintsState?: 'loading' | 'error' }

interface Reply {
  heard?: string; reply: string; lang: 'ja' | 'fr'; kana?: string; fr?: string
  errors?: ErrorRec[]; successes?: string[]; objectives_done?: number[]; new_word?: NewWord | null; remember?: string[]
}

/** Une pause de plus de 90 s ne compte pas comme du temps de conversation. */
const GAP = 90_000
const MAX_LINES = 400
const PAST = 60
const JP = /[\u3040-\u30ff\u4e00-\u9fff]/

export function newThread(o: { id: string; scene: string; played: number; jlpt: Jlpt; level: Level; now: number; past?: Msg[] }): Thread {
  return { id: o.id, scene: o.scene, played: o.played, jlpt: o.jlpt, level: o.level, ceil: o.level, started: o.now, last: o.now, active: 0, lines: [], past: o.past ?? [], errors: [], successes: [], facts: [], goals: [], newWord: null, hints: [], eased: 0, said: { n: 0, long: 0 } }
}

export const spoken = (t: Thread) => t.lines.some((l) => l.who === 'me' && !l.state && l.text.trim())

/** Les bulles à relire au-dessus d'une nouvelle discussion. */
export const pastOf = (t: Thread): Msg[] =>
  [...t.past, ...t.lines.filter((l) => !l.state && l.text.trim())].slice(-PAST).map((l, i) => ({ ...l, id: -1 - i, voice: undefined }))

/** La correction à montrer, ou null si la phrase est bonne (ou si la correction est abîmée). */
export function fixOf(c: CheckResult | null, text: string, sora: string, voice: boolean): ErrorRec | null {
  if (!c || c.lang !== 'ja' || !c.verdict || c.verdict === 'ok' || !c.correct?.trim() || broken(c) || sameAsSaid(c) || sameAsSaid({ said: text, correct: c.correct })) return null
  if (!voice && doubtful(c, text, sora)) return null
  return { type: c.verdict === 'small' ? 'naturel' : c.type || 'autre', point: c.point ?? '', said: c.said || text, correct: c.correct.trim(), correct_kana: c.correct_kana || undefined, natural: c.verdict === 'small' ? c.correct.trim() : undefined, fr: c.fr ?? '', explain: explainOf(c), ...(isLight(c) ? { light: true } : {}) }
}

/** Le même résumé qu'une séance à voix haute : bilan, note, carnet et cartes s'en servent tel quel. */
export function toSnapshot(t: Thread, goals: string[], speed: Speed): Snapshot {
  return {
    status: 'ended', lines: t.lines.filter((l) => !l.state && l.text.trim()).map((l) => ({ ...l, done: true })), level: t.level, goals: t.goals, goalsSure: true,
    ...(goals.length && t.goals.length >= goals.length ? { mission: true } : {}),
    errors: t.errors, successes: t.successes, facts: t.facts, newWord: t.newWord, elapsed: Math.round(t.active), maxSec: 0, hearing: false, peak: 0, sceneEnded: false,
    allHints: t.hints.length ? t.hints : undefined, jlpt: t.jlpt, speed, said: t.said, eased: t.eased, why: t.bye ? 'au revoir' : 'bouton',
  }
}

export class MessageSession {
  private t: Thread
  private typing = false
  private error?: View['error']
  private shown?: Hint[]
  private hintsState?: 'loading' | 'error'
  private lv: LevelState
  private tracker: GoalTracker
  private coach: DepthCoach
  private game: Watch | null
  private chat: boolean
  private note = ''
  private sinceStay = 0
  private closed = false
  private busy = false
  /** les corrections encore en route, attendues avant le bilan */
  private checks = new Set<Promise<void>>()

  constructor(thread: Thread, private o: MsgOpts) {
    this.t = { ...thread, lines: thread.lines.map((l) => (l.state === 'wait' ? { ...l, state: 'failed' as const } : l)) }
    this.lv = { level: thread.level, streak: 0, misses: 0 }
    this.chat = isChat(sceneById(thread.scene)?.kind ?? 'voyage')
    this.coach = new DepthCoach(!!o.stay)
    this.game = o.game ? watchOf(o.game) : null
    this.tracker = new GoalTracker(o.goals)
    // reprise : on refait le compte des objectifs et des questions déjà posées
    const before: Msg[] = []
    for (const l of this.t.lines) {
      if (l.who === 'me' && l.hits) this.tracker.add(l.id, l.text, l.hits)
      if (l.who === 'sora' && before.some((x) => x.who === 'me')) {
        if (this.chat) this.coach.after([...before], l.lang === 'fr' ? null : l.text)
        else if (l.lang !== 'fr') this.game?.after(l.text)
      }
      before.push(l)
    }
  }

  get thread() { return this.t }
  get view(): View { return { thread: this.t, typing: this.typing, error: this.error, hints: this.shown, hintsState: this.hintsState } }

  private emit(p?: Partial<Thread>) {
    if (p) this.t = { ...this.t, ...p }
    if (!this.closed) this.o.onUpdate(this.view)
  }
  private save() { if (!this.closed) void saveThread(this.t) }
  private patch(id: number, p: Partial<Msg>) { this.emit({ lines: this.t.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) }) }
  private push(l: Omit<Msg, 'id' | 'at'>): Msg {
    const now = Date.now()
    const m: Msg = { ...l, id: (this.t.lines[this.t.lines.length - 1]?.id ?? 0) + 1, at: now }
    this.shown = undefined
    this.hintsState = undefined
    this.emit({ lines: [...this.t.lines, m].slice(-MAX_LINES), active: this.t.active + Math.min(GAP, Math.max(0, now - this.t.last)) / 1000, last: now })
    return m
  }
  private soraLast(before = Infinity) { return [...this.t.lines].reverse().find((l) => l.who === 'sora' && l.id < before && l.lang !== 'fr')?.text ?? '' }

  /** Sora écrit en premier ; une conversation reprise attend simplement la suite. */
  start() {
    if (this.t.lines.length) return this.emit()
    void putThread(this.t) // gardée dès l'ouverture : sortir et revenir retrouve la même
    void this.pump()
  }

  send(text: string) {
    const t = text.trim().slice(0, 500)
    if (!t || this.closed) return
    const ideas = this.shown ? ideaTexts(this.shown) : undefined
    this.push({ who: 'me', text: t, state: 'wait', ...(ideas?.length ? { ideas } : {}) })
    this.save()
    void this.pump()
  }

  /** Un vocal : gardé sur l'appareil tant que la conversation dure, pour le réécouter ou le renvoyer. */
  async sendVoice(wav: ArrayBuffer, sec: number, peaks: number[]) {
    if (this.closed) return
    const ideas = this.shown ? ideaTexts(this.shown) : undefined
    const m = this.push({ who: 'me', text: '', state: 'wait', voice: { sec, peaks }, ...(ideas?.length ? { ideas } : {}) })
    this.audio.set(m.id, wav)
    await keepVoice(this.t.id, m.id, wav)
    this.save()
    void this.pump()
  }
  private audio = new Map<number, ArrayBuffer>()
  async voiceOf(id: number): Promise<ArrayBuffer | null> { return this.audio.get(id) ?? (await loadVoice(this.t.id, id)) }

  /** Renvoie ce qui n'est pas parti (pas de réseau, limite de Google). */
  retry() {
    this.error = undefined
    const note = this.redo
    this.emit({ lines: this.t.lines.map((l) => (l.state === 'failed' ? { ...l, state: 'wait' as const } : l)) })
    void this.pump(note)
  }
  /** La consigne (« Plus simple », « Explique ») que Sora n'a pas pu suivre. */
  private redo?: string

  simpler() {
    if (this.busy || this.closed) return
    const level = clampLevel(Math.max(1, this.lv.level - 1))
    this.lv = { level, streak: 0, misses: 0 }
    this.emit({ level, eased: this.t.eased + 1 })
    void this.pump(simplerNote(level))
  }

  explain() {
    const last = this.soraLast()
    if (this.busy || this.closed || !last) return
    void this.pump(explainLastNote(last))
  }

  async hints() {
    if (this.hintsState === 'loading' || this.shown || this.closed) return
    this.hintsState = 'loading'
    this.emit()
    const n = this.t.lines.length
    try {
      const lines = this.t.lines.filter((l) => l.text.trim()).slice(-8).map((l) => ({ role: l.who === 'sora' ? 'model' : 'user', text: l.text }))
      const r = await call<{ hints?: Hint[] }>('hints', { lines, level: this.t.level, jlpt: this.t.jlpt, known: this.o.known })
      if (n !== this.t.lines.length) return
      const hs = (r.hints ?? []).filter((h) => h.start && h.full).slice(0, 3)
      this.shown = hs.length ? hs : undefined
      this.hintsState = hs.length ? undefined : 'error'
      this.emit({ hints: [...this.t.hints, ...hs] })
      this.save()
    } catch {
      if (n !== this.t.lines.length) return
      this.hintsState = 'error'
      this.emit()
    }
  }
  hideHints() { this.shown = undefined; this.hintsState = undefined; this.emit() }

  /** Avant la fin : la réponse de Sora en route (15 s au plus), puis les dernières corrections (4 s). Rend false s'il reste un message pas parti. */
  async settle(still: () => boolean = () => true): Promise<boolean> {
    for (let i = 0; i < 150 && this.busy && still(); i++) await new Promise((r) => setTimeout(r, 100))
    for (let i = 0; i < 40 && this.checks.size && still(); i++) await new Promise((r) => setTimeout(r, 100))
    return !this.t.lines.some((l) => l.state === 'wait' || l.state === 'failed')
  }
  /** Il touche « Terminer » avec un message pas parti : on le prévient une fois. */
  warn() {
    if (this.warned) return false
    this.warned = true
    this.error = { text: 'Un message n\'est pas parti. Renvoie-le, ou touche encore « Terminer » pour finir sans lui.', kind: 'other' }
    this.emit()
    return true
  }
  private warned = false
  /** Fin : plus rien ne bouge. */
  stop(): Thread {
    this.closed = true
    return this.t
  }
  /** L'écran se ferme, la conversation reste en attente (une réponse en route est gardée). */
  leave() { this.o.onUpdate = () => {} }
  /** Il revient sur la même conversation. */
  back(o: MsgOpts, t: Thread) {
    this.o = o
    if (t.jlpt !== this.t.jlpt) this.lv = { level: t.level, streak: 0, misses: 0 }
    this.t = { ...this.t, jlpt: t.jlpt, level: this.lv.level, ceil: t.ceil } // l'écran la lit lui-même en s'ouvrant
  }
  get over() { return this.closed }

  // ───────── Un tour : ce qu'il a envoyé → la réponse de Sora ─────────
  /** Ses textes envoyés d'affilée partent ensemble ; un vocal part seul. */
  private batch(): Msg[] {
    const w = this.t.lines.filter((l) => l.state === 'wait')
    if (w[0]?.voice) return [w[0]]
    const stop = w.findIndex((l) => l.voice)
    return stop < 0 ? w : w.slice(0, stop)
  }

  private async pump(note?: string) {
    if (this.busy || this.closed) return
    this.busy = true
    this.error = undefined
    this.redo = undefined
    this.warned = false
    let todo = note
    try {
      for (;;) {
        const mine = todo ? [] : this.batch()
        if (!todo && !mine.length && this.t.lines.length) break
        this.typing = true
        this.emit()
        await this.turn(mine, todo)
        todo = undefined
        if (this.closed) return
      }
    } catch (e) {
      const err = e instanceof KaiwaError ? e : new KaiwaError('Sora n\'a pas pu répondre.')
      this.redo = todo // seulement ce que Sora n'a pas encore suivi
      this.error = { text: err.message, kind: err.kind, again: true }
      this.emit({ lines: this.t.lines.map((l) => (l.state === 'wait' ? { ...l, state: 'failed' as const } : l)) })
    } finally {
      this.busy = false
      this.typing = false
      this.emit()
      this.save()
    }
  }

  private async turn(mine: Msg[], note?: string) {
    const voice = mine[0]?.voice ? mine[0] : null
    const wav = voice ? await this.voiceOf(voice.id) : null
    if (voice && !wav) { this.patch(voice.id, { state: 'unheard' }); return } // le son n'existe plus (stockage vidé par l'iPhone)
    const text = mine.map((l) => l.text).join('\n')
    const first = !this.t.lines.length
    // son bonjour n'était pas passé et il a écrit quand même : la consigne de départ (jeu, activité) part avec son message
    const late = !first && !note && this.o.start && !this.t.lines.some((l) => l.who === 'sora') ? this.o.start : ''
    const ids = new Set(mine.map((l) => l.id))
    const before = this.t.lines.filter((l) => !ids.has(l.id) && !l.state && l.text.trim())
    const french = !!text && wantsHelp(text)
    const level = () => `[Kioku] Palier à utiliser pour ta réponse : ${this.lv.level}.`
    // les consignes en attente partent avec ce message ; si l'envoi rate, elles attendent le suivant
    const due = this.note
    this.note = ''
    const ask = [due, level(), late, first ? startNote(this.chat, this.o.start) : note ?? (voice ? voiceNote : textNote(text, french))].filter(Boolean).join(' ')
    const history = [{ role: 'user', text: '(début de la conversation)' }, ...before.slice(-38).map((l) => ({ role: l.who === 'sora' ? 'model' : 'user', text: l.text }))]
    const audio = wav ? toBase64(wav) : undefined
    const sora = this.soraLast()

    // le correcteur lit (ou écoute) en même temps : sa correction s'affiche dès qu'elle arrive, sans retarder Sora
    const done = new Map<number, boolean>()
    const judged = mine.map((l) => {
      if (l.checked) { done.set(l.id, true); return null } // déjà corrigée : un renvoi ne redemande rien
      const c = l.voice ? this.check(l, sora, audio) : wantsHelp(l.text) || !JP.test(l.text) ? null : this.check(l, sora)
      const p = c?.then((ok) => { done.set(l.id, ok) })
      if (p) { this.checks.add(p); void p.finally(() => this.checks.delete(p)) }
      return p
    })

    const r = await call<Reply>('strict', { system: this.o.system, history, audio, mime: 'audio/wav', text: ask, sec: Math.max(1, Math.round(voice?.voice?.sec ?? 1)) })
      .catch((e) => { this.note = [due, this.note].filter(Boolean).join(' '); throw e })
    if (!r?.reply?.trim()) throw new KaiwaError('Sora n\'a pas pu répondre.')
    const heard = voice ? (r.heard ?? '').trim() : text
    if (voice && !heard) { this.patch(voice.id, { state: 'unheard' }); return }
    for (const l of mine) this.patch(l.id, { state: undefined, done: true, ...(l.voice ? { text: heard } : {}) })

    if (mine.length) this.react(heard, before, r)
    const out = await this.fit(r, heard, before, history, !!mine.length)
    if (this.closed) return
    if (r.new_word?.word && !this.t.newWord) this.emit({ newWord: r.new_word })
    // au jeu du mensonge, ce qu'il dit sur lui peut être faux
    if (!(this.o.game && 'says' in this.o.game)) for (const f of r.remember ?? []) if (f.trim() && !this.t.facts.includes(f)) this.emit({ facts: [...this.t.facts, f] })
    const fr = out.lang === 'fr'
    if (!fr) this.emit({ said: { n: this.t.said.n + 1, long: this.t.said.long + (jpLength(out.reply) > maxLen(this.lv.level, this.chat) ? 1 : 0) } })
    this.push({ who: 'sora', text: out.reply.trim(), lang: fr ? 'fr' : 'ja', kana: (!fr && out.kana) || undefined, fr: (!fr && out.fr) || undefined, unknown: out.unknown?.length ? out.unknown : undefined, done: true })
    if (isBye(heard)) this.emit({ bye: true })
    else if (this.t.bye) this.emit({ bye: undefined })
    this.save()

    // le correcteur n'a pas répondu : on garde les fautes que Sora a notées elle-même (une bulle seulement, pour ne pas se tromper de phrase)
    if (mine.length === 1) void judged[0]?.then(() => {
      if (done.get(mine[0].id) || this.closed) return
      const e = (r.errors ?? []).find((x) => x.type !== 'naturel')
      const fix = e && fixOf({ lang: 'ja', verdict: 'big', gravity: e.type === 'particule' ? 'light' : 'heavy', heard, ...e }, heard, sora, !!voice)
      if (fix) this.addFix(mine[0].id, fix)
      for (const n of r.objectives_done ?? []) if (needFor(this.o.goals[n - 1] ?? '') === 1) this.reach([n])
      this.save()
    })
    const after = mine.length ? this.nudge(out.reply, !fr) : ''
    if (after) this.note = this.note ? `${this.note} ${after}` : after
  }

  /** Le palier suit ses réponses, comme à voix haute, sans jamais dépasser son niveau tout seul. */
  private react(heard: string, before: Msg[], r: Reply) {
    const soraLen = [...before].reverse().find((l) => l.who === 'sora')?.text.length ?? 0
    const nl = nextLevel(this.lv, { heard, errors: graveErrors(r.errors ?? []), soraLen })
    // un cran sous le palier 1 reste le palier 1 (nextLevel y revient à 3)
    const low = (isLost(heard) && this.lv.level <= 2) || (this.lv.level === 1 && nl.level > 2)
    // par écrit, une question en français ou l'envie d'aller plus loin ne veut pas dire qu'il est perdu : le palier ne bouge pas
    const asks = !JP.test(heard) || asksHarder(heard) || asksDeeper(heard)
    this.lv = asks ? this.lv : low ? { level: 1, streak: 0, misses: 0 } : nl.level > this.t.ceil ? { ...nl, level: this.t.ceil } : nl
    const add = (n: string) => { this.note = this.note ? `${this.note} ${n}` : n }
    if (this.chat && asksDeeper(heard)) add(deeperWriteNote(lastTold(this.t.lines)))
    else if (asksHarder(heard)) {
      const level = clampLevel(this.lv.level + 1)
      this.lv = { level, streak: 0, misses: 0 }
      this.emit({ ceil: clampLevel(Math.max(this.t.ceil, level)) })
      add(harderWriteNote(level))
    } else if (asksEasier(heard)) this.lv = { level: clampLevel(Math.max(1, this.lv.level - 1)), streak: 0, misses: 0 }
    this.emit({ level: this.lv.level })
  }

  /** Trop dur, trop long ou déjà demandé : une seule réécriture. Si elle échoue, le premier message suffit. */
  private async fit(r: Reply, heard: string, before: Msg[], history: Array<{ role: string; text: string }>, answer: boolean): Promise<Reply & { unknown?: string[] }> {
    if (r.lang === 'fr') return r
    const allow = this.t.newWord ? [this.t.newWord.word] : r.new_word?.word ? [r.new_word.word] : []
    const c = checkReply(r.reply, this.lv.level, this.o.runs, allow, this.chat)
    const again = answer && !asksRepeat(heard) ? askedAgain(before, r.reply, this.chat) : null
    if (c.ok && !again) return { ...r, unknown: c.unknown }
    const fix = (c.ok ? '' : tooHardNote(c.unknown, c.tooLong, c.questions, this.lv.level, true, this.chat)) + (again ? ` ${repeatNote(again.q, again.answer, true, this.chat)}` : '') + ` Ton message était : 「${r.reply}」. Arnold avait écrit : 「${heard || '(rien)'}」. Ne note aucune erreur cette fois (errors vide).`
    const r2 = await call<Reply>('strict', { system: this.o.system, history, text: fix, sec: 1 }).catch(() => null)
    if (!r2?.reply?.trim()) return { ...r, unknown: c.unknown }
    const c2 = r2.lang === 'fr' ? null : checkReply(r2.reply, this.lv.level, this.o.runs, allow, this.chat)
    if (c2 && c2.unknown.length > c.unknown.length) return { ...r, unknown: c.unknown }
    return { ...r2, unknown: c2?.unknown }
  }

  /** La consigne à donner à Sora pour son prochain message : objectif suivant, sujet à creuser, rappel du jeu. */
  private nudge(reply: string, ja: boolean): string {
    const out: string[] = []
    if (this.chat) { const n = this.coach.after(this.t.lines, ja ? reply : null); if (n) out.push(n) }
    else if (ja && this.game) { const n = this.game.after(reply); if (n) out.push(n) }
    else if (ja && this.o.stay && ++this.sinceStay % STAY_EVERY === 0) out.push(stayNote(this.o.stay))
    return out.join(' ')
  }

  private reach(ns: number[]) {
    const goals = [...new Set([...this.t.goals, ...ns])].filter((n) => n >= 1 && n <= this.o.goals.length).sort()
    if (goals.length === this.t.goals.length) return
    this.emit({ goals })
    if (this.chat) return
    const n = goals.length < this.o.goals.length ? nextGoalNote(this.o.goals, goals) : closeNote()
    this.note = this.note ? `${this.note} ${n}` : n
  }

  private addFix(id: number, fix: ErrorRec) {
    this.patch(id, { fix })
    if (!this.t.errors.some((e) => e.correct === fix.correct)) this.emit({ errors: [...this.t.errors, fix] })
  }

  /** « Ce n'est pas ça » : la correction quitte l'écran, le bilan et les cartes. */
  undo(id: number) {
    const fix = this.t.lines.find((l) => l.id === id)?.fix
    if (!fix) return
    this.patch(id, { fix: undefined })
    this.emit({ errors: this.t.errors.filter((e) => e.correct !== fix.correct) })
    this.save()
  }

  /** Rend true si le correcteur a répondu. */
  private async check(l: Msg, sora: string, audio?: string): Promise<boolean> {
    try {
      const c = await call<CheckResult>('check', { audio, mime: 'audio/wav', heard: l.voice ? undefined : l.text, sora, level: this.lv.level, jlpt: this.t.jlpt, weak: this.o.weak, goals: this.o.goals })
      if (this.closed) return true
      if (!c?.verdict) return false
      const said = l.voice ? (c.heard ?? '').trim() : l.text
      this.patch(l.id, { checked: true, ...(c.lang === 'ja' && c.fr ? { fr: c.fr } : {}), ...(l.voice && said ? { heard: said } : {}), ...(c.goals?.length ? { hits: c.goals } : {}) })
      if (c.lang === 'ja') {
        this.reach(this.tracker.add(l.id, said, c.goals))
        // un point faible lu dans une idée n'est pas un point réussi
        if (!isCopy(l)) for (const p of c.used ?? []) if (this.o.weak.includes(p) && !this.t.successes.includes(p)) this.emit({ successes: [...this.t.successes, p] })
      }
      const fix = fixOf(c, said, sora, !!l.voice)
      if (fix) this.addFix(l.id, fix)
      this.save()
      return true
    } catch {
      return false
    }
  }
}

/** Une seule séance par conversation : s'il sort et revient pendant que Sora écrit, il retrouve la même. */
const alive = new Map<string, MessageSession>()
/** Ouverte puis quittée avant le premier message de Sora : elle est encore là. */
export const isLive = (t: Thread) => { const s = alive.get(t.id); return !!s && !s.over }
export function openMessages(thread: Thread, o: MsgOpts): MessageSession {
  const cur = alive.get(thread.id)
  if (cur && !cur.over) { cur.back(o, thread); return cur }
  const s = new MessageSession(thread, o)
  alive.set(thread.id, s)
  return s
}

// ───────── Gardé sur l'appareil ─────────
// IndexedDB, comme les journaux du bilan : localStorage est réservé à la progression et à ses copies.
const KEY = 'messages'
const voiceKey = (thread: string, id: number) => `vocal:${thread}:${id}`
type Box = Record<string, Thread>

const readBox = async (): Promise<Box> => { try { const b = await kv<Box | undefined>('readonly', (s) => s.get(KEY)); return b && typeof b === 'object' ? b : {} } catch { return {} } }
// une écriture à la fois : deux conversations ne s'effacent jamais l'une l'autre
let queue: Promise<unknown> = Promise.resolve()
const change = (f: (b: Box) => Box): Promise<void> => {
  const p = queue.then(async () => { const b = f(await readBox()); await kv('readwrite', (s) => s.put(b, KEY)) }).catch(() => {}) as Promise<void>
  queue = p
  return p
}

/** Les conversations écrites en cours, une par thème. */
export const loadThreads = async (): Promise<Thread[]> => { await queue; return Object.values(await readBox()).filter((t) => t && Array.isArray(t.lines) && sceneById(t.scene)) }
/** Garde la suite d'une conversation. Une réponse arrivée trop tard ne remplace pas celle qui a pris sa place. */
export const saveThread = (t: Thread) => change((b) => (b[t.scene] && b[t.scene].id !== t.id ? b : { ...b, [t.scene]: t }))
/** Ouvre une nouvelle conversation sur ce thème. */
export const putThread = (t: Thread) => change((b) => ({ ...b, [t.scene]: t }))
/** Conversation finie : elle est partie dans le bilan, on ne garde ni ses bulles ni ses vocaux. `next` prend sa place, d'un seul coup. */
export async function dropThread(t: Thread, next?: Thread): Promise<void> {
  await change((b) => { if (b[t.scene] && b[t.scene].id !== t.id) return b; const { [t.scene]: _, ...rest } = b; return next ? { ...rest, [t.scene]: next } : rest })
  for (const l of t.lines) if (l.voice) await kv('readwrite', (s) => s.delete(voiceKey(t.id, l.id))).catch(() => {})
}
const keepVoice = (thread: string, id: number, wav: ArrayBuffer) => kv('readwrite', (s) => s.put(wav, voiceKey(thread, id))).then(() => {}, () => {})
const loadVoice = (thread: string, id: number) => kv<ArrayBuffer | undefined>('readonly', (s) => s.get(voiceKey(thread, id))).then((x) => x ?? null, () => null)

/** Une discussion laissée depuis la veille (6 h sans message) est finie : Sora la range dans son carnet et en commence une autre. */
export const STALE = 6 * 3600_000
export const isStale = (t: Thread, now: number) => isChat(sceneById(t.scene)?.kind ?? 'voyage') && now - t.last > STALE && spoken(t) && !t.lines.some((l) => l.state === 'failed' || l.state === 'wait')
