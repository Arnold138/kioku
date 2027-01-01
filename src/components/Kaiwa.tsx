import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useStore, APP_VERSION } from '../lib/store'
import { toRomaji } from '../lib/romaji'
import { keepAwake, setMicAudioSession, speak, speakFr, stopSpeaking, unlockSpeech } from '../lib/tts'
import { CarLive } from './KaiwaCar'
import { aidesResting, REST_MSG, getStatus, toKana, toFr, toGloss, type GlossWord, type Status as ApiStatus, KaiwaError } from '../lib/kaiwa/api'
import { GlossSheet } from './TapSentence'
import { useGlossReady } from '../lib/gloss'
import { localReading } from '../lib/kaiwa/yomi'
import { bitsOf } from '../lib/kaiwa/hear'
import { isCopy } from '../lib/kaiwa/oral'
import { buildVocab } from '../lib/kaiwa/vocab'
import { activityOf } from '../lib/kaiwa/activities'
import { buildPrompt, seedOf } from '../lib/kaiwa/prompt'
import { chatStart, toldFrom } from '../lib/kaiwa/chat'
import { splitPhrase } from '../lib/kaiwa/split'
import { askFor, carnetLine, catchUp, daysAgo, daysOf, dayName, forget, livesOf, loadCarnet, newsFrom, syncCarnet, type Kind, type Page } from '../lib/kaiwa/carnet'
import { asJlpt, cycleSpeed, JLPTS, LEVEL_OF, LS_PREFS, nextJlpt, RATE_OF, SPEEDS, speedName, type Jlpt, type Speed } from '../lib/kaiwa/level'
import { catchNotes, pendingEvals, evalJob, evOf, flushEvals, GOOD, isCounted, isJudged, lastJlpt, MIN_TURNS, notesFor, pendingPages, queueEval, soraTrophies, trendOf, trendText, verdict } from '../lib/kaiwa/estimate'
import { frequentErrors, loadLocal, loadMemory, saveMemory, type KaiwaMemory, type SessionLog } from '../lib/kaiwa/memory'
import { VOYAGE, POUR_TOI, PLAISIR, goalForYou, goalsFor, isChat, needFor, repLabel, repOf, sceneById, sceneOfDay, type Rep, type Scene } from '../lib/kaiwa/scenes'
import { personaOf } from '../lib/kaiwa/persona'
import { GROUPS, placeOf, PLACES, withPlace, type Heard } from '../lib/kaiwa/places'
import { sujetsOf, TOPIC_GROUPS, topicOf } from '../lib/kaiwa/topics'
import { hintKana, KaiwaSession, type Hint, type KaiwaMode, type Line, type Snapshot } from '../lib/kaiwa/session'
import { accuracy, applyToMemory, errorsToCards, hintToCard, type NewCard } from '../lib/kaiwa/result'
import { correctTakes, loadTakes, markTold, type Take } from '../lib/kaiwa/trip'
import { flushLogs, keepLog, newLogId, toLogText, type LogCtx } from '../lib/kaiwa/log'
import { ACQUIRED, acquired, FORM_TALKS, FULL_GOOD, FULL_SAID, FULL_SCENES, nextForm, oralLevel, type OralLevel } from '../lib/kaiwa/oralLevel'
import { digest, loadTalks, refreshTalks, type TalkDigest } from '../lib/talks'
import { requestMicStream, releaseMicStream } from '../lib/kaiwa/audio'
import { Icon, Sheet } from './ui'
import { Messages } from './KaiwaMessages'
import { ART, ICON_BOOK, ICON_NOTES, ICONS, SHORT } from './soraArt'
import { dropThread, isLive, isStale, loadThreads, newThread, STALE, openMessages, pastOf, spoken, toSnapshot, type MessageSession, type Thread, type View } from '../lib/kaiwa/messages'

