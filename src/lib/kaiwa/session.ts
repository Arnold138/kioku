// v1.36 — Kioku 会話 : une séance de conversation, en mode Fluide (Gemini Live, voix en direct)
// ou Strict (chaque réplique vérifiée avant d'être lue).
import { call, reportUsage, KaiwaError } from './api'
import { openMic, newAudioContext, Player, toBase64, fromBase64, toWav, rateOf, type Mic } from './audio'
import { checkReply } from './vocab'
import { clampLevel, nextLevel, type Level, type LevelState } from './level'
import { tooHardNote, silenceNote } from './prompt'

export type KaiwaMode = 'fluide' | 'strict'
export type Status = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'ended' | 'error'

export interface Line {
  id: number
  who: 'sora' | 'me'
  text: string
  /** lecture en kana (mode Strict, ou demandée pour l'affichage) */
  kana?: string
  lang?: 'ja' | 'fr'
  /** mots trop difficiles repérés par Kioku */
  unknown?: string[]
  done?: boolean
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
  /** v1.37 (écrit) : le message d'Arnold auquel l'erreur se rapporte */
  line?: number
}

export interface NewWord { word: string; reading: string; meaning: string }

export interface Snapshot {
  status: Status
  lines: Line[]
  level: Level
  goals: number[]
  errors: ErrorRec[]
  successes: string[]
  facts: string[]
  newWord: NewWord | null
  elapsed: number
  maxSec: number
  /** le micro capte (mode Appuyer : bouton tenu ; Strict : écoute en cours) */
  hearing: boolean
  /** niveau sonore du micro, 0 → 1 */
  peak: number
  error?: string
  errorKind?: KaiwaError['kind']
  summary?: string
  sceneEnded: boolean
  /** v1.37 (écrit) : la réplique de Sora en cours de lecture (bouton 🔊) */
  speakingId?: number
}

export interface SessionOpts {
  mode: KaiwaMode
  ptt: boolean
  system: string
  runs: Set<string>
  level: Level
  voice?: string
  /** v1.37 : conversation à l'écrit (pas de micro, voix seulement sur 🔊) */
  written?: boolean
  onUpdate: (s: Snapshot) => void
}

