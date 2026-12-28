import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { dayNumber } from '../lib/scheduler'
import { LOOP_DURATIONS, LOOP_FORMATS, LOOP_GAPS, PENDING_LIST_MAX, SECOND_READ_AT, buildLoop, canResume, readsTwice, resumePoint, thinkTime, loadLoopPrefs, loadPending, loadSeen, markSeen, saveLoopPrefs, savePending, type LoopEntry } from '../lib/loop'
import { SPEED_MAX, SPEED_MIN, clampSpeed, speedLabel } from '../lib/stretch'
import { toRomaji } from '../lib/romaji'
import { keepAwake, prefetchJa, setTempo, speak, speakFr, stopSpeaking, unlockSpeech } from '../lib/tts'
import { Icon } from './ui'

// v1.64 : chargé seulement quand on l'ouvre
const Spoken = lazy(() => import('./Spoken').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
const fit = (jp: string) => (jp.length <= 3 ? 56 : jp.length <= 6 ? 40 : jp.length <= 10 ? 28 : 22)

/**
 * v1.21 — Écoute en boucle, comme un lecteur de musique : le japonais, un décompte pour réfléchir,
 * puis la traduction, et ça passe au suivant tout seul. Rien n'est noté.
 */
export function LoopPlayer() {
  const { state, items, setLoop, addListenTime } = useStore()
  const [prefs, setPrefs] = useState(loadLoopPrefs)
  // v1.24 : la liste est refaite à chaque nouveau tour, en commençant par ce qui n'est pas encore passé
  const [gen, setGen] = useState(0)
  const list = useMemo(() => buildLoop(state.cards, items, dayNumber(Date.now()), 400, prefs.fmt, loadSeen()), [prefs.fmt, gen]) // eslint-disable-line
  const [draft, setDraft] = useState(prefs)
  const [setup, setSetup] = useState(false)
  const [playing, setPlaying] = useState(false)
  // v1.28 : une écoute coupée garde sa liste, sa place et son temps → « Reprendre » ou « Recommencer »
  const [pending0] = useState(loadPending)
  const at0 = pending0 && canResume(pending0) ? resumePoint(pending0, prefs.dur) : null
  const [fixed, setFixed] = useState<LoopEntry[] | null>(at0 ? pending0!.list! : null) // la liste de l'écoute en cours, figée
  const [resumable, setResumable] = useState(!!at0)
  const [idx, setIdx] = useState(at0?.idx ?? 0)
  const [left, setLeft] = useState(at0?.left ?? prefs.dur * 60)
  const [cd, setCd] = useState<number | null>(null)
  const [showFr, setShowFr] = useState(false)
  // v1.23 : à la fin, « C'était compliqué ? » → Oui : on réécoute une fois ce qu'on vient d'entendre ; Non : on continue
  // v1.24 : une écoute coupée (appel, appli quittée) est gardée ; au retour on demande « dur ou facile ? »
  const [ask, setAsk] = useState(!!pending0)
  const [again, setAgain] = useState<LoopEntry[] | null>(null)
  const [resumed, setResumed] = useState(!!pending0)
  const heard = useRef<LoopEntry[]>(pending0?.entries ?? []) // ce qui est passé pendant l'écoute en cours, dans l'ordre
  const roundSec = useRef(pending0?.sec ?? 0) // durée écoutée de ce tour
  const base = fixed ?? list
  const pos = useRef({ idx, left })
  if (!again) pos.current = { idx, left }
  const keep = () => savePending({ entries: heard.current, sec: roundSec.current, at: Date.now(), list: base.slice(0, PENDING_LIST_MAX), idx: pos.current.idx, left: pos.current.left })
  const seq = again ?? base
  const cur = seq.length ? seq[idx % seq.length] : null

  useEffect(() => {
    let release = () => {}
    void keepAwake().then((r) => (release = r))
    return () => {
      release()
      stopSpeaking()
      setTempo(1) // la vitesse choisie ne vaut que pour l'écoute
    }
  }, [])
  useEffect(() => setTempo(prefs.speed), [prefs.speed])

  // une carte : japonais → décompte → traduction → la suivante
  // (`replay` relance la même carte quand on touche « précédent » sur la première)
  const [replay, setReplay] = useState(0)
  const nav = useRef(false) // vrai juste après un appui sur précédent / suivant
  useEffect(() => {
    setShowFr(false)
    setCd(null)
    if (!cur) return
    let alive = true
    const touched = nav.current
    nav.current = false
    const run = async () => {
      // v1.22 : petite pause après l'arrêt du son précédent (sur iPhone, relancer la voix tout de suite peut échouer en silence)
      await wait(180)
      if (!alive) return
      if (!playing) {
        if (touched) void speak(cur.it.kana || cur.it.jp) // en pause : on fait juste entendre le mot choisi
        return
      }
      markSeen([cur.it.id])
      if (!again && !heard.current.some((e) => e.it.id === cur.it.id)) {
        heard.current.push(cur)
        keep()
      }
      const nxt = seq[(idx + 1) % seq.length]
      if (nxt) prefetchJa(nxt.it.kana || nxt.it.jp) // v1.26 : le son suivant est prêt à l'avance
      // v1.27 : une lecture ne bloque jamais la suite (au pire 15 s), même sans réseau
      const say = (): Promise<void> => Promise.race([speak(cur.it.kana || cur.it.jp), wait(15_000).then(() => undefined)])
      const t0 = Date.now()
      await say()
      // v1.25 : phrase ou bloc → 2e lecture 4 s plus tard, décompte allongé si besoin
      const twice = readsTwice(cur.tag)
      const total = twice ? thinkTime(prefs.gap, (Date.now() - t0) / 1000) : prefs.gap
      let second: Promise<void> | null = null
      for (let n = total; n > 0; n--) {
        if (!alive) return
        setCd(n)
        if (twice && total - n === SECOND_READ_AT) second = say()
        await wait(1000)
      }
      if (second) await second
      if (!alive) return
      setCd(null)
      setShowFr(true)
      await Promise.race([speakFr(cur.it.fr), wait(15_000)])
      await wait(1500)
      if (!alive) return
      if (again && idx + 1 >= again.length) return endRound() // réécoute finie : on redemande
      setIdx((i) => (i + 1) % seq.length)
    }
    void run()
    return () => {
      alive = false
      stopSpeaking()
    }
  }, [playing, idx, prefs.gap, replay, seq]) // eslint-disable-line

  // le temps qui reste
  useEffect(() => {
    if (!playing || again) return
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000)
    return () => clearInterval(t)
  }, [playing, again])
  // v1.23 : le temps d'écoute (lecture en cours, réécoute comprise) compte dans « Progrès », envoyé toutes les 30 s
  const spent = useRef(0)
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      spent.current++
      if (!again) roundSec.current++
      if (spent.current >= 30) { addListenTime(spent.current); spent.current = 0 }
    }, 1000)
    return () => {
      clearInterval(t)
      if (spent.current) { addListenTime(spent.current); spent.current = 0 }
    }
  }, [playing, again]) // eslint-disable-line
  useEffect(() => {
    if (left === 0 && !again && playing) endRound()
  }, [left]) // eslint-disable-line
  // v1.24 : l'appli passe en arrière-plan (appel, autre appli) → on s'arrête et on garde l'écoute pour le retour
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && playing && heard.current.length) {
        setResumed(true)
        setResumable(!again)
        endRound()
      }
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [playing]) // eslint-disable-line

  function endRound() {
    stopSpeaking()
    if (heard.current.length) keep()
    setPlaying(false)
    setAsk(true)
  }
  /** v1.28 — Reprendre : là où on s'était arrêté, avec le temps qui restait. */
  const resume = () => {
    unlockSpeech()
    if (!fixed) setFixed(list)
    setResumed(false)
    setResumable(false)
    setAsk(false)
    setPlaying(true)
  }
  /** v1.28 — Recommencer : la même liste depuis le début, chrono remis à zéro. */
  const restart = () => {
    unlockSpeech()
    heard.current = []
    roundSec.current = 0
    savePending(null)
    setFixed(base)
    setResumed(false)
    setResumable(false)
    setAgain(null)
    setIdx(0)
    setLeft(prefs.dur * 60)
    setAsk(false)
    setPlaying(true)
  }
  /** Dur : on réécoute une fois chaque mot / phrase de l'écoute qu'on vient de finir. */
  const replayHard = () => {
    unlockSpeech()
    setResumed(false)
    setResumable(false)
    setAgain([...heard.current])
    setIdx(0)
    setAsk(false)
    setPlaying(true)
  }
  /** Facile : nouveau tour, avec ce qui n'est pas encore passé (liste refaite), même durée. */
  const goOn = () => {
    unlockSpeech()
    heard.current = []
    roundSec.current = 0
    savePending(null)
    setResumed(false)
    setResumable(false)
    setFixed(null)
    setAgain(null)
    setGen((g) => g + 1)
    setIdx(0)
    setLeft(prefs.dur * 60)
    setAsk(false)
    setPlaying(true)
  }

  const play = () => {
    unlockSpeech()
    setPlaying((p) => !p)
  }
  // v1.22 : « précédent » revient au mot d'avant et le relit (sur la première carte : la relit)
  const go = (d: number) => {
    if (!seq.length) return
    unlockSpeech()
    nav.current = true
    if (!(d < 0 && idx === 0)) setIdx((i) => (i + d + seq.length) % seq.length)
    setReplay((n) => n + 1)
  }
  const start = () => {
    unlockSpeech()
    saveLoopPrefs(draft)
    setIdx(0)
    heard.current = []
    roundSec.current = 0
    savePending(null)
    setResumed(false)
    setResumable(false)
    setFixed(null)
    setGen((g) => g + 1)
    setAgain(null)
    setAsk(false)
    setPrefs(draft)
    setLeft(draft.dur * 60)
    setSetup(false)
    setPlaying(true)
  }
  const total = prefs.dur * 60
  const [spoken, setSpoken] = useState(false)

  return (
    <motion.div className="study neon loop" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
      <div className="lis-top">
        <button className="icon-btn" onClick={() => setLoop(false)} aria-label="Fermer">{Icon.close()}</button>
        <span className="lis-t">Écoute en boucle</span>
        <span className="lis-left tnum">{again ? `${Math.min(idx + 1, again.length)} / ${again.length}` : fmt(left)}</span>
        <button className="lis-plus" onClick={() => { setDraft(prefs); setTempo(prefs.speed); setSetup((o) => !o); setPlaying(false) }} aria-label="Réglages de l'écoute" aria-expanded={setup}>＋</button>
      </div>
      {setup ? (
        <div className="loop-setup">
          <div className="opt">
            <span>Format<small>de l'écoute</small></span>
            <div className="seg">{LOOP_FORMATS.map((f) => <button key={f.id} aria-pressed={draft.fmt === f.id} onClick={() => setDraft({ ...draft, fmt: f.id })}>{f.label}</button>)}</div>
          </div>
          <div className="opt">
            <span>Durée<small>de l'écoute</small></span>
            <div className="seg">{LOOP_DURATIONS.map((d) => <button key={d} aria-pressed={draft.dur === d} onClick={() => setDraft({ ...draft, dur: d })}>{d} min</button>)}</div>
          </div>
          <div className="opt">
            <span>Temps pour réfléchir<small>avant la traduction</small></span>
            <div className="seg">{LOOP_GAPS.map((g) => <button key={g} aria-pressed={draft.gap === g} onClick={() => setDraft({ ...draft, gap: g })}>{g} s</button>)}</div>
          </div>
          <div className="opt">
            <span>Vitesse de la voix<small>{speedLabel(draft.speed)}</small></span>
            <div className="speed">
              <span aria-hidden="true">🐢</span>
              <input
                type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={draft.speed}
                aria-label="Vitesse de la voix" aria-valuetext={speedLabel(draft.speed)}
                onChange={(e) => setDraft({ ...draft, speed: clampSpeed(Number(e.target.value)) })}
                onPointerUp={() => { unlockSpeech(); setTempo(draft.speed); const s = base[0] ?? list[0]; if (s) void speak(s.it.kana || s.it.jp) }}
                style={{ ['--p' as string]: `${((draft.speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)) * 100}%` }}
              />
              <span aria-hidden="true">🐇</span>
            </div>
          </div>
          <button className="pill-btn" onClick={start}>C'est parti</button>
          <p className="loop-credit">Voix : VOICEVOX:玄野武宏 · Piper siwis</p>
        </div>
      ) : ask ? (
        <div className="lis-stage loop-ask">
          <div className="eyebrow">{resumed ? 'écoute interrompue' : again ? 'réécoute terminée' : 'écoute terminée'}</div>
          <div className="mean">{again ? 'Et cette fois ?' : `Ton écoute (${Math.max(1, Math.round(roundSec.current / 60))} min)`}</div>
          <p className="loop-note">{heard.current.length} élément{heard.current.length > 1 ? 's' : ''} entendu{heard.current.length > 1 ? 's' : ''}. {resumable ? 'On reprend ?' : 'C\'était plutôt dur ou facile ?'}</p>
          {resumable ? (
            <div className="ask-btns">
              <button className="pill-btn" onClick={resume}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                Reprendre <small className="tnum">· {fmt(left)} restantes</small>
              </button>
              <button className="pill-btn ghost" onClick={restart}>Recommencer depuis le début</button>
              <div className="ask-pair">
                <button className="pill-btn ghost" onClick={replayHard} disabled={!heard.current.length}>Dur<small>on réécoute</small></button>
                <button className="pill-btn ghost" onClick={goOn}>Facile<small>d'autres mots</small></button>
              </div>
            </div>
          ) : (
            <div className="ask-btns">
              <button className="pill-btn" onClick={replayHard} disabled={!heard.current.length}>Dur, on les réécoute</button>
              <button className="pill-btn ghost" onClick={goOn}>Facile, on passe à d'autres</button>
            </div>
          )}
        </div>
      ) : (
        <div className="lis-stage">
          {again && <div className="again-tag">réécoute</div>}
          {cur ? (
            <>
              <div className="eyebrow">{cur.label}</div>
              <div className="nbox loop-box">
                <span className="jp w" style={{ fontSize: fit(cur.it.jp) }}>{cur.it.jp}</span>
                {cur.it.kana && cur.it.kana !== cur.it.jp && <span className="jp k">{cur.it.kana}</span>}
                {showFr && <span className="r">{toRomaji(cur.it.kana || cur.it.jp)}</span>}
              </div>
              <div className="cd tnum" aria-live="polite">{cd ?? ''}</div>
              <div className="loop-answer" style={{ visibility: showFr ? 'visible' : 'hidden' }}>
                <div className={'mean' + (cur.it.fr.length > 26 ? ' long' : '')}>{cur.it.fr}</div>
                {cur.it.note && <p className="loop-note">{cur.it.note}</p>}
              </div>
            </>
          ) : (
            <div className="mean long">Rien à écouter pour l'instant.</div>
          )}
        </div>
      )}
      {!playing && !setup && (
        <button className="loop-spoken" onClick={() => { unlockSpeech(); stopSpeaking(); setTempo(1); setSpoken(true) }}>
          <b>Le vrai parlé</b><small>Comprendre les Japonais dans la rue</small>
        </button>
      )}
      {spoken && <Suspense fallback={null}><Spoken onClose={() => { setSpoken(false); setTempo(prefs.speed) }} /></Suspense>}
      <div className="lis-bar"><i style={{ width: `${(again ? Math.min(1, idx / Math.max(1, again.length)) : 1 - left / total) * 100}%` }} /></div>
      <div className="ctrls2">
        <button className="c2" onClick={() => go(-1)} aria-label="Précédent" disabled={!cur || ask}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg>
        </button>
        <button className="c2 main" onClick={play} aria-label={playing ? 'Pause' : 'Lecture'} disabled={!cur || setup || ask}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{playing ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}</svg>
        </button>
        <button className="c2" onClick={() => go(1)} aria-label="Suivant" disabled={!cur || ask}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z" /></svg>
        </button>
      </div>
    </motion.div>
  )
}