export type Display = 'kanji' | 'kana' | 'romaji'
type Fr = 'off' | 'screen' | 'voice'
/** v1.38 : fr = traduction française (à l'écran, ou dite à voix haute pour la voiture) ; v1.47 : speed = vitesse de la voix, jlpt = niveau choisi (absent = celui de la dernière conversation, sinon N5) */
export interface Prefs { /** v1.75 : par messages (true) ou à voix haute */ write?: boolean; mode: KaiwaMode; ptt: boolean; display: Display; show: boolean; fr: Fr; speed: Speed; jlpt?: Jlpt; v40?: boolean }
export { LS_PREFS }
export function loadPrefs(): Prefs {
  // v1.40 : le mode Direct (voix en temps réel, façon ChatGPT) devient le mode par défaut, une fois pour toutes
  const d: Prefs = { mode: 'fluide', ptt: false, display: 'kanji', show: false, fr: 'screen', speed: 'lent', v40: true }
  try {
    const p = JSON.parse(localStorage.getItem(LS_PREFS) ?? '{}') as Partial<Prefs>
    return { v40: true, ...(p.write === true ? { write: true } : {}), mode: !p.v40 || p.mode !== 'strict' ? 'fluide' : 'strict', ptt: !!p.ptt, display: p.display === 'kana' || p.display === 'romaji' ? p.display : 'kanji', show: !!p.show, fr: p.fr === 'off' || p.fr === 'voice' ? p.fr : 'screen', speed: p.speed && p.speed in RATE_OF ? p.speed : 'lent', jlpt: asJlpt(p.jlpt) ?? undefined }
  } catch {
    return d
  }
}
const savePrefs = (p: Prefs) => { try { localStorage.setItem(LS_PREFS, JSON.stringify({ ...p, v40: true })) } catch { /* navigation privée */ } }

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.max(0, t) % 60).padStart(2, '0')}`
const mins = (sec: number) => Math.max(0, Math.floor(sec / 60))

/**
 * v1.36 — 会話 : parler avec Sora, un tuteur qui reste à ton niveau (tes mots, tes erreurs, ton palier).
 * Trois écrans : choisir la séance → la conversation → le bilan.
 */
export function Kaiwa() {
  const { state, items, setKaiwa, addCustom, awardSora } = useStore()
  const [phase, setPhase] = useState<'setup' | 'live' | 'text' | 'bilan'>('setup')
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs)
  const setPrefs = (p: Partial<Prefs>) => setPrefsState((cur) => { const n = { ...cur, ...p }; savePrefs(n); return n })
  const [mem, setMem] = useState<KaiwaMemory>(() => loadLocal())
  const [carnet, setCarnet] = useState<Page[]>([])
  const [status, setStatus] = useState<ApiStatus | null>(null)
  const [statusErr, setStatusErr] = useState<KaiwaError | null>(null)
  const [sceneId, setSceneIdState] = useState<string>(() => sceneOfDay(loadLocal().reps).id)
  const picked = useRef(false)
  const setSceneId = (id: string) => { picked.current = true; setSceneIdState(id) }
  const scene = sceneById(sceneId) ?? VOYAGE[0]
  const played = mem.reps[scene.id] ?? 0
  const rep = repOf(played)
  // v1.45.7 : la mission de la séance en cours est figée au départ (au bilan, le compteur a déjà avancé d'une fois)
  const [playing, setPlaying] = useState(0)
  const vocab = useMemo(() => buildVocab(state, items), [state.cards, items]) // eslint-disable-line react-hooks/exhaustive-deps
  const errs = useMemo(() => frequentErrors(mem, Date.now()), [mem])
  // v1.47 : le niveau choisi, et la note de la conversation qui vient de finir
  const jlpt = prefs.jlpt ?? lastJlpt(mem)
  const [ended, setEnded] = useState<{ d: number; counted: boolean; pending: boolean } | null>(null)
  const alive = useRef(true)
  // v1.74 : une note en attente est redemandée toute seule tant que l'écran de Sora est ouvert (2, 5, puis toutes les 10 min)
  const [waitNotes, setWaitNotes] = useState<number[]>(pendingEvals)
  const again = useRef<{ n: number; t?: ReturnType<typeof setTimeout> }>({ n: 0 })
  const estimate = async () => {
    clearTimeout(again.current.t)
    const m = await flushEvals()
    const left = pendingEvals()
    const pages = await loadCarnet()
    if (m) awardSora(soraTrophies(m.sessions))
    if (!alive.current) return
    setWaitNotes(left)
    if (!left.length || m) again.current.n = 0
    if (left.length) again.current.t = setTimeout(() => void estimate(), [120_000, 300_000][again.current.n++] ?? 600_000)
    if (m) setMem(m)
    setCarnet(pages)
    setEnded((e) => (e ? { ...e, pending: false } : e))
  }

  // v1.61 : ses conversations relues (tournures sorties tout seul), pour le pourcentage du niveau
  const [talks, setTalks] = useState<TalkDigest[] | null>(null)
  const levelOf = useCallback((j: Jlpt) => oralLevel(state, items, mem.sessions, talks, j), [state.cards, items, mem.sessions, talks]) // eslint-disable-line react-hooks/exhaustive-deps
  /** le pourcentage juste avant la conversation qui vient de finir */
  const [was, setWas] = useState<OralLevel | null>(null)

  const session = useRef<KaiwaSession | null>(null)
  // v1.45.5 : le journal de la séance en cours (rangé sur le téléphone, envoyé à la fin seulement)
  const logCtx = useRef<LogCtx | null>(null)
  const logSession = (s: KaiwaSession | null) => { if (s && logCtx.current) keepLog(logCtx.current, s.snapshot) }
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [cards, setCards] = useState<NewCard[]>([])
  const [finalAcc, setFinalAcc] = useState<number | null>(null)

  // v1.63 : les phrases dites en voiture sans réseau, corrigées dès qu'il revient
  const [takes, setTakes] = useState<Take[]>([])
  const reviewTakes = useCallback(async () => {
    const show = async () => { const l = await loadTakes(); if (alive.current) setTakes(l); return l }
    if ((await show()).some((t) => !t.verdict)) { await correctTakes(jlpt, LEVEL_OF[jlpt]); await show() }
  }, [jlpt])
  useEffect(() => {
    if (phase !== 'setup') return // pendant un trajet, c'est la séance qui s'en occupe
    void reviewTakes()
    const again = () => { getStatus().then((s) => { if (alive.current) { setStatus(s); setStatusErr(null) } }).catch(() => {}) }
    if (statusErr?.kind === 'network') again() // parti sans réseau, il est peut-être revenu pendant le trajet
    const back = () => { void reviewTakes(); again() }
    window.addEventListener('online', back)
    return () => window.removeEventListener('online', back)
  }, [phase, reviewTakes]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { alive.current = true; return () => { alive.current = false; clearTimeout(again.current.t) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let alive = true
    void flushLogs() // une conversation restée en attente (hors ligne, app fermée) part maintenant
    ready.current = loadMemory().then((m) => {
      if (!alive) return
      setMem(m)
      memNow.current = m
      tidy()
      if (!picked.current) setSceneIdState(sceneOfDay(m.reps).id)
      void catchNotes(m).then(() => estimate()) // une note restée en attente (hors ligne, app fermée) arrive maintenant
    })
    // v1.55 : le carnet de l'appareil tout de suite, puis celui des autres appareils, puis les discussions jamais notées
    void (async () => {
      const show = (l: Page[] | null) => { if (alive && l) setCarnet(l) }
      show(await loadCarnet())
      show(await syncCarnet())
      const wait = pendingPages()
      await new Promise((ok) => setTimeout(ok, 4000)) // d'abord l'écran, et l'envoi des textes en attente
      if (alive) show(await catchUp(wait))
    })()
    // v1.61 : ce que l'appareil sait déjà, puis les conversations nouvelles une fois les textes en attente partis
    void loadTalks().then(async (t) => {
      if (alive) setTalks((cur) => [...t, ...(cur ?? []).filter((x) => !t.some((y) => y.id === x.id))])
      await new Promise((ok) => setTimeout(ok, t.length && t.every((x) => x.f) ? 4000 : 0))
      const more = alive ? await refreshTalks(items) : null
      if (alive && more) setTalks((cur) => [...more, ...(cur ?? []).filter((x) => x.f && !more.some((y) => y.id === x.id))])
    })
    getStatus().then((s) => alive && setStatus(s)).catch((e) => alive && setStatusErr(e instanceof KaiwaError ? e : new KaiwaError(String(e))))
    return () => {
      alive = false
      msg.current?.leave()
      void session.current?.stop()
      logSession(session.current)
      void flushLogs()
      releaseMicStream(micStream.current)
      setMicAudioSession(false) // on rend à Kioku le son « lecture » (marche même en mode silencieux)
    }
  }, [])

  // l'écran reste allumé pendant la conversation
  useEffect(() => {
    if (phase !== 'live') return
    let release = () => {}
    let done = false
    const hold = () => { if (!document.hidden) void keepAwake().then((r) => { release(); release = r; if (done) r() }) }
    hold()
    // v1.46 : iPhone laisse l'écran s'éteindre après un passage dans une autre app → on redemande au retour
    document.addEventListener('visibilitychange', hold)
    return () => { done = true; document.removeEventListener('visibilitychange', hold); release() }
  }, [phase])

  // v1.45.3 : quand il revient dans l'app, le son de Sora et le micro repartent tout seuls
  useEffect(() => {
    if (phase !== 'live') return
    const back = () => {
      const s = session.current
      if (!s) return
      if (document.hidden) { s.hiddenAt = Date.now(); logSession(s); return }
      s.hiddenAt = Date.now()
      setMicAudioSession(true)
      void s.wake()
    }
    // si iPhone refuse de relancer le son sans geste, le premier toucher le relance
    const tap = () => { if (!document.hidden) void session.current?.wake() }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('pageshow', back)
    window.addEventListener('focus', back)
    window.addEventListener('pointerdown', tap, true)
    return () => {
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('pageshow', back)
      window.removeEventListener('focus', back)
      window.removeEventListener('pointerdown', tap, true)
    }
  }, [phase])

  const left = status ? status.capSec - status.usedSec : 0

  const [notice, setNotice] = useState<string | null>(null)
  // v1.40 : le mode réellement utilisé (Direct si Gemini Live est dispo pour sa clé, sinon Pas à pas)
  const liveOk = !status || !!status.models.live
  const mode: KaiwaMode = prefs.mode === 'fluide' && liveOk ? 'fluide' : 'strict'
  const [usedMode, setUsedMode] = useState<KaiwaMode>(mode)

  // v1.40.1 : le micro est demandé pendant le tap, et gardé pour toute la séance (repli Pas à pas compris)
  const micStream = useRef<Promise<MediaStream> | null>(null)
  const releaseMic = () => { releaseMicStream(micStream.current); micStream.current = null }

  // v1.46 : séance en voiture (mains libres, rien à regarder)
  const [car, setCar] = useState(false)

  const open = async (m: KaiwaMode, inCar = false, sc: Scene = scene) => {
    const done = mem.reps[sc.id] ?? 0
    // v1.47 : la séance démarre au palier du niveau choisi ; il monte quand il dit « on va un peu plus loin »
    const level = LEVEL_OF[jlpt]
    const voiceHelp = inCar || prefs.fr === 'voice'
    const now = Date.now()
    const act = activityOf(sc, { rep: repOf(done), jlpt, errors: errs, seed: seedOf(now) })
    // v1.55 : le carnet d'abord ; ses phrases telles quelles seulement pour une discussion pas encore notée
    const chat = isChat(sc.kind)
    const noted = carnet[carnet.length - 1]?.at ?? 0
    const told = toldFrom(mem.sessions.filter((l) => l.d > noted + 60_000))
    const system = buildPrompt({ scene: sc, rep: repOf(done), played: done, level, nbWords: vocab.known.length, known: vocab.known, targets: vocab.targets, errors: errs, facts: mem.facts, mode: m, now, voiceHelp, jlpt, speed: prefs.speed, notes: notesFor(mem.sessions), told, ...(chat ? { carnet: carnetLine(carnet, now) } : {}), car: inCar })
    const s: KaiwaSession = new KaiwaSession({ mode: m, ptt: !inCar && prefs.ptt, car: inCar || undefined, ...(inCar ? { trip: tripOf(jlpt) } : {}), system, runs: withPlace(vocab.runs, sc.id), weak: errs.map((e) => e.point), goals: goalsFor(sc, repOf(done), jlpt), closing: !isChat(sc.kind), chat: isChat(sc.kind), start: act?.start, stay: act?.stay, game: act?.game, ...(sc.kind === 'libre' ? { start: chatStart({ now, seed: seedOf(now), facts: carnet.length ? livesOf(carnet).map((x) => x.text) : mem.facts, told, news: newsFrom(carnet, now, seedOf(now)), again: mem.sessions.some((l) => l.scene === 'libre' && daysAgo(l.d, now) === 0) }) } : {}), level, voiceHelp, jlpt, speed: prefs.speed, micStream: micStream.current ?? undefined, onUpdate: (x) => { if (session.current === s) setSnap(x) } })
    session.current = s
    logCtx.current = { id: newLogId(), at: Date.now(), scene: sc.id, title: sc.title, rep: repOf(done), mode: m, version: APP_VERSION, ...(inCar ? { car: true } : {}) }
    setUsedMode(m)
    setPlaying(done)
    setSnap(s.snapshot)
    await s.start()
    return s
  }

  // v1.48 : « Discuter librement » et la voiture lancent leur séance dans le même toucher, sans passer par le choix d'un thème
  const start = async (inCar = false, sc: Scene = scene) => {
    if (sc.id !== sceneId) setSceneId(sc.id)
    // iPhone : catégorie « lecture + micro » AVANT de créer le son et d'ouvrir le micro (sinon Safari refuse le micro)
    setMicAudioSession(true)
    // une séance précédente (ou en erreur) est fermée sans bruit
    const prev = session.current
    session.current = null
    if (prev) { void prev.stop(); logSession(prev); void flushLogs() }
    releaseMic()
    micStream.current = requestMicStream() // tout de suite, pendant le tap
    setNotice(null)
    setCar(inCar)
    if (inCar) unlockSpeech() // les voix du téléphone (révision sans réseau) doivent aussi être débloquées par ce toucher
    setPhase('live')
    const s = await open(inCar ? 'fluide' : mode, inCar, sc)
    if (inCar) return // en voiture : toujours en Direct (un échec est dit à voix haute, avec « Réessayer »)
    // v1.40 : si le mode Direct ne se connecte pas, on bascule tout seul en Pas à pas (la séance ne s'arrête jamais là)
    if (mode === 'fluide' && s.snapshot.status === 'error' && s.snapshot.errorKind !== 'capped' && s.snapshot.errorKind !== 'login' && s.snapshot.errorKind !== 'mic') {
      session.current = null
      void s.stop()
      setNotice('Le mode Direct ne répond pas pour l\'instant : on continue en Pas à pas.')
      await open('strict', false, sc)
    }
  }

  // toujours la dernière mémoire : deux conversations écrites peuvent se ranger l'une après l'autre
  const memNow = useRef(mem)
  memNow.current = mem
  /** Range une conversation finie : fautes, cartes, souvenirs, journal, et demande sa note en arrière-plan. */
  const record = (sn: Snapshot, scene: Scene, done: number, m0: KaiwaMode, ctx: LogCtx | null, now: number, pages = carnet) => {
    const logId = ctx?.id
    const cards = errorsToCards(sn.errors, useStore.getState().state.custom)
    cards.forEach((c) => addCustom(c))
    const m = applyToMemory(memNow.current, sn, scene.id, m0, now)
    memNow.current = m
    setWas(levelOf(sn.jlpt))
    setMem(m)
    if (ctx) {
      const d = digest({ id: ctx.id, started_at: new Date(ctx.at).toISOString(), sec: sn.elapsed, txt: toLogText(ctx, sn) }, items)
      setTalks((cur) => [...(cur ?? []).filter((x) => x.id !== d.id), d])
    }
    void saveMemory(m)
    // v1.47 : la note se calcule en arrière-plan, le bilan s'affiche tout de suite
    // v1.47.2 : les objectifs sont revérifiés dans la même relecture, même si la conversation est trop courte pour une note
    const judged = isJudged(sn)
    awardSora(soraTrophies(m.sessions, sn, scene.id))
    if (judged) queueEval(evalJob(sn, now, scene.title, goalsFor(scene, repOf(done), sn.jlpt), logId && isChat(scene.kind) ? { id: logId, scene: scene.id, ...askFor(pages, now) } : undefined, m.sessions))
    return { cards, judged }
  }

  // ───────── v1.75 : les messages ─────────
  const [threads, setThreads] = useState<Thread[]>([])
  const msg = useRef<MessageSession | null>(null)
  const [view, setView] = useState<View | null>(null)
  /** Une conversation écrite est finie : même rangement que la voix, sans ses bulles « non envoyées ». */
  const closeThread = (t: Thread, now: number, pages = carnet) => {
    const sc = sceneById(t.scene)!
    const sn = toSnapshot(t, goalsFor(sc, repOf(t.played), t.jlpt), prefs.speed)
    // le début est recalé sur le temps passé : une conversation étalée sur la journée ne compte que ses vraies minutes
    const ctx: LogCtx = { id: t.id, at: now - sn.elapsed * 1000, scene: sc.id, title: sc.title, rep: repOf(t.played), mode: 'strict', version: APP_VERSION, msg: true }
    keepLog(ctx, sn)
    void flushLogs()
    const r = record(sn, sc, t.played, 'strict', ctx, now, pages)
    return { sn, ...r }
  }
  const opening = useRef(false)
  // la mémoire des autres appareils arrive après l'ouverture : rien n'est rangé avant elle, sinon elle effacerait ce qu'on vient d'ajouter
  const ready = useRef<Promise<unknown>>(Promise.resolve())
  const memoryIn = (ms: number) => Promise.race([ready.current.then(() => true, () => true), new Promise<boolean>((ok) => setTimeout(() => ok(false), ms))])
  const tidying = useRef<Promise<unknown>>(Promise.resolve())
  const write = async (sc: Scene = scene) => {
    if (opening.current) return
    opening.current = true
    try {
      if (sc.id !== sceneId) setSceneId(sc.id)
      stopSpeaking()
      await tidying.current
      const now = Date.now()
      let t = (await loadThreads()).find((x) => x.scene === sc.id)
      if (t && isStale(t, now) && (await memoryIn(3000))) t = await tidyOne(t)
      // pas encore commencée (ou rangée) : elle part d'aujourd'hui, sous les anciennes bulles
      if (!t || (!t.lines.length && !(isLive(t) && now - t.started < STALE))) t = newThread({ id: newLogId(), scene: sc.id, played: memNow.current.reps[sc.id] ?? 0, jlpt, level: LEVEL_OF[jlpt], now, past: t?.past })
      // il a changé de niveau entre-temps : Sora suit
      else if (t.jlpt !== jlpt) t = { ...t, jlpt, level: LEVEL_OF[jlpt], ceil: LEVEL_OF[jlpt] }
      const done = t.played
      const m = memNow.current
      const rp = repOf(done)
      const act = activityOf(sc, { rep: rp, jlpt: t.jlpt, errors: errs, seed: seedOf(t.started) })
      const noted = carnet[carnet.length - 1]?.at ?? 0
      const told = toldFrom(m.sessions.filter((l) => l.d > noted + 60_000))
      const system = buildPrompt({ scene: sc, rep: rp, played: done, level: t.level, nbWords: vocab.known.length, known: vocab.known, targets: vocab.targets, errors: errs, facts: m.facts, mode: 'strict', write: true, now: t.started, jlpt: t.jlpt, notes: notesFor(m.sessions), told, ...(isChat(sc.kind) ? { carnet: carnetLine(carnet, now) } : {}) })
      const s: MessageSession = openMessages(t, {
        system, runs: withPlace(vocab.runs, sc.id), weak: errs.map((e) => e.point), goals: goalsFor(sc, rp, t.jlpt), stay: act?.stay, game: act?.game, known: vocab.known.slice(0, 400).join('、'),
        start: sc.kind === 'libre' ? chatStart({ now, seed: seedOf(now), facts: carnet.length ? livesOf(carnet).map((x) => x.text) : m.facts, told, news: newsFrom(carnet, now, seedOf(now)), again: m.sessions.some((l) => l.scene === 'libre' && daysAgo(l.d, now) === 0) }) : act?.start,
        onUpdate: (v) => { if (msg.current === s || !msg.current) setView(v) },
      })
      msg.current = s
      setView(s.view)
      setPhase('text')
      s.start()
    } finally { opening.current = false }
  }
  /** Retour à la liste : la conversation attend. Vide, elle ne laisse rien. */
  const leaveText = () => {
    msg.current?.leave()
    msg.current = null
    setView(null)
    setPhase('setup')
    void loadThreads().then((l) => { if (alive.current) setThreads(l) })
  }
  const finishText = async () => {
    const s = msg.current
    if (!s || finishing.current) return
    // rien écrit : la discussion se vide, mais les anciennes bulles restent à relire
    if (!s.thread.lines.some((l) => l.who === 'me')) {
      const t = s.stop()
      await dropThread(t, t.past.length ? { ...t, lines: [] } : undefined)
      return leaveText()
    }
    finishing.current = true
    try {
      const still = () => msg.current === s
      const sent = await s.settle(still)
      await memoryIn(8000)
      // revenu à la liste entre-temps : la conversation l'attend
      if (!still() || (!sent && s.warn())) return
      if (!spoken(s.thread)) return leaveText() // aucun message n'est parti : ils restent là
      const t = s.stop()
      const now = Date.now()
      const r = closeThread(t, now)
      setCar(false)
      setPlaying(t.played)
      setSnap(r.sn)
      setCards(r.cards)
      setFinalAcc(accuracy(r.sn.lines, r.sn.errors))
      setEnded({ d: now, counted: isCounted(r.sn), pending: r.judged })
      if (r.judged) void estimate()
      setPhase('bilan')
      msg.current = null
      setView(null)
      await dropThread(t, afterOf(t, now))
      const l = await loadThreads()
      if (alive.current) setThreads(l)
    } finally { finishing.current = false }
  }
  /** Après une discussion, la suivante attend, vide, sous ses anciennes bulles. */
  const afterOf = (t: Thread, now: number) => (isChat(sceneById(t.scene)!.kind) ? newThread({ id: newLogId(), scene: t.scene, played: 0, jlpt: t.jlpt, level: t.level, now, past: pastOf(t) }) : undefined)
  /** Une discussion laissée depuis plus de 6 h : rangée comme si tu avais touché « Terminer ». Ses bulles restent à relire. */
  const tidyOne = async (t: Thread): Promise<Thread> => {
    const r = closeThread(t, t.last, await loadCarnet())
    const next = afterOf(t, Date.now())!
    await dropThread(t, next)
    if (r.judged) void estimate()
    return next
  }
  const tidy = () => {
    if (opening.current || msg.current) return
    // un toucher pendant le rangement attend sa fin, il n'est pas perdu
    tidying.current = (async () => {
      for (const t of await loadThreads()) if (isStale(t, Date.now())) await tidyOne(t)
      const l = await loadThreads()
      if (alive.current) setThreads(l)
    })().catch(() => {})
  }

  const finishing = useRef(false)
  const finish = async () => {
    const s = session.current
    if (!s) return setKaiwa(false)
    if (finishing.current) return
    finishing.current = true
    await s.stop()
    releaseMic()
    logSession(s)
    const ctx = logCtx.current
    logCtx.current = null
    void flushLogs()
    const sn = s.snapshot
    const now = Date.now()
    if (sn.elapsed >= 20 && sn.lines.some((l) => l.who === 'me')) {
      const r = record(sn, scene, playing, usedMode, ctx, now)
      setCards(r.cards)
      setFinalAcc(accuracy(sn.lines, sn.errors))
      setEnded({ d: now, counted: isCounted(sn), pending: r.judged })
      if (r.judged) void estimate()
      setPhase('bilan')
      if (car) void speakFr('C\'est enregistré. À bientôt !')
      getStatus().then(setStatus).catch(() => {})
    } else {
      // séance trop courte (ou qui n'a pas démarré) : rien n'est compté, retour au choix
      if (car && sn.takes) void speakFr('C\'est gardé. Sora corrigera tes phrases dès que le réseau revient.')
      session.current = null
      setSnap(null)
      setPhase('setup')
    }
    finishing.current = false
  }

  // fin automatique (il a dit au revoir, ou temps écoulé) → bilan
  useEffect(() => {
    if (phase === 'live' && snap?.status === 'ended') void finish()
  }, [phase, snap?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  // v1.48 : « rejouer » rouvre directement la mission du thème qu'il vient de faire
  const [reopen, setReopen] = useState(false)
  const replayScene = () => {
    setReopen(scene.kind !== 'libre')
    session.current = null
    setSnap(null)
    setCards([])
    setPhase('setup')
  }

  return (
    <motion.div className={'study neon kaiwa' + (phase === 'live' ? ' kw-live' : phase === 'setup' ? ' kw-pick' : phase === 'text' ? ' kw-text' : '')} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
      {phase === 'setup' && (
        <Setup
          close={() => setKaiwa(false)}
          status={status}
          statusErr={statusErr}
          left={left}
          scene={scene}
          rep={rep}
          reps={mem.reps}
          errs={errs.map((e) => e.point)}
          jlpt={jlpt}
          levelOf={levelOf}
          takes={takes}
          carnet={carnet}
          sessions={mem.sessions}
          waitNotes={waitNotes}
          erase={(kind, text, page) => void forget(kind, text, page).then(setCarnet)}
          pick={setSceneId}
          prefs={prefs}
          setPrefs={setPrefs}
          nbWords={vocab.known.length}
          reopen={reopen}
          threads={threads}
          go={(inCar) => void (prefs.write && !inCar ? write() : start(inCar))}
          talk={(inCar) => void (prefs.write && !inCar ? write(sceneById('libre')) : start(inCar, sceneById('libre')))}
        />
      )}
      {phase === 'text' && view && msg.current && <Messages view={view} session={msg.current} scene={scene} prefs={prefs} setPrefs={setPrefs} back={leaveText} end={finishText} />}
      {phase === 'live' && snap && car && <CarLive snap={snap} sceneId={scene.id} session={session.current} end={() => void finish()} retry={() => void start(true)} />}
      {phase === 'live' && snap && !car && (
        <Live snap={snap} scene={scene} played={playing} prefs={{ ...prefs, mode: usedMode }} setPrefs={setPrefs} session={session.current} end={finish} retry={() => void start()} known={vocab.known.slice(0, 400).join('、')} notice={notice} />
      )}
      {phase === 'bilan' && snap && (
        <Bilan snap={snap} scene={scene} played={playing} next={played} cards={cards} acc={finalAcc} sessions={mem.sessions} level={levelOf(snap.jlpt)} was={was} ended={ended} jlpt={jlpt} setJlpt={(j) => setPrefs({ jlpt: j })} left={left} again={replayScene} close={() => setKaiwa(false)} />
      )}
    </motion.div>
  )
}

// ═════════ 1 · Choisir la séance ═════════
/** Dans l'ordre de places.ts : du plus courant au plus rare. */
const scenesOf = (g: string): Scene[] => Object.keys(PLACES).filter((id) => PLACES[id].group === g).flatMap((id) => sceneById(id) ?? [])

/** v1.76 : les trois familles de l'écran Sora. */
type Family = 'voyage' | 'sujets' | 'jeux'
const FAMILIES: Array<[Family, string]> = [['voyage', 'Voyage'], ['sujets', 'Discuter'], ['jeux', 'Jouer']]
export const scenesIn = (f: Family): Scene[] =>
  f === 'voyage' ? GROUPS.flatMap((g) => scenesOf(g.id)) : f === 'sujets' ? TOPIC_GROUPS.flatMap((g) => sujetsOf(g.id)) : [...POUR_TOI, ...PLAISIR].filter((s) => s.kind !== 'libre')

export function tileName(id: string): string {
  const s = SHORT[id] ?? placeOf(id)?.short ?? topicOf(id)?.short ?? sceneById(id)?.title ?? ''
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const Stroke = ({ d, size }: { d: string; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
/** Le dessin d'un groupe : un texte fixe de soraArt.ts, jamais rien qui vienne de la conversation. */
const Art = ({ id }: { id: string }) => (
  <svg className="sp-art" viewBox="0 0 172 84" preserveAspectRatio="xMidYMid slice" style={{ background: ART[id][0] }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ART[id][1] }} />
)

/** v1.48 : tout Sora au même endroit. Discuter d'abord, puis les thèmes, puis les autres possibilités. */
export function Setup(p: {
  close: () => void; status: ApiStatus | null; statusErr: KaiwaError | null; left: number; scene: Scene; rep: Rep; reps: Record<string, number>
  errs: string[]; jlpt?: Jlpt; levelOf?: (j: Jlpt) => OralLevel | null; pick: (id: string) => void; prefs: Prefs; setPrefs: (x: Partial<Prefs>) => void; nbWords: number
  sessions?: SessionLog[]; waitNotes?: number[]; takes?: Take[]; carnet?: Page[]; erase?: (kind: Kind, text: string, page?: string) => void
  reopen?: boolean; threads?: Thread[]; go: (inCar?: boolean) => void; talk: (inCar?: boolean) => void
}) {
  const [sheet, setSheet] = useState<'mission' | 'options' | 'carnet' | 'notes' | 'niveau' | 'trajet' | null>(p.reopen ? 'mission' : null)
  const [more, setMore] = useState(false)
  // v1.76 : trois familles, un dessin par groupe ; un groupe ouvert montre ses thèmes dans une feuille
  const [family, setFamily] = useState<Family>(p.scene.kind === 'sujet' ? 'sujets' : p.scene.kind === 'voyage' || p.scene.kind === 'libre' ? 'voyage' : 'jeux')
  const [group, setGroup] = useState<string | null>(null)
  const place = p.scene.kind === 'voyage' ? placeOf(p.scene.id) : undefined
  const topic = p.scene.kind === 'sujet' ? topicOf(p.scene.id) : undefined
  const here = place?.here ?? topic?.here
  const closeMission = () => { stopSpeaking(); setSheet(null) }
  const blocked = p.statusErr || (p.status && !p.status.ready)
  const canGo = !!p.status?.ready && p.left >= 60
  const noLive = !!p.status?.ready && !p.status.models.live
  const jlpt = p.jlpt ?? 'N5'
  const lvl = p.levelOf?.(jlpt) ?? null
  const up = acquired(lvl) ? nextJlpt(jlpt) : null
  const empty = !!p.status && p.left < 60
  // v1.49.1 : la discussion libre se lance sans attendre la réponse du serveur (le bouton restait gris sur un réseau lent)
  const lastOf = (id: string) => p.threads?.find((t) => t.scene === id)?.lines.filter((l) => l.text.trim()).pop()?.text
  const write = !!p.prefs.write
  // une conversation commencée se relit même sans réseau
  const canTalk = canGo || (!p.status && !p.statusErr) || !!(write && lastOf('libre'))
  // v1.63 : en voiture, on peut partir sans réseau (Sora arrive quand il revient)
  const canCar = (canGo && !noLive) || (!p.status && (!p.statusErr || p.statusErr.kind === 'network'))
  const go = (inCar = false) => { closeMission(); p.go(inCar) }
  const nbDays = daysOf(p.carnet ?? []).length
  const notes = notesOf(p.sessions ?? [], p.waitNotes ?? [])
  const lastNote = notes.find((x) => x.ev)?.ev
  const nbWait = notes.filter((x) => !x.ev).length
  /** une conversation écrite attend sa suite */
  const waiting = (x: Scene) => write && !!lastOf(x.id)
  const mark = <i className="sp-wait" aria-hidden="true" />
  /** un groupe : son dessin et son nom */
  const card = (id: string, title: string, list: Scene[]) => (
    <button key={id} className="sp-card" onClick={() => setGroup(id)} aria-label={title + (list.some(waiting) ? ', conversation en cours' : '')}>
      <Art id={id} />
      <b>{title}</b>
      {list.some(waiting) && mark}
    </button>
  )
  /** un thème : son icône, son nom court, et où tu en es */
  const tile = (x: Scene) => (
    <button key={x.id} className="sp-tile" onClick={() => { p.pick(x.id); setSheet('mission') }} aria-label={x.title + (waiting(x) ? ', conversation en cours' : '')}>
      <span className="sp-ic"><Stroke d={ICONS[x.id]} size={31} />{waiting(x) && mark}</span>
      <b>{tileName(x.id)}</b>
      {waiting(x) ? <small>En cours</small>
        : x.kind === 'particules' && p.errs.length > 0 ? <small className="jp">{p.errs.join(' · ')}</small>
          : (p.reps[x.id] ?? 0) > 0 && (x.kind === 'voyage' || x.kind === 'sujet') ? <Dots n={p.reps[x.id]} /> : null}
    </button>
  )
  const opened = group ? [...TOPIC_GROUPS, ...GROUPS].find((g) => g.id === group) : undefined
  /** des phrases à écouter : japonais, lecture, sens */
  const phrases = (list: Heard[]) => (
    <div className="sp-hear">
      {list.map(([jp, kana, fr]) => (
        <button key={jp} onClick={() => void speak(jp, 0.8)} aria-label={`Écouter : ${jp}`}>
          <span><b className="jp">{jp}</b><small>{p.prefs.display === 'romaji' ? toRomaji(kana) : <span className="jp">{kana}</span>}</small><small>{fr}</small></span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /></svg>
        </button>
      ))}
    </div>
  )
  return (
    <>
      <div className="sp-bar">
        <button className="sp-round" onClick={p.close} aria-label="Retour à l'accueil"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14.5 5-7 7 7 7" /></svg></button>
        <button className="sp-set" onClick={() => setSheet('options')} aria-label={`Réglages de Sora : ${jlpt}, ${speedName(p.prefs.speed)}`}>{jlpt} · {speedName(p.prefs.speed)}</button>
        <button className="sp-round" onClick={() => p.talk(true)} disabled={!canCar} aria-label="Parler en voiture"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 16v-3.5L6 7h12l2 5.500V16zM4 16v2.500M20 16v2.500M4.500 12h15M7.500 14.200h.01M16.500 14.200h.01" /></svg></button>
      </div>
      <div className="kw-scroll">
        <div className="sp-h">
          <h2>Sora</h2>
          {lvl
            ? <button className="sp-lv tnum" onClick={() => setSheet('niveau')} aria-label={`Ton niveau à l'oral : ${jlpt}, ${lvl.pct} %. Voir le détail`}>{jlpt} · {lvl.pct} %<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9.500 6 6 6-6 6" /></svg></button>
            : <span>{jlpt}</span>}
        </div>
        {up && <button className="kw-link" onClick={() => p.setPrefs({ jlpt: up })}>{jlpt} acquis : passer en {up}</button>}
        {blocked && <SetupHelp err={p.statusErr} status={p.status} />}
        {/* v1.75 : la même chose, à voix haute ou en silence */}
        <div className="sp-way" role="radiogroup" aria-label="Comment parler avec Sora">
          <button role="radio" aria-checked={!write} className={write ? '' : 'on'} onClick={() => p.setPrefs({ write: false })}>À voix haute</button>
          <button role="radio" aria-checked={write} className={write ? 'on' : ''} onClick={() => p.setPrefs({ write: true })}>Messages</button>
        </div>
        <button className="sp-cta sp-talk" onClick={() => p.talk()} disabled={!canTalk}>
          <span><b>Discussion libre</b><small>{write && lastOf('libre') ? lastOf('libre') : empty ? 'Plus de minutes ce mois-ci' : write ? 'Écris à Sora, sans un bruit' : 'Raconte ta journée, parle de tout et de rien'}</small></span>
          {write ? <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4c5 0 9 3.300 9 7.500S17 19 12 19c-1 0-2-.130-2.900-.380L4.500 20.500l1.100-3.600C4 15.500 3 13.600 3 11.500 3 7.300 7 4 12 4z" /></svg> :
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></svg>}
        </button>
        {/* v1.44.2 : les minutes ne s'affichent que quand il en reste moins de 30 */}
        {p.status && !empty && p.left < 1800 && <p className="kw-fine tnum">Il reste {mins(p.left)} min ce mois-ci.</p>}

        <div className="sp-two">
          <button onClick={() => setSheet('carnet')} aria-label={`Carnet de Sora : ${nbDays ? `il se souvient de ${nbDays} jour${nbDays > 1 ? 's' : ''} avec toi` : 'encore vide'}`}>
            <Stroke d={ICON_BOOK} size={20} />Carnet
          </button>
          {notes.length > 0 && (
            <button onClick={() => setSheet('notes')} aria-label={`Tes notes : ${[lastNote ? `dernière : ${lastNote.n}/20` : '', nbWait ? `${nbWait} en attente` : ''].filter(Boolean).join(', ')}`}>
              <Stroke d={ICON_NOTES} size={20} /><span>Tes notes<small className="tnum">{[lastNote ? `${lastNote.n}/20` : '', nbWait ? `${nbWait} en attente` : ''].filter(Boolean).join(' · ')}</small></span>
            </button>
          )}
        </div>

        {!!p.takes?.length && (
          <button className="sp-row" onClick={() => setSheet('trajet')}>
            <span><b>Tes phrases en voiture</b><small>{tripText(p.takes)}</small></span>
          </button>
        )}

        <div className="sp-fam" role="radiogroup" aria-label="Choisir un thème">
          {FAMILIES.map(([id, label]) => (
            <button key={id} role="radio" aria-checked={family === id} aria-label={label + (scenesIn(id).some(waiting) ? ', conversation en cours' : '')} className={family === id ? 'on' : ''} onClick={() => setFamily(id)}>{label}{scenesIn(id).some(waiting) && mark}</button>
          ))}
        </div>
        {family === 'voyage' && <div className="sp-cards">{GROUPS.map((g) => card(g.id, g.title, scenesOf(g.id)))}</div>}
        {family === 'sujets' && <div className="sp-cards">{TOPIC_GROUPS.map((g) => card(g.id, g.title, sujetsOf(g.id)))}</div>}
        {family === 'jeux' && <div className="sp-tiles sp-play">{scenesIn('jeux').map(tile)}</div>}
        <p className="kw-fine" style={{ marginTop: 18 }}>Sora connaît tes {p.nbWords} mots, tes erreurs fréquentes et ce que tu lui as raconté.</p>
      </div>

      <Sheet open={!!opened} onClose={() => setGroup(null)}>
        {opened && (
          <div className="sp-sheet sp-themes">
            <Art id={opened.id} />
            <h2>{opened.title}</h2>
            <div className={'sp-tiles' + (family === 'sujets' ? ' sp-talks' : '')}>{[...TOPIC_GROUPS.filter((g) => g.id === opened.id).flatMap((g) => sujetsOf(g.id)), ...scenesOf(opened.id)].map(tile)}</div>
          </div>
        )}
      </Sheet>

      <Sheet open={sheet === 'mission'} onClose={closeMission} footer={
        <div className="sp-foot">
          <button className="sp-cta" onClick={() => go()} disabled={!canGo && !(write && lastOf(p.scene.id))}>{write && lastOf(p.scene.id) ? 'Reprendre la conversation' : empty ? 'Plus de minutes ce mois-ci' : write ? 'Écrire à Sora' : 'Commencer'}</button>
          <button className="sp-alt" onClick={() => go(true)} disabled={!canCar}>En voiture</button>
        </div>
      }>
        <div className="sp-sheet">
          <h2>{p.scene.title}</h2>
          <small>{p.scene.sub}{p.scene.kind === 'voyage' ? ` · ${repLabel(p.reps[p.scene.id] ?? 0)}` : ''}</small>
          {here && <p className="sp-here">{here}</p>}
          <h3>{place ? 'Ta mission' : topic ? 'Pour guider la discussion' : 'Tes objectifs'}</h3>
          <ol>
            {goalsFor(p.scene, p.rep, jlpt).map((g, i) => <li key={i}><i>{i + 1}</i><span>{goalForYou(g)}{needFor(g) > 1 && !/\d/.test(g) ? ` · ${needFor(g)} phrases` : ''}</span></li>)}
          </ol>
          {place && (
            <>
              <h3>Ce que tu vas entendre</h3>
              {phrases(place.hear)}
              <h3>Bon à savoir</h3>
              <p className="sp-tip">{place.tip}</p>
            </>
          )}
          {topic && (
            <>
              <h3>Ce que Sora peut te demander</h3>
              {phrases(topic.asks)}
              <h3>Pour démarrer</h3>
              {phrases(topic.say)}
            </>
          )}
        </div>
      </Sheet>

      <Sheet open={sheet === 'carnet'} onClose={() => setSheet(null)}><Carnet pages={p.carnet ?? []} erase={p.erase} /></Sheet>

      <Sheet open={sheet === 'notes'} onClose={() => setSheet(null)}><Notes list={notes} /></Sheet>

      <Sheet open={sheet === 'trajet'} onClose={() => setSheet(null)}><Trip takes={p.takes ?? []} /></Sheet>

      <Sheet open={sheet === 'niveau'} onClose={() => setSheet(null)}>{p.levelOf && <LevelSheet key={jlpt} start={jlpt} levelOf={p.levelOf} />}</Sheet>

      <Sheet open={sheet === 'options'} onClose={() => setSheet(null)}>
        <div className="sp-sheet">
          <h2>Sora</h2>
          <div className="sp-opt"><span>Niveau</span><Seg value={jlpt} options={JLPTS.map((j) => [j, j] as [Jlpt, string])} onChange={(j) => p.setPrefs({ jlpt: j })} /></div>
          <div className="sp-opt"><span>Vitesse</span><Seg value={p.prefs.speed} options={SPEEDS} onChange={(speed) => p.setPrefs({ speed })} /></div>
          <div className="sp-opt"><span>Français</span><Seg value={p.prefs.fr} options={[['off', 'Non'], ['screen', 'Écran'], ['voice', 'Voix']]} onChange={(fr) => p.setPrefs({ fr })} /></div>
          {more ? (
            <>
              <div className="sp-opt">
                <span>Mode<small>{p.prefs.mode === 'strict' ? 'Chaque phrase est vérifiée' : noLive ? 'Indisponible pour l\'instant' : 'Comme un appel'}</small></span>
                <Seg value={p.prefs.mode} options={[['fluide', 'Direct'], ['strict', 'Pas à pas']]} onChange={(mode) => p.setPrefs({ mode })} />
              </div>
              <div className="sp-opt">
                <span>Parole<small>{p.prefs.ptt ? 'Tu tiens le bouton' : 'Quand tu veux'}</small></span>
                <Seg value={p.prefs.ptt ? 'ptt' : 'libre'} options={[['libre', 'Libre'], ['ptt', 'Appuyer']]} onChange={(v) => p.setPrefs({ ptt: v === 'ptt' })} />
              </div>
            </>
          ) : <button className="sp-alt" onClick={() => setMore(true)}>Plus d'options</button>}
        </div>
      </Sheet>
    </>
  )
}