const DEFAULT_MAX = 14 * 60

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
  private lastAudio: { pcm: ArrayBuffer; rate: number } | null = null
  /** v1.37 (écrit) : voix déjà fabriquées, par réplique */
  private voiceCache = new Map<number, { pcm: ArrayBuffer; rate: number }>()
  private busy = false
  private slowAlways = false

  constructor(o: SessionOpts) {
    this.o = o
    this.lv = { level: o.level, streak: 0, misses: 0 }
    this.s = { status: 'connecting', lines: [], level: o.level, goals: [], errors: [], successes: [], facts: [], newWord: null, elapsed: 0, maxSec: DEFAULT_MAX, hearing: false, peak: 0, sceneEnded: false }
  }

  get snapshot() { return this.s }

  private set(p: Partial<Snapshot>) {
    if (this.closed && p.status !== 'ended') return
    this.s = { ...this.s, ...p }
    this.o.onUpdate(this.s)
  }

  private fail(e: unknown) {
    const err = e instanceof KaiwaError ? e : new KaiwaError(e instanceof Error ? e.message : String(e))
    this.set({ status: 'error', error: err.message, errorKind: err.kind })
  }

  /** À appeler depuis un tap. */
  async start() {
    try {
      // les deux réveils partent tout de suite, pendant le tap (règle de Safari)
      const wake = Promise.all([this.player.unlock(), this.micCtx.state === 'suspended' ? this.micCtx.resume().catch(() => {}) : Promise.resolve()])
      await wake
      this.t0 = Date.now()
      this.tick = setInterval(() => this.onTick(), 1000)
      if (this.o.mode === 'fluide') await this.startLive()
      else if (this.o.written) await this.startWritten()
      else await this.startStrict()
    } catch (e) {
      this.fail(e)
    }
  }

  private onTick() {
    const elapsed = Math.round((Date.now() - this.t0) / 1000)
    this.set({ elapsed })
    // les minutes sont comptées au fil de l'eau (mode Fluide), pour que le plafond tienne même si l'app se ferme
    if (this.o.mode === 'fluide' && elapsed - this.reported >= 60) {
      const sec = elapsed - this.reported
      this.reported = elapsed
      void reportUsage(sec).catch(() => { this.reported -= sec })
    }
    if (elapsed >= this.s.maxSec && this.s.status !== 'ended') void this.stop()
  }

  // ───────── Lignes de la conversation ─────────
  private push(who: Line['who'], text: string, extra: Partial<Line> = {}): Line {
    const line: Line = { id: ++this.seq, who, text, ...extra }
    this.set({ lines: [...this.s.lines, line] })
    return line
  }

  private appendTo(who: Line['who'], chunk: string) {
    const lines = this.s.lines
    const last = lines[lines.length - 1]
    if (last && last.who === who && !last.done) {
      this.set({ lines: [...lines.slice(0, -1), { ...last, text: last.text + chunk }] })
    } else {
      // une nouvelle réplique : la précédente de l'autre personne est terminée
      const closedLines = last && !last.done ? [...lines.slice(0, -1), { ...last, done: true }] : lines
      this.s = { ...this.s, lines: closedLines }
      this.push(who, chunk)
    }
  }

  private updateLine(id: number, p: Partial<Line>) {
    this.set({ lines: this.s.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) })
  }

  // ───────── Ce que Sora note pendant la séance (outils du mode Fluide, champs du mode Strict) ─────────
  private onTool(name: string, a: Record<string, unknown>) {
    const str = (k: string) => (typeof a[k] === 'string' ? (a[k] as string) : '')
    if (name === 'set_level') {
      const level = clampLevel(Number(a.level))
      this.lv = { level, streak: 0, misses: 0 }
      this.set({ level })
    } else if (name === 'log_error') {
      const e: ErrorRec = { type: str('type') || 'particule', point: str('point'), said: str('said'), correct: str('correct'), correct_kana: str('correct_kana') || undefined, natural: str('natural') || undefined, fr: str('fr'), explain: str('explain'), line: typeof a.line === 'number' ? a.line : undefined }
      if (e.correct) this.set({ errors: [...this.s.errors, e] })
    } else if (name === 'success') {
      if (str('point')) this.set({ successes: [...this.s.successes, str('point')] })
    } else if (name === 'objective_done') {
      const n = Number(a.n)
      if (n >= 1 && n <= 3 && !this.s.goals.includes(n)) this.set({ goals: [...this.s.goals, n].sort() })
    } else if (name === 'new_word') {
      if (!this.s.newWord && str('word')) this.set({ newWord: { word: str('word'), reading: str('reading'), meaning: str('meaning') } })
    } else if (name === 'remember') {
      if (str('fact')) this.set({ facts: [...this.s.facts, str('fact')] })
    } else if (name === 'end_scene') {
      this.set({ sceneEnded: true, summary: str('summary') || undefined })
    }
  }

  // ═════════ Mode Fluide : Gemini Live ═════════
  private async startLive() {
    const t = await call<{ wsUrl: string; setup: unknown; maxSec: number }>('token', { system: this.o.system, voice: this.o.voice ?? 'Puck', ptt: this.o.ptt })
    this.set({ maxSec: Math.max(60, t.maxSec || DEFAULT_MAX) })
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(t.wsUrl)
      this.ws = ws
      let ready = false
      const guard = setTimeout(() => { if (!ready) reject(new KaiwaError('Gemini ne répond pas. Réessaie dans un instant.', 'network')) }, 15000)
      ws.onopen = () => ws.send(JSON.stringify(t.setup))
      ws.onerror = () => { if (!ready) { clearTimeout(guard); reject(new KaiwaError('Connexion à Gemini impossible.', 'network')) } }
      ws.onclose = (ev) => {
        clearTimeout(guard)
        if (!ready) reject(new KaiwaError(`Gemini a refusé la séance${ev.reason ? ` : ${ev.reason}` : ''}.`))
        else if (!this.closed) void this.stop()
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
        this.onLive(msg)
      }
    })
    this.mic = await openMic((pcm, peak) => {
      this.set({ peak })
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
      if (this.o.ptt && !this.streaming) return
      this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: toBase64(pcm), mimeType: 'audio/pcm;rate=16000' } } }))
      if (!this.o.ptt && peak > 0.06) this.clearSilence()
    }, this.micCtx)
    this.set({ status: 'thinking', hearing: !this.o.ptt })
    this.sendText('(Début de la séance. Ouvre la scène en jouant ton rôle.)', true)
  }

  private sendText(text: string, turnComplete: boolean) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete } }))
  }

  private onLive(msg: Record<string, unknown>) {
    const sc = msg.serverContent as Record<string, unknown> | undefined
    if (sc) {
      const parts = ((sc.modelTurn as { parts?: Array<{ inlineData?: { data: string; mimeType?: string } }> } | undefined)?.parts) ?? []
      for (const p of parts) {
        if (p.inlineData?.data) {
          this.player.push(fromBase64(p.inlineData.data), rateOf(p.inlineData.mimeType ?? ''))
          if (this.s.status !== 'speaking') this.set({ status: 'speaking' })
          this.clearSilence()
        }
      }
      const out = (sc.outputTranscription as { text?: string } | undefined)?.text
      if (out) this.appendTo('sora', out)
      const inp = (sc.inputTranscription as { text?: string } | undefined)?.text
      if (inp) {
        this.appendTo('me', inp)
        this.clearSilence()
      }
      if (sc.interrupted) this.player.stop()
      if (sc.turnComplete) this.onLiveTurnDone()
    }
    const tc = msg.toolCall as { functionCalls?: Array<{ id: string; name: string; args?: Record<string, unknown> }> } | undefined
    if (tc?.functionCalls?.length) {
      for (const f of tc.functionCalls) this.onTool(f.name, f.args ?? {})
      this.ws?.send(JSON.stringify({ toolResponse: { functionResponses: tc.functionCalls.map((f) => ({ id: f.id, name: f.name, response: { result: 'ok' } })) } }))
    }
    if (msg.goAway) void this.stop()
  }

  private onLiveTurnDone() {
    const lines = this.s.lines
    const last = [...lines].reverse().find((l) => l.who === 'sora' && !this.checked.has(l.id))
    if (last) {
      this.checked.add(last.id)
      const text = last.text.trim()
      const ja = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text) && !/[a-zA-Zàéèç]{4,}/.test(text)
      const c = ja ? checkReply(text, this.s.level, this.o.runs, this.s.newWord ? [this.s.newWord.word] : []) : null
      this.updateLine(last.id, { done: true, lang: ja ? 'ja' : 'fr', unknown: c?.unknown.length ? c.unknown : undefined })
      if (c && !c.ok) this.sendText(tooHardNote(c.unknown, c.tooLong, c.questions, this.s.level), false)
    }
    this.set({ status: 'listening' })
    this.nudgedThisTurn = false
    // il se tait : Sora redit plus simplement (mode Libre seulement ; en mode Appuyer, il réfléchit tranquillement)
    if (!this.o.ptt) {
      const wait = () => {
        this.clearSilence()
        this.silenceTimer = setTimeout(() => {
          if (this.player.playing) return wait()
          if (this.nudgedThisTurn || this.s.status !== 'listening') return
          this.nudgedThisTurn = true
          this.sendText(silenceNote(this.s.level), true)
        }, 9000)
      }
      wait()
    }
  }

  private clearSilence() {
    if (this.silenceTimer) clearTimeout(this.silenceTimer)
    this.silenceTimer = undefined
  }

  // ═════════ Mode Strict : réplique écrite, vérifiée, puis lue ═════════
  private async startStrict() {
    this.mic = await openMic((pcm, peak) => this.onStrictAudio(pcm, peak), this.micCtx)
    await this.strictTurn({})
  }

  private onStrictAudio(pcm: ArrayBuffer, peak: number) {
    this.set({ peak })
    if (!this.recOn) return
    this.rec.push(pcm)
    if (this.o.ptt) return
    // mode Libre : la fin de ta phrase = 1,2 s de silence après avoir parlé ; rien pendant 10 s = silence
    if (peak > 0.05) { this.speechSeen++; this.quiet = 0 } else this.quiet++
    if (this.speechSeen >= 2 && this.quiet >= 12) void this.finishListening(false)
    else if (this.speechSeen < 2) {
      this.waitQuiet++
      if (this.waitQuiet >= 100) void this.finishListening(true)
    }
    if (this.rec.length >= 250) void this.finishListening(false) // 25 s au plus
  }

  private listen() {
    this.rec = []
    this.speechSeen = 0
    this.quiet = 0
    this.waitQuiet = 0
    this.recOn = !this.o.ptt
    this.set({ status: 'listening', hearing: this.recOn })
  }

  private async finishListening(silent: boolean) {
    if (!this.recOn || this.busy) return
    this.recOn = false
    this.set({ hearing: false })
    const chunks = this.rec
    this.rec = []
    if (silent || !chunks.length) await this.strictTurn({ silent: true })
    else await this.strictTurn({ wav: toWav(chunks), sec: chunks.length / 10 })
  }

  // ═════════ v1.37 — À l'écrit : même vérification que le mode Strict, sans micro ═════════
  private async startWritten() {
    this.set({ maxSec: 45 * 60 })
    await this.strictTurn({})
  }

  /** Envoie un message écrit. Renvoie false si Sora est encore en train de répondre. */
  sendMessage(text: string): boolean {
    const t = text.trim()
    if (!t || this.closed || this.busy || !this.o.written) return false
    const line = this.push('me', t, { done: true })
    void this.strictTurn({ typed: t, lineId: line.id })
    return true
  }

  /** 🔊 : lit une réplique de Sora (la voix est fabriquée une seule fois). */
  async speak(lineId: number) {
    const line = this.s.lines.find((l) => l.id === lineId && l.who === 'sora')
    if (!line || this.closed) return
    this.player.stop()
    this.set({ speakingId: lineId })
    try {
      let a = this.voiceCache.get(lineId)
      if (!a) {
        const r = await call<{ audio: string; mime: string }>('tts', { text: line.text, voice: this.o.voice ?? 'Puck', slow: this.slowAlways || this.lv.level <= 2, lang: line.lang === 'fr' ? 'fr' : 'ja' })
        if (!r.audio) return
        a = { pcm: fromBase64(r.audio), rate: rateOf(r.mime) }
        this.voiceCache.set(lineId, a)
      }
      if (this.s.speakingId !== lineId) return
      await this.player.playAll(a.pcm, a.rate)
    } catch {
      /* pas de voix : le texte reste lisible */
    } finally {
      if (this.s.speakingId === lineId) this.set({ speakingId: undefined })
    }
  }

  private async strictTurn(t: { wav?: ArrayBuffer; sec?: number; silent?: boolean; note?: string; typed?: string; lineId?: number }) {
    if (this.closed) return
    this.busy = true
    this.set({ status: 'thinking' })
    try {
      const lvlNote = `[Kioku] Palier à utiliser pour ta réplique : ${this.lv.level}.`
      const text = t.silent ? `[Kioku] Arnold n'a rien dit depuis 10 secondes. ${lvlNote}` : t.note ? `${t.note} ${lvlNote}` : lvlNote
      const typed = t.typed != null ? `Message d'Arnold : 「${t.typed}」\n${text}` : text
      let r = await call<StrictReply>('strict', { system: this.o.system, history: this.history, audio: t.wav ? toBase64(t.wav) : undefined, mime: 'audio/wav', text: typed, sec: t.typed != null ? 2 : Math.round((t.sec ?? 0) + 6) })
      // à l'écrit, on sait exactement ce qu'il a écrit
      const heard = (t.typed ?? r.heard ?? '').trim()
      if (t.typed != null) {
        this.history.push({ role: 'user', text: heard })
        const soraLen = (this.history.filter((h) => h.role === 'model').pop()?.text ?? '').length
        this.lv = nextLevel(this.lv, { heard, errors: (r.errors ?? []).filter((e) => e.type !== 'naturel').length, soraLen })
      } else if (!t.wav && !t.silent) {
        // début de séance ou consigne (« Plus simple ») : gardée dans l'historique pour que les tours restent alternés
        this.history.push({ role: 'user', text: t.note ?? '(début de la séance)' })
      } else {
        if (heard) this.push('me', heard, { done: true })
        this.history.push({ role: 'user', text: heard || '(silence)' })
        const soraLen = (this.history.filter((h) => h.role === 'model').pop()?.text ?? '').length
        this.lv = nextLevel(this.lv, { heard, errors: (r.errors ?? []).filter((e) => e.type !== 'naturel').length, soraLen, silent: t.silent })
      }
      // contrôle de la réplique, une seule réécriture si besoin
      if (r.lang !== 'fr') {
        const allow = this.s.newWord ? [this.s.newWord.word] : r.new_word?.word ? [r.new_word.word] : []
        let c = checkReply(r.reply, this.lv.level, this.o.runs, allow)
        if (!c.ok) {
          const fix = tooHardNote(c.unknown, c.tooLong, c.questions, this.lv.level, true) + ` Ta réplique était : 「${r.reply}」. Arnold avait dit : 「${heard || '(rien)'}」. Ne note aucune erreur cette fois (errors vide).`
          const r2 = await call<StrictReply>('strict', { system: this.o.system, history: this.history, text: fix, sec: 3 })
          const c2 = r2.lang === 'fr' ? null : checkReply(r2.reply, this.lv.level, this.o.runs, allow)
          // on garde l'analyse du premier passage (erreurs, objectifs…) et seulement la nouvelle réplique
          if (!c2 || c2.unknown.length <= c.unknown.length) {
            r = { ...r, reply: r2.reply, kana: r2.kana, lang: r2.lang, new_word: r.new_word ?? r2.new_word ?? null }
            c = c2 ?? c
          }
        }
        this.applyStrict(r, c.unknown, t.lineId)
      } else this.applyStrict(r, [], t.lineId)
      this.history.push({ role: 'model', text: r.reply })
      this.busy = false
      if (this.o.written) {
        // à l'écrit : pas de voix automatique (🔊 sur chaque réplique)
        if (this.s.sceneEnded) return void this.stop()
        this.set({ status: 'listening' })
        return
      }
      await this.say(r.reply, r.lang === 'fr' ? 'fr' : 'ja')
      if (this.s.sceneEnded) return void this.stop()
      if (!this.closed) this.listen()
    } catch (e) {
      this.busy = false
      this.fail(e)
    }
  }

  private applyStrict(r: StrictReply, unknown: string[], lineId?: number) {
    for (const e of r.errors ?? []) this.onTool('log_error', { ...(e as unknown as Record<string, unknown>), line: lineId })
    for (const p of r.successes ?? []) this.onTool('success', { point: p })
    for (const n of r.objectives_done ?? []) this.onTool('objective_done', { n })
    if (r.new_word?.word) this.onTool('new_word', r.new_word as unknown as Record<string, unknown>)
    for (const f of r.remember ?? []) this.onTool('remember', { fact: f })
    if (r.scene_end) this.onTool('end_scene', { summary: r.summary ?? '' })
    this.set({ level: this.lv.level })
    this.push('sora', r.reply, { kana: r.kana || undefined, lang: r.lang === 'fr' ? 'fr' : 'ja', unknown: unknown.length ? unknown : undefined, done: true })
  }

  private async say(text: string, lang: 'ja' | 'fr') {
    this.set({ status: 'speaking' })
    try {
      const a = await call<{ audio: string; mime: string }>('tts', { text, voice: this.o.voice ?? 'Puck', slow: this.slowAlways || this.lv.level <= 2, lang })
      if (!a.audio) return
      this.lastAudio = { pcm: fromBase64(a.audio), rate: rateOf(a.mime) }
      await this.player.playAll(this.lastAudio.pcm, this.lastAudio.rate)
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
      this.ws?.send(JSON.stringify({ realtimeInput: { activityStart: {} } }))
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
      this.ws?.send(JSON.stringify({ realtimeInput: { activityEnd: {} } }))
      this.set({ hearing: false, status: 'thinking' })
    } else void this.finishListening(false)
  }

  /** Mode Strict, écoute libre : « J'ai fini ». */
  doneSpeaking() {
    if (this.o.mode === 'strict' && this.recOn) void this.finishListening(false)
  }

  /** Réécouter la dernière réplique de Sora. */
  async replay() {
    if (this.o.mode === 'strict' && this.lastAudio && !this.busy) {
      this.recOn = false
      await this.player.playAll(this.lastAudio.pcm, this.lastAudio.rate)
      this.listen()
    } else if (this.o.mode === 'fluide') {
      this.sendText('[Kioku] Arnold demande : もう一回. Répète exactement ta dernière réplique, plus lentement.', true)
    }
  }

  /** « Plus simple » : Sora redit sa dernière réplique plus simplement, un palier plus bas. */
  async simpler() {
    const level = clampLevel(this.s.level - 1)
    this.lv = { level, streak: 0, misses: 0 }
    this.set({ level })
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

  /** « ゆっくり » : Sora parle plus lentement jusqu'à la fin de la séance. */
  slower() {
    this.slowAlways = true
    if (this.o.mode === 'fluide') this.sendText("[Kioku] Arnold demande ゆっくり : parle nettement plus lentement, en articulant, jusqu'à la fin de la séance. Ne réponds pas à cette note.", false)
  }

  /** Fin de la séance (bouton, fin de scène, temps écoulé). */
  async stop(): Promise<void> {
    if (this.closed) return
    this.closed = true
    clearInterval(this.tick)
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
    const lines = this.s.lines.map((l) => (l.done ? l : { ...l, done: true }))
    this.s = { ...this.s, lines, elapsed, status: 'ended', hearing: false, peak: 0 }
    this.o.onUpdate(this.s)
  }
}

interface StrictReply {
  heard: string
  reply: string
  lang: 'ja' | 'fr'
  kana: string
  level: number
  errors?: ErrorRec[]
  successes?: string[]
  objectives_done?: number[]
  new_word?: NewWord | null
  remember?: string[]
  scene_end?: boolean
  summary?: string
}