/** v1.61 : d'où vient le pourcentage, partie par partie, et les tournures du niveau. */
export function LevelSheet({ start, levelOf }: { start: Jlpt; levelOf: (j: Jlpt) => OralLevel | null }) {
  const [j, setJ] = useState<Jlpt>(start)
  const l = levelOf(j)
  if (!l) return null
  const said = l.forms.filter((x) => x.n >= FORM_TALKS).length
  const begun = l.forms.filter((x) => x.n > 0 && x.n < FORM_TALKS).length
  const row = (title: string, value: string, sub: string, part: number) => (
    <div className="sp-part">
      <div><b>{title}</b><span className="tnum">{value}</span></div>
      <div className="kw-lv-bar"><i style={{ width: `${part * 100}%` }} /></div>
      <small>{sub}</small>
    </div>
  )
  return (
    <div className="sp-sheet">
      <h2 className="tnum">{j} · {l.pct} %</h2>
      <small>{l.pct >= ACQUIRED ? 'Niveau acquis à l\'oral.' : `Acquis à partir de ${ACQUIRED} %.`} C'est une estimation, pas une note au JLPT.</small>
      <div className="sp-seg"><Seg value={j} options={JLPTS.map((x) => [x, x] as [Jlpt, string])} onChange={setJ} /></div>
      {row('Mots connus', `${l.words.known} sur ${l.words.total}`, `Les mots ${j} que tu connais dans tes cartes. 30 % du total.`, l.part.words)}
      {row('Mots dits', `${Math.min(l.said, FULL_SAID)} sur ${FULL_SAID}`, `Des mots ${j} différents, dans tes phrases à toi. Redire les mêmes n'ajoute rien. 20 % du total.`, l.part.said)}
      {row('Tournures', `${said} sur ${l.forms.length}`, `Il faut les sortir tout seul dans ${FORM_TALKS} conversations${begun ? ` (${begun} ${begun > 1 ? 'commencées' : 'commencée'})` : ''}. 30 % du total.`, l.part.forms)}
      {row('Conversations', `${Math.min(l.talks.good, FULL_GOOD)} sur ${FULL_GOOD}`, `Notées 15/20 ou plus, avec du nouveau à chaque fois, sur ${FULL_SCENES} thèmes (${Math.min(l.talks.scenes, FULL_SCENES)} pour l'instant). 20 % du total.`, l.part.talks)}
      <h3>Les tournures {j}</h3>
      <ol className="sp-forms">
        {l.forms.map(({ form, n }) => (
          <li key={form.id}>
            <i className={n >= FORM_TALKS ? 'on' : n ? 'half' : ''} aria-hidden="true">{n >= FORM_TALKS ? '✓' : ''}</i>
            <span><b className="jp">{form.jp}</b><small>{form.fr}{n > 0 && n < FORM_TALKS ? ` · ${n} sur ${FORM_TALKS}` : ''}</small></span>
          </li>
        ))}
      </ol>
      <p className="sp-tip">Une phrase lue dans les idées, ou répétée après Sora, ne compte pas.</p>
    </div>
  )
}

/** v1.74 : ses conversations notées ou en attente de note, la plus récente d'abord. */
export const notesOf = (sessions: SessionLog[], wait: number[]) =>
  [...sessions].sort((a, b) => b.d - a.d).map((l) => ({ l, ev: evOf(l) })).filter((x) => x.ev || wait.includes(x.l.d)).slice(0, 20)

export const NOTE_WAIT = 'La réserve gratuite de Google est vide ou le réseau manque. La note arrive toute seule dès que ça revient (la réserve se remplit à 9 h).'
/** v1.74 : « comme un petit examen » : la note de chaque conversation, même arrivée plus tard. */
export function Notes({ list }: { list: ReturnType<typeof notesOf> }) {
  return (
    <div className="sp-sheet kw-notes">
      <h2>Tes notes</h2>
      <small>Sur 20, une par conversation d'au moins {MIN_TURNS} phrases.</small>
      {list.some((x) => !x.ev) && <p className="sp-here">{NOTE_WAIT}</p>}
      {list.map(({ l, ev }) => (
        <section key={l.d}>
          <h3>{sceneById(l.scene)?.title ?? 'Conversation'}<b className="tnum">{ev ? `${ev.n}/20` : 'en attente'}</b></h3>
          <small>{new Date(l.d).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}{ev ? ` · ${verdict(ev.n)}` : ''}</small>
          {ev?.up && <p><small>En progrès</small>{ev.up}</p>}
          {ev?.good && <p><small>Bien</small>{ev.good}</p>}
          {ev?.work && <p><small>À travailler</small>{ev.work}</p>}
        </section>
      ))}
    </div>
  )
}

/** v1.55 : ce que Sora a retenu. Toucher la croix, puis « Effacer » : il oublie la ligne. */
export function Carnet({ pages, erase }: { pages: Page[]; erase?: (kind: Kind, text: string, page?: string) => void }) {
  const [ask, setAsk] = useState<string | null>(null)
  const now = Date.now()
  const line = (kind: Kind, text: string, page?: string) => {
    const k = `${kind}|${page ?? ''}|${text}`
    return (
      <li key={k}>
        <span>{kind === 'sora' && <small>Sora </small>}{text}</span>
        {ask === k
          ? <button className="sp-forget on" onClick={() => { setAsk(null); erase?.(kind, text, page) }}>Effacer</button>
          : <button className="sp-forget" onClick={() => setAsk(k)} aria-label={`Faire oublier : ${text}`}>×</button>}
      </li>
    )
  }
  const lives = livesOf(pages)
  const days = daysOf(pages).filter((d) => d.pages.some((x) => x.jour.length || x.sora.length))
  return (
    <div className="sp-sheet sp-carnet">
      <h2>Carnet de Sora</h2>
      <small>Il le relit avant chaque discussion et le remplit après.</small>
      {!lives.length && !days.length && <p className="sp-here">Encore vide. Parle avec Sora en discussion libre ou sur un sujet : ce que tu racontes s'écrit ici.</p>}
      {lives.length > 0 && <><h3>Ce qu'il sait de toi</h3><ul>{[...lives].reverse().map((x) => line('vie', x.text))}</ul></>}
      {days.map((d) => (
        <section key={d.at}>
          <h3>{daysAgo(d.at, now) === 0 ? 'Aujourd\'hui' : daysAgo(d.at, now) === 1 ? 'Hier' : dayName(d.at)}</h3>
          <ul>{[...d.pages].reverse().flatMap((x) => [...x.jour.map((t) => line('jour', t, x.id)), ...x.sora.map((t) => line('sora', t, x.id))])}</ul>
        </section>
      ))}
    </div>
  )
}

/** v1.63 : ce que la séance en voiture sait des phrases dites sans réseau */
const tripOf = (jlpt: Jlpt) => {
  const fresh = async () => (await loadTakes()).filter((t) => !t.told)
  return {
    waiting: async () => (await fresh()).length,
    correct: async () => { await correctTakes(jlpt, LEVEL_OF[jlpt]); return (await fresh()).filter((t) => t.verdict) },
    told: markTold,
  }
}

export function tripText(ts: Take[]): string {
  const wait = ts.filter((t) => !t.verdict).length
  if (wait) return `${wait} phrase${wait > 1 ? 's' : ''} à corriger dès que le réseau revient`
  const heard = ts.filter((t) => t.verdict !== 'rien')
  const ok = heard.filter((t) => t.verdict === 'juste').length
  return heard.length ? `${ok} juste${ok > 1 ? 's' : ''} sur ${heard.length}` : 'Aucune phrase bien entendue'
}

/** Les phrases dites sans réseau, les dernières d'abord. Toucher une phrase la fait entendre. */
export function Trip({ takes }: { takes: Take[] }) {
  return (
    <div className="sp-sheet">
      <h2>Tes phrases en voiture</h2>
      <small>{tripText(takes)}</small>
      <div className="sp-hear" style={{ marginTop: 14 }}>
        {[...takes].reverse().map((t) => (
          <button key={t.id} onClick={() => void speak(t.correct || t.jp, 0.8)} aria-label={`Écouter : ${t.correct || t.jp}`}>
            <span>
              <small>{t.fr}</small>
              <b className="jp">{t.correct || t.jp}</b>
              {t.verdict === 'faute' && <small>Tu as dit : <span className="jp">{t.heard}</span>{t.explain ? `. ${t.explain}` : ''}</small>}
              <small>{!t.verdict ? 'En attente du réseau' : t.verdict === 'juste' ? 'Juste' : t.verdict === 'faute' ? 'À revoir' : 'Pas bien entendu'}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function SetupHelp({ err, status }: { err: KaiwaError | null; status: ApiStatus | null }) {
  if (err?.kind === 'login') return <div className="kw-help"><b>Connexion nécessaire</b><p>{err.message}</p></div>
  if (err && err.kind === 'network') return <div className="kw-help"><b>Sora est injoignable</b><p>Le réseau manque ici. Touche la voiture en haut : tu peux déjà parler japonais, et Sora te corrigera quand le réseau reviendra.</p></div>
  if (status && !status.hasKey) {
    return (
      <div className="kw-help">
        <b>Une dernière étape : ta clé Gemini</b>
        <ol>
          <li>Sur <b>aistudio.google.com</b> → <i>Get API key</i> → crée une clé, et active la facturation avec une alerte de budget à 5 €.</li>
          <li>Dans <b>Supabase</b> → projet Kioku → <i>Edge Functions</i> → <i>Secrets</i> → ajoute <code>GEMINI_API_KEY</code> avec ta clé.</li>
          <li>Reviens ici : c'est prêt.</li>
        </ol>
      </div>
    )
  }
  return <div className="kw-help"><b>Sora n'est pas prêt</b><p>{err?.message ?? status?.error ?? 'Réessaie dans un instant.'}</p></div>
}

/** v1.47 : la barre du niveau. `from` : d'où elle part, pour la voir avancer au bilan. */
function LevelBar({ pct, from }: { pct: number; from?: number }) {
  const [w, setW] = useState(from ?? pct)
  useEffect(() => { const t = setTimeout(() => setW(pct), 350); return () => clearTimeout(t) }, [pct])
  return <div className="kw-lv-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Niveau oral estimé"><i style={{ width: `${w}%` }} /></div>
}

function Dots({ n }: { n: number }) {
  return (
    <span className="kw-dots" aria-label={`${Math.min(n, 3)} sur 3`}>
      {[0, 1, 2].map((i) => <i key={i} className={i < n ? (n >= 3 ? 'full' : 'on') : ''} />)}
    </span>
  )
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="kw-seg" role="radiogroup">
      {options.map(([v, l]) => <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

// ═════════ 2 · La conversation ═════════
// v1.67 : le personnage n'est téléchargé que dans un thème qui en a un. S'il manque (réseau), la bulle reste.
const NoPersona = () => null
const Persona = lazy(() => import('./Persona').then((m) => ({ default: m.Persona })).catch(() => ({ default: NoPersona as unknown as typeof import('./Persona').Persona })))

export function Live({ snap, scene, played, prefs, setPrefs, session, end, known, notice, retry }: { snap: Snapshot; scene: Scene; played: number; prefs: Prefs; setPrefs: (x: Partial<Prefs>) => void; session: KaiwaSession | null; end: () => void; known?: string; notice?: string | null; retry?: () => void }) {
  const goals = goalsFor(scene, repOf(played), snap.jlpt)
  // v1.45.3 : les idées se rabattent (glisser vers le bas ou toucher la poignée) pour voir ce que Sora a dit
  const [hintsFolded, setHintsFolded] = useState(false)
  // v1.53 : une idée rabattue n'est pas lue, donc elle ne compte pas comme une aide
  useEffect(() => { session?.showIdeas?.(!hintsFolded) }, [session, hintsFolded])
  const soraLine = [...snap.lines].reverse().find((l) => l.who === 'sora')
  const meLine = [...snap.lines].reverse().find((l) => l.who === 'me')
  // v1.48.1 : seulement la faute de la phrase en cours (avant : la dernière de la séance, qui restait affichée)
  const lastErr = snap.card
  const [reveal, setReveal] = useState(false)
  useEffect(() => setReveal(false), [lastErr])
  // v1.37 : il bloque depuis quelques secondes → les idées de début de phrase arrivent toutes seules
  useEffect(() => {
    if (snap.stuck && !snap.hints && !snap.hintsState) void session?.hints(known)
  }, [snap.stuck]) // eslint-disable-line react-hooks/exhaustive-deps
  const label = snap.explaining && snap.status !== 'connecting' ? (snap.status === 'speaking' ? 'Sora t\'explique en français…' : 'En français · dis « c\'est bon » pour reprendre') : snap.offline ? 'Connexion perdue, je reviens…' : snap.status === 'connecting' ? 'Connexion…' : snap.status === 'speaking' ? 'Sora parle…' : snap.status === 'thinking' ? 'Sora réfléchit…' : snap.status === 'listening' ? (snap.hearing ? 'Je t\'écoute…' : prefs.ptt ? 'Appuie pour parler' : 'À toi') : ''
  const orbScale = snap.status === 'listening' && snap.hearing ? 1 + Math.min(0.25, snap.peak * 1.6) : 1
  // v1.40.1 : la sphère respire avec la voix de Sora (lu à chaque image, sans re-rendu React)
  const orbRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (snap.status !== 'speaking' || !session || !orbRef.current) return
    let raf = 0
    let smooth = 0
    const loop = () => {
      smooth = smooth * 0.7 + session.voiceLevel() * 0.3
      if (orbRef.current) orbRef.current.style.transform = `scale(${1 + Math.min(0.18, smooth * 0.5)})`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); if (orbRef.current) orbRef.current.style.transform = '' }
  }, [snap.status, session])

  // v1.67 : dans quelques thèmes, Sora est un personnage derrière son comptoir. Il rapetisse comme la bulle quand il faut de la place.
  const who = personaOf(scene.id)
  const voice = useCallback(() => session?.voiceLevel() ?? 0, [session])
  const tight = snap.status === 'listening' && !hintsFolded && !!(snap.stuck || snap.hints || snap.hintsState)

  if (snap.status === 'error') {
    return (
      <div className="kw-error">
        <b>{snap.dropped ? 'La conversation est en pause' : "La conversation s'est arrêtée"}</b>
        <p>{snap.error}</p>
        {retry && <button className="kw-go" onClick={retry}>{snap.dropped ? 'Reprendre' : 'Réessayer'}</button>}
        <button className={retry ? 'kw-retour' : 'kw-go'} onClick={end}>{snap.elapsed >= 20 && snap.lines.some((l) => l.who === 'me') ? 'Voir le bilan' : 'Retour'}</button>
      </div>
    )
  }

  return (
    <>
      {/* v1.40.1 : écran épuré façon ChatGPT voix — en-tête collé en haut, réglages en petit, Sora en grand */}
      <div className="lis-top kw-top">
        <button className="icon-btn" onClick={end} aria-label="Terminer la conversation">{Icon.close()}</button>
        <span className="lis-t kw-title" title={goals.map(goalForYou).join(' · ')}>{scene.title}<small>{scene.kind === 'voyage' ? `${repLabel(played)} · ` : ''}{fmt(snap.elapsed)}</small></span>
        <span className="kw-level" title="Niveau de Sora">{snap.jlpt}{snap.level > LEVEL_OF[snap.jlpt] ? ' +' : ''}</span>
      </div>
      <div className="kw-toolbar">
        <button className={'kw-mini-chip' + (prefs.show ? ' on' : '')} onClick={() => setPrefs({ show: !prefs.show })} aria-pressed={prefs.show}>Texte</button>
        {prefs.show && (['kanji', 'kana', 'romaji'] as const).map((d) => (
          <button key={d} className={'kw-mini-chip' + (prefs.display === d ? ' on' : '')} onClick={() => setPrefs({ display: d })} aria-pressed={prefs.display === d}>{d === 'kanji' ? '漢字' : d === 'kana' ? 'かな' : 'rōmaji'}</button>
        ))}
        <button className={'kw-mini-chip' + (prefs.fr !== 'off' ? ' on' : '')} onClick={() => setPrefs({ fr: prefs.fr === 'off' ? 'screen' : 'off' })} aria-pressed={prefs.fr !== 'off'}>FR</button>
        <button className={'kw-mini-chip' + (snap.explaining ? ' on' : '')} onClick={() => (snap.explaining ? session?.done() : session?.explain())} aria-pressed={!!snap.explaining}>Explique</button>
        <button className={'kw-mini-chip' + (snap.speed !== 'normal' ? ' on' : '')} onClick={() => { const v = cycleSpeed(snap.speed); session?.setSpeed(v); setPrefs({ speed: v }) }} aria-label={`Vitesse de Sora : ${speedName(snap.speed)}. Toucher pour changer`}>{speedName(snap.speed)}</button>
      </div>
      {who && <Suspense fallback={null}><Persona place={who.place} tag={who.tag} status={snap.status} line={soraLine} hearing={snap.hearing} glad={!!(snap.mission || snap.bye)} small={tight || !!lastErr} voice={voice} /></Suspense>}
      {notice && <p className="kw-notice" role="status">{notice}</p>}

      <div className={'kw-stage top' + (tight ? ' small' : '') + (who ? ' with-ps' : '')}>
        <div ref={orbRef} className={'kw-orb ' + (snap.muted ? 'muted' : snap.status)} style={snap.status === 'speaking' ? undefined : { transform: `scale(${orbScale})` }} aria-hidden="true"><span /></div>
        <span className="kw-state" aria-live="polite">{snap.muted ? 'Micro coupé' : label}</span>
        {prefs.show && soraLine && <SoraText line={soraLine} display={prefs.display} newWord={snap.newWord?.word} />}
        {prefs.fr !== 'off' && soraLine && <SoraFr line={soraLine} />}
        {snap.newWord && <span className="kw-new"><b className="jp">{snap.newWord.word}</b>（{snap.newWord.reading}）· {snap.newWord.meaning}</span>}
      </div>

      {meLine && meLine.text.trim() && (
        <div className="kw-me"><small>Toi{isCopy(meLine) ? ' · 💡 idée de Kioku' : ''}</small><MeText line={meLine} display={prefs.display} />{prefs.fr !== 'off' && <MeFr line={meLine} />}</div>
      )}
      {lastErr && (
        <div className="kw-err">
          <b>{lastErr.light ? 'Petite faute' : `⚠ ${lastErr.type.charAt(0).toUpperCase() + lastErr.type.slice(1)}`}{lastErr.point ? ` · ${lastErr.point}` : ''}</b>
          <span>{lastErr.explain}</span>
          {reveal
            ? (splitPhrase(lastErr.correct) ?? [lastErr.correct]).map((part, i, all) => <span key={i} className="jp kw-fix">{all.length > 1 && <small>{i + 1}</small>}{part}</span>)
            : <button className="kw-link" onClick={() => setReveal(true)}>Voir la correction</button>}
        </div>
      )}

      {/* v1.61.1 : un simple message (avant : un grand bouton, facile à toucher sans le vouloir). La conversation continue. */}
      {snap.bye
        ? <div className="kw-done" role="status"><span><b>À bientôt !</b>La conversation se termine.</span><button onClick={() => session?.keepTalking()}>Continuer</button></div>
        : snap.mission && !snap.explaining && <div className="kw-done" role="status"><span><b>Objectifs remplis</b>Continue, ou dis au revoir pour partir.</span><button onClick={end}>Voir le bilan</button></div>}

      {snap.status === 'listening' && (snap.stuck || snap.hints || snap.hintsState) ? (
        <Hints hints={snap.hints} state={snap.hintsState} retry={() => session?.hints(known)} display={prefs.display} fr={prefs.fr !== 'off'} folded={hintsFolded} setFolded={setHintsFolded} />
      ) : null}
      {snap.status === 'listening' && !snap.explaining && !snap.stuck && !snap.hints && !snap.hintsState && (
        <button className="kw-idea-btn" onClick={() => session?.hints(known)}>💡 Des idées pour répondre</button>
      )}

      <div className="kw-controls bottom">
        <button className="kw-round" onClick={() => session?.replay()} aria-label="Réécouter">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" /></svg>
        </button>
        <MainButton snap={snap} prefs={prefs} session={session} />
        {snap.explaining
          ? <button className="kw-round txt kw-ok" onClick={() => session?.done()} aria-label="C'est bon, on reprend">C'est<br />bon</button>
          : <button className="kw-round txt" onClick={() => session?.simpler()} aria-label="Plus simple">Plus<br />simple</button>}
      </div>
    </>
  )
}

/** v1.37 : idées de début de phrase, et « ＋ » pour en faire une carte dans tes révisions. */
function Hints({ hints, state, retry, display, fr, folded, setFolded }: { hints?: Hint[]; state?: 'loading' | 'error'; retry: () => void; display: Display; fr: boolean; folded: boolean; setFolded: (f: boolean) => void }) {
  const { state: app, addCustom } = useStore()
  const [open, setOpen] = useState<number | null>(null)
  const [added, setAdded] = useState<Set<string>>(new Set())
  const y0 = useRef<number | null>(null)
  if (state === 'loading') return <div className="kw-hints"><span className="kw-hints-h">💡 Je cherche des idées…</span></div>
  if (state === 'error') return <div className="kw-hints"><button className="kw-link" onClick={retry}>💡 Pas d'idées pour l'instant · réessayer</button></div>
  if (!hints?.length) return null
  if (folded) return <button className="kw-hints-pill" onClick={() => setFolded(false)} aria-expanded={false}>💡 Idées ({hints.length})</button>
  // glisser vers le bas (≥ 40 px) sur le panneau = le rabattre
  const down = (e: React.PointerEvent) => { y0.current = e.clientY }
  const up = (e: React.PointerEvent) => { if (y0.current !== null && e.clientY - y0.current > 40) setFolded(true); y0.current = null }
  const add = (h: Hint) => {
    const c = hintToCard(h, app.custom)
    if (c) addCustom(c)
    setAdded((s) => new Set(s).add(h.full))
  }
  return (
    <div className="kw-hints" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { y0.current = null }}>
      <button className="kw-hints-grip" onClick={() => setFolded(true)} aria-label="Rabattre les idées"><i /></button>
      <span className="kw-hints-h">💡 Tu peux commencer par…</span>
      {hints.map((h, i) => (
        <div key={i} className={'kw-hint' + (open === i ? ' open' : '')}>
          <button className="kw-hint-main" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
            {/* v1.38 : la phrase entière et sa traduction tout de suite (plus besoin de toucher) ; toucher = lecture en kana/rōmaji */}
            <span className={display === 'romaji' ? '' : 'jp'}>{display === 'romaji' ? toRomaji(hintKana(h)) : display === 'kana' ? hintKana(h) : h.full}</span>
            <small>
              {open === i && display === 'kanji' && <span className="jp">{hintKana(h)}</span>}
              {open === i && <span>{toRomaji(hintKana(h))}</span>}
              {/* v1.45.3 : FR coché → la traduction tout de suite ; sinon en touchant l'idée */}
              {(fr || open === i) && <em>{h.fr}{h.point && open === i ? ` · ${h.point}` : ''}</em>}
            </small>
          </button>
          <button className="kw-hint-add" onClick={() => add(h)} disabled={added.has(h.full)} aria-label="Ajouter en carte">{added.has(h.full) ? '✓' : '＋'}</button>
        </div>
      ))}
    </div>
  )
}

function MainButton({ snap, prefs, session }: { snap: Snapshot; prefs: Prefs; session: KaiwaSession | null }) {
  if (prefs.ptt) {
    const down = (e: React.PointerEvent) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); session?.pressStart() }
    const up = () => session?.pressEnd()
    return (
      <button className={'kw-mic' + (snap.hearing ? ' on' : '')} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} disabled={snap.status === 'connecting'} aria-label="Maintenir pour parler">
        <Mic size={28} />
      </button>
    )
  }
  // Pas à pas : quand il a fini sa phrase, un tap sur ✓ l'envoie tout de suite
  if (prefs.mode === 'strict' && snap.status === 'listening' && snap.hearing && !snap.muted) {
    return <button className="kw-mic on" onClick={() => session?.doneSpeaking()} aria-label="J'ai fini"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button>
  }
  // v1.40.1 : une seule icône micro, ouvert ou coupé, comme sur ChatGPT
  const muted = !!snap.muted
  return (
    <button className={'kw-mic' + (muted ? ' off' : snap.hearing && snap.peak > 0.05 ? ' on' : '')} onClick={() => session?.setMuted(!muted)} aria-pressed={muted} aria-label={muted ? 'Rouvrir le micro' : 'Couper le micro'}>
      {muted ? <MicOff /> : <Mic size={28} />}
    </button>
  )
}

const Mic = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
)
const MicOff = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 9v3a3 3 0 0 0 5.1 2.1M15 10V6a3 3 0 0 0-5.7-1.3" /><path d="M6 11a6 6 0 0 0 9.5 4.9M18 11a6 6 0 0 1-.6 2.6M12 17v4M4 4l16 16" /></svg>
)

const SENT_END = /[。？！?!]["」』）)]*$/
/**
 * v1.52.2 : une seule traduction par réplique de Sora. Elle part dès que la réplique est finie, ou un peu avant,
 * quand le texte s'arrête sur une fin de phrase (1,5 s depuis la v1.74 : Google envoie le texte par à-coups). Avant : une demande par phrase et par bout de phrase.
 * Si Sora ajoute quelque chose, la traduction du début reste affichée en attendant.
 */
export function useLiveFr(text: string, done: boolean, on: boolean): string | null {
  const whole = on ? text.trim() : ''
  const [ask, setAsk] = useState('')
  const [got, setGot] = useState<{ t: string; fr: string } | null>(null)
  useEffect(() => {
    if (!whole) return
    if (done) { setAsk(whole); return }
    if (!SENT_END.test(whole)) return
    const t = setTimeout(() => setAsk(whole), 1500)
    return () => clearTimeout(t)
  }, [whole, done])
  useEffect(() => {
    if (!on || !ask) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    // v1.48.1 : un échec est redemandé (2 fois au plus)
    const go = (n: number) => void toFr(ask).then((fr) => { if (alive && fr) setGot({ t: ask, fr }) }).catch(() => { if (alive && n < 2 && !aidesResting()) timer = setTimeout(() => go(n + 1), 1200 * (n + 1)) })
    go(0)
    return () => { alive = false; clearTimeout(timer) }
  }, [ask, on])
  return got && whole.startsWith(got.t) ? got.fr : null
}

/** v1.52.1 : Sora est en train d'expliquer en français (la langue n'est connue qu'à la fin) → rien à traduire. */
export const speaksFrench = (t: string) => /^[^\u3040-\u30ff\u4e00-\u9fff]*[a-zà-ÿ]{2,}/i.test(t)

function SoraFr({ line }: { line: Line }) {
  const live = useLiveFr(line.text, !!line.done, !line.fr && line.lang !== 'fr' && (!!line.done || !speaksFrench(line.text)))
  if (line.lang === 'fr') return null
  const fr = line.fr ?? live
  return <p className="kw-sora-fr">{fr ?? (line.done ? (aidesResting() ? <small>{REST_MSG}</small> : '…') : '')}</p>
}

/** v1.74 : sa phrase, dans l'écriture choisie, avec les particules que le correcteur a vraiment entendues. */
export function MeText({ line, display }: { line: Line; display: Display }) {
  const ready = useGlossReady()
  const bits = useMemo(() => bitsOf(line.text, line.heard), [line.text, line.heard])
  const read = (t: string) => {
    if (display === 'kanji' || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(t)) return t
    const w = localReading(t).words
    return display === 'romaji' ? toRomaji(w.map((x) => x.r).join(' ')) : w.map((x) => x.r).join('')
  }
  const shown = useMemo(() => bits.map((b) => ({ ...b, t: read(b.t) })), [bits, display, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  const gap = display === 'romaji' ? ' ' : ''
  return (
    <span className={display === 'romaji' ? 'ro' : 'jp'}>
      {shown.map((b, i) => <span key={i}>{i ? gap : ''}{b.d === '+' ? <u className="kw-heard" title="Entendu dans ta voix">{b.t}</u> : b.d === '-' ? <s className="kw-unheard" title="Pas entendu dans ta voix">{b.t}</s> : b.t}</span>)}
    </span>
  )
}

/** v1.45.3 : sa propre phrase traduite aussi (FR coché). v1.52.2 : donnée par le correcteur ; demandée à part seulement s'il ne répond pas. */
export function MeFr({ line }: { line: Line }) {
  const ja = /[\u3040-\u30ff\u4e00-\u9fff]/.test(line.text)
  // v1.48.1 : sa phrase est traduite en entier, d'un coup (morceau par morceau, 「はい。京都。駅…」 donnait seulement « Kyoto. »)
  const [late, setLate] = useState(0)
  useEffect(() => {
    if (!line.done || line.fr || !ja) return
    const t = setTimeout(() => setLate(line.id), 7000)
    return () => clearTimeout(t)
  }, [line.id, line.done, line.fr, ja])
  const asked = useLiveFr(line.text, true, ja && !line.fr && late === line.id)
  const fr = line.fr ?? asked
  if (!ja || !fr) return null
  return <small className="kw-me-fr">{fr}</small>
}

/** v1.52.2 : découpe en mots faite sur le téléphone, pour pouvoir toucher un mot sans rien demander à Google. */
export function segments(text: string): string[] {
  const S = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter
  return S ? [...new S('ja', { granularity: 'word' }).segment(text)].map((x) => x.segment) : [...text]
}
/** Le mot expliqué qui contient le caractère n° `at` (espaces non comptés). */
export function wordAt(words: GlossWord[], at: number): number {
  let n = 0
  return words.findIndex((w) => (n += w.s.replace(/\s/g, '').length) > at)
}

export function SoraText({ line, display, newWord }: { line: Line; display: Display; newWord?: string }) {
  const [kana, setKana] = useState<string | null>(line.kana ?? null)
  // v1.52.2 : le sens des mots n'est demandé que si tu en touches un (en kana ou rōmaji, il donne aussi la lecture)
  const [words, setWords] = useState<GlossWord[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [wait, setWait] = useState<{ i: number; note: string } | null>(null)
  const tap = useRef(0)
  // v1.74 : かな et rōmaji trouvés tout de suite sur le téléphone ; Google ne sert plus que pour une lecture incertaine
  const dictReady = useGlossReady()
  const local = useMemo(() => (display === 'kanji' || line.lang === 'fr' || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(line.text) ? null : localReading(line.text)), [line.text, line.lang, display === 'kanji', dictReady]) // eslint-disable-line react-hooks/exhaustive-deps
  const toks = useMemo(() => local?.words ?? segments(line.text).map((s) => ({ s, r: s })), [local, line.text])
  const segs = useMemo(() => toks.map((x) => x.s), [toks])
  const ready = line.lang !== 'fr' && !!line.done && !!line.text.trim()
  useEffect(() => {
    setKana(line.kana ?? null)
    setWords(null)
    setOpen(null)
    setWait(null)
    tap.current++
    if (display === 'kanji' || line.kana || !ready || local?.sure) return
    let alive = true
    const plain = () => toKana(line.text).then((k) => alive && setKana(k)).catch(() => {})
    toGloss(line.text).then((w) => { if (!alive) return; if (w) setWords(w); else void plain() }).catch(() => {})
    return () => { alive = false }
  }, [line.id, ready, display, local?.sure]) // eslint-disable-line react-hooks/exhaustive-deps
  const close = useCallback(() => { tap.current++; setOpen(null); setWait(null) }, [])
  const touch = (i: number) => {
    const id = ++tap.current
    const at = segs.slice(0, i).join('').replace(/\s/g, '').length
    setWait({ i, note: 'Je cherche…' })
    toGloss(line.text).then((w) => {
      if (id !== tap.current) return
      if (!w) { setWait({ i, note: 'Pas d’explication pour cette phrase.' }); return }
      setWords(w)
      setWait(null)
      setOpen(wordAt(w, at))
    }).catch(() => { if (id === tap.current) setWait({ i, note: 'Pas de réponse. Touche le mot encore une fois.' }) })
  }
  const waiting = useMemo(() => (wait ? [{ s: segs[wait.i] ?? '', r: segs[wait.i] ?? '', fr: wait.note }] : []), [wait, segs])
  if (line.lang === 'fr') return <p className="kw-sora fr">{line.text}</p>
  if (words) {
    const show = (w: GlossWord) => (display === 'kanji' ? w.s : display === 'romaji' ? toRomaji(w.r || w.s) + ' ' : w.r || w.s)
    const tappable = (w: GlossWord) => !!(w.fr || w.g || w.base)
    return (
      <>
        <p className={'kw-sora tap-sent' + (display === 'romaji' ? ' ro' : ' jp')}>
          {words.map((w, i) => tappable(w)
            ? <span key={i} role="button" tabIndex={0} className={'tap-w' + (open === i ? ' on' : '') + (w.s === newWord ? ' nw' : '')} onClick={(e) => { e.stopPropagation(); setOpen(open === i ? null : i) }} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(i) }}>{show(w)}</span>
            : <span key={i}>{show(w)}</span>)}
        </p>
        <GlossSheet words={open == null || !words[open] || !tappable(words[open]) ? [] : [words[open]]} onClose={close} />
      </>
    )
  }
  if (ready && (display === 'kanji' || !kana)) {
    const show = (i: number) => (display === 'romaji' ? toRomaji(toks[i].r) + ' ' : toks[i].r)
    return (
      <>
        <p className={'kw-sora tap-sent' + (display === 'romaji' ? ' ro' : ' jp')}>
          {segs.map((w, i) => /[\u3040-\u30ff\u3400-\u9fff々a-z0-9]/i.test(w)
            ? <span key={i} role="button" tabIndex={0} className={'tap-w' + (wait?.i === i ? ' on' : '') + (w === newWord ? ' nw' : '')} onClick={(e) => { e.stopPropagation(); touch(i) }} onKeyDown={(e) => { if (e.key === 'Enter') touch(i) }}>{show(i)}</span>
            : <span key={i}>{show(i)}</span>)}
        </p>
        <GlossSheet words={waiting} onClose={close} />
      </>
    )
  }
  if (display === 'kanji') return <p className="kw-sora jp">{marked(line.text, line.unknown ?? [], newWord)}</p>
  if (!kana) return <p className={'kw-sora' + (display === 'romaji' ? ' ro' : ' jp')}>{display === 'romaji' ? toRomaji(toks.map((x) => x.r).join(' ')) : toks.map((x) => x.r).join('')}</p>
  return <p className={'kw-sora' + (display === 'romaji' ? ' ro' : ' jp')}>{display === 'romaji' ? toRomaji(kana) : kana}</p>
}

/** Les mots trop difficiles sont soulignés (orange), le mot nouveau en violet. */
function marked(text: string, unknown: string[], newWord?: string) {
  const marks = [...unknown, ...(newWord ? [newWord] : [])].filter(Boolean)
  if (!marks.length) return text
  const re = new RegExp(`(${marks.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  return text.split(re).map((part, i) => (marks.includes(part) ? <u key={i} className={part === newWord ? 'nw' : 'hard'}>{part}</u> : part))
}

// ═════════ 3 · Le bilan ═════════
/** v1.47 : la note de la conversation, l'avis franc, et la barre qui avance. v1.61 : les tournures sorties tout seul. */
export function LevelCard({ snap, sessions, level, was, ended, jlpt, setJlpt }: { snap: Snapshot; sessions: SessionLog[]; level?: OralLevel | null; was?: OralLevel | null; ended: { d: number; counted: boolean; pending: boolean } | null; jlpt: Jlpt; setJlpt: (j: Jlpt) => void }) {
  const [later, setLater] = useState(false)
  if (!ended) return null
  const mine = sessions.find((l) => l.d === ended.d)
  const ev = mine ? evOf(mine) : null
  const j = snap.jlpt
  const up = acquired(level ?? null) ? nextJlpt(j) : null
  const gained = level && was ? level.forms.filter((x, i) => x.n <= FORM_TALKS && x.n > was.forms[i].n) : []
  const next = level && nextForm(level)
  const same = !!ev && ev.n >= GOOD && !!level && !!was && level.talks.good === was.talks.good
  return (
    <div className="kw-card kw-est">
      <div className="kw-card-h"><b>Niveau oral estimé</b><span>{j}{level ? ` · ${level.pct} %` : ''}</span></div>
      {level && <LevelBar pct={level.pct} from={was?.pct ?? level.pct} />}
      {ev ? (
        <>
          <p className="kw-est-v"><b>{verdict(ev.n)}</b><span>{ev.n}/20</span></p>
          <p>{trendText(trendOf(sessions, ended.d), ev.n)}</p>
          {ev.aid && <p><small>Idées lues</small>{ev.aid.c} de tes {ev.aid.t} phrases {ev.aid.c > 1 ? 'reprenaient' : 'reprenait'} une idée affichée{ev.aid.lost ? ` : −${ev.aid.lost} point${ev.aid.lost > 1 ? 's' : ''}` : ''}. Avec tes mots à toi, tu gagnes tout.</p>}
          {ev.up && <p><small>En progrès</small>{ev.up}</p>}
          {ev.good && <p><small>Bien</small>{ev.good}</p>}
          {ev.work && <p><small>À travailler</small>{ev.work}</p>}
        </>
      ) : (
        <p className="kw-est-w" aria-live="polite">{!ended.counted ? `Pas de note cette fois : il faut au moins ${MIN_TURNS} phrases en japonais, sans coupure.` : ended.pending ? 'Je relis ta conversation…' : `Note en attente. ${NOTE_WAIT} Tu la retrouveras dans « Tes notes », sur l'écran de Sora.`}</p>
      )}
      {same && <p>Bonne note, mais tu as surtout redit ce que tu sais déjà : elle ne fait pas avancer ton niveau. Essaie d'autres mots.</p>}
      {gained.length > 0 && <p><small>Sorti tout seul</small><span className="jp">{gained.map((x) => x.form.jp).join('、')}</span></p>}
      {next && !up && <p><small>À essayer la prochaine fois</small><span className="jp">{next.jp}</span> : {next.fr}</p>}
      {level && acquired(level) && !up && <p><b>{j} acquis.</b></p>}
      {up && jlpt === j && !later && (
        <div className="kw-up">
          <b>{j} acquis ! On passe en {up} ?</b>
          <div><button className="kw-go" onClick={() => setJlpt(up)}>Oui, en {up}</button><button className="kw-quit" onClick={() => setLater(true)}>Pas encore</button></div>
        </div>
      )}
      {up && jlpt === up && <p><b>C'est noté : Sora te parlera en {up}.</b></p>}
    </div>
  )
}

export function Bilan({ snap, scene, played, next, cards, acc, left, again, close, sessions, level, was, ended, jlpt, setJlpt }: { sessions?: SessionLog[]; level?: OralLevel | null; was?: OralLevel | null; ended?: { d: number; counted: boolean; pending: boolean } | null; jlpt?: Jlpt; setJlpt?: (j: Jlpt) => void; snap: Snapshot; scene: Scene; played: number; next: number; cards: NewCard[]; acc: number | null; left: number; again: () => void; close: () => void }) {
  const goals = goalsFor(scene, repOf(played), snap.jlpt)
  const naturals = snap.errors.filter((e) => e.type === 'naturel' && e.natural)
  const turns = snap.lines.filter((l) => l.who === 'me').length
  const used = snap.lines.filter((l) => l.who === 'me' && isCopy(l))
  // v1.47.2 : le résultat vérifié dès qu'il arrive ; sans réseau, ce que Sora a coché en direct
  const checked = ended ? sessions?.find((l) => l.d === ended.d)?.gl : undefined
  const waiting = !checked && !!ended?.pending
  const done = checked?.ok ?? (waiting && !snap.goalsSure ? snap.goals.filter((n) => needFor(goals[n - 1]) === 1) : snap.goals)
  const ok = done.length
  const title = ok === 3 ? 'Mission réussie' : ok > 0 ? 'Bien joué' : 'Séance terminée'
  const nextRep = scene.kind === 'voyage'
  const swipe = useSwipeDown(close)
  return (
    <>
      {/* v1.45.2 : une croix pour fermer le bilan (ou glisser vers le bas) */}
      <div className="lis-top kw-top kw-btop">
        <button className="icon-btn" onClick={close} aria-label="Fermer">{Icon.close()}</button>
      </div>
      <div className="kw-scroll bilan" onTouchStart={swipe.start} onTouchMove={swipe.move} onTouchEnd={swipe.end}>
        <div className="kw-bhead">
          <span className="kw-eyebrow">{scene.title}{scene.kind === 'voyage' ? ` · ${repLabel(played)}` : ''}</span>
          <h2 className="kw-h big">{title}</h2>
          <span className="kw-sub">{fmt(snap.elapsed)} · {turns} réplique{turns > 1 ? 's' : ''}</span>
        </div>
        <div className="kw-stats">
          <div><b className={ok === 3 ? 'g' : ''}>{ok}/3</b><small>objectifs</small></div>
          <div><b>{acc == null ? '—' : `${acc} %`}</b><small>phrases justes</small></div>
          <div><b className="v">{snap.jlpt}</b><small>niveau joué</small></div>
        </div>
        {snap.why === 'temps' && <p className="kw-est-w">La conversation s'est arrêtée parce que le temps est écoulé : 1 heure d'affilée, ou tes minutes du mois.</p>}
        {ended && sessions && <LevelCard snap={snap} sessions={sessions} level={level} was={was} ended={ended} jlpt={jlpt ?? snap.jlpt} setJlpt={setJlpt ?? (() => {})} />}
        <div className="kw-mission">
          {goals.map((g, i) => {
            const won = done.includes(i + 1)
            const need = needFor(g)
            return <span key={i} className={'kw-goal' + (won ? ' done' : ' miss')}><i>{won ? '✓' : waiting ? '…' : '–'}</i>{goalForYou(g)}{!won && need > 1 && checked ? ` · ${Math.min(checked.n[i] ?? 0, need)}/${need} phrases` : ''}</span>
          })}
        </div>
        {cards.length > 0 && (
          <div className="kw-card">
            <div className="kw-card-h"><b>{cards.length} carte{cards.length > 1 ? 's' : ''} ajoutée{cards.length > 1 ? 's' : ''}</b><small>dans tes révisions</small></div>
            {cards.map((c, i) => (
              <div key={i} className="kw-cardrow">
                <span className="jp">{c.jp}</span>
                <small>{c.fr}</small>
              </div>
            ))}
          </div>
        )}
        {snap.errors.filter((e) => e.type !== 'naturel').length > 0 && (
          <div className="kw-card">
            <div className="kw-card-h"><b>Tes erreurs</b></div>
            {snap.errors.filter((e) => e.type !== 'naturel').slice(0, 8).map((e, i) => (
              <div key={i} className="kw-cardrow">
                <span className="jp"><s>{e.said}</s></span>
                <span className="jp g">{e.correct}</span>
                <small>{e.explain}</small>
              </div>
            ))}
          </div>
        )}
        {naturals.length > 0 && (
          <div className="kw-card">
            <div className="kw-card-h"><b>Plus naturel la prochaine fois</b></div>
            {naturals.slice(0, 4).map((e, i) => (
              <div key={i} className="kw-cardrow">
                <small>Tu as dit <span className="jp">「{e.said}」</span></small>
                <span className="jp">「{e.natural}」</span>
              </div>
            ))}
          </div>
        )}
        {used.length > 0 && (
          <div className="kw-card">
            <div className="kw-card-h"><b>Tes phrases venues d'une idée</b><small>{used.length} sur {turns}</small></div>
            {used.slice(0, 8).map((l) => <div key={l.id} className="kw-cardrow"><span className="jp">{l.text}</span></div>)}
          </div>
        )}
        {(snap.allHints?.length ?? 0) > 0 && <HintCards hints={snap.allHints!} />}
        {snap.newWord && (
          <div className="kw-card">
            <div className="kw-card-h"><b>Mot nouveau</b></div>
            <span><b className="jp">{snap.newWord.word}</b>（{snap.newWord.reading}）· {snap.newWord.meaning}</span>
          </div>
        )}
        {snap.summary && <p className="kw-fine">{snap.summary}</p>}
      </div>
      {nextRep && <button className="kw-go" onClick={again}>Rejouer la scène · {repLabel(next)}</button>}
      <button className="kw-quit" onClick={close}>Terminer</button>
    </>
  )
}

/** v1.45.2 : glisser vers le bas (depuis le haut de la page) ferme le bilan. */
function useSwipeDown(close: () => void) {
  const y0 = useRef<number | null>(null)
  return {
    start: (e: React.TouchEvent<HTMLDivElement>) => { y0.current = e.currentTarget.scrollTop <= 0 ? e.touches[0].clientY : null },
    move: (e: React.TouchEvent<HTMLDivElement>) => {
      if (y0.current == null) return
      const dy = e.touches[0].clientY - y0.current
      e.currentTarget.style.transform = dy > 0 ? `translateY(${Math.min(dy, 160) * 0.5}px)` : ''
    },
    end: (e: React.TouchEvent<HTMLDivElement>) => {
      const el = e.currentTarget
      const dy = y0.current == null ? 0 : (e.changedTouches[0]?.clientY ?? 0) - y0.current
      y0.current = null
      el.style.transform = ''
      if (dy > 110) close()
    },
  }
}

/** v1.37 : au bilan, les phrases proposées quand tu as bloqué, à ajouter en cartes. */
function HintCards({ hints }: { hints: Hint[] }) {
  const { state: app, addCustom } = useStore()
  const [added, setAdded] = useState<Set<string>>(new Set())
  const list = hints.filter((h, i) => hints.findIndex((x) => x.full === h.full) === i).slice(0, 9)
  const addAll = () => {
    const next = new Set(added)
    for (const h of list) {
      if (next.has(h.full)) continue
      const c = hintToCard(h, useStore.getState().state.custom)
      if (c) addCustom(c)
      next.add(h.full)
    }
    setAdded(next)
  }
  const exists = (h: Hint) => !hintToCard(h, app.custom)
  return (
    <div className="kw-card">
      <div className="kw-card-h"><b>Là où tu as bloqué</b><button className="kw-link" onClick={addAll}>Tout ajouter</button></div>
      {list.map((h, i) => {
        const done = added.has(h.full) || exists(h)
        return (
          <div key={i} className="kw-cardrow kw-hintrow">
            <span className="grow"><span className="jp">{h.full}</span><small>{h.fr}</small></span>
            <button className="kw-hint-add" disabled={done} onClick={() => { const c = hintToCard(h, useStore.getState().state.custom); if (c) addCustom(c); setAdded((s) => new Set(s).add(h.full)) }} aria-label="Ajouter en carte">{done ? '✓' : '＋'}</button>
          </div>
        )
      })}
    </div>
  )
}
