// v1.75 — 会話 par messages : l'écran des Messages de l'iPhone, avec Sora au bout du fil. Aucun son sans un toucher.
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { newAudioContext, openMic, releaseMicStream, requestMicStream, toWav, type Mic } from '../lib/kaiwa/audio'
import { REST_MSG, toFr } from '../lib/kaiwa/api'
import type { MessageSession, Msg, View } from '../lib/kaiwa/messages'
import { goalForYou, goalsFor, repOf, type Scene } from '../lib/kaiwa/scenes'
import { hintKana, type Hint } from '../lib/kaiwa/session'
import { compare, kanaWord, quoted, romajiOf, roWord, type Yomi } from '../lib/kaiwa/yomi'
import { useGlossReady } from '../lib/gloss'
import { canSpeak, setMicAudioSession, speak, stopSpeaking } from '../lib/tts'
import { MeText, SoraText, type Display, type Prefs } from './Kaiwa'
import { Sheet, useScrollLock, useVisibleHeight } from './ui'

/** Un vocal dure 60 s au plus ; il s'arrête alors et attend d'être envoyé. */
const MAX_VOICE = 60
/** En dessous, le micro n'a rien capté (volume de 0 à 1). */
const SILENT = 0.012
const hour = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
export function dayLabel(t: number, now: number): string {
  const day = (x: number) => new Date(x).setHours(12, 0, 0, 0)
  const n = Math.round((day(now) - day(t)) / 86400_000)
  return n <= 0 ? 'Aujourd\'hui' : n === 1 ? 'Hier' : new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ')
}
/** Une date au-dessus d'une bulle : la première, puis après une pause d'une heure. */
export const showsTime = (l: Msg, prev?: Msg) => !prev || l.at - prev.at > 3600_000
/** L'onde d'un vocal : 28 barres, quelle que soit sa durée. */
export function bars(peaks: number[], n = 28): number[] {
  if (!peaks.length) return Array(n).fill(0.1)
  const top = Math.max(0.05, ...peaks)
  return Array.from({ length: n }, (_, i) => {
    const a = Math.floor((i * peaks.length) / n)
    return Math.max(0.1, Math.max(...peaks.slice(a, Math.max(a + 1, Math.floor(((i + 1) * peaks.length) / n)))) / top)
  })
}

const Face = ({ size }: { size: number }) => <span className="smsg-face jp" style={{ width: size, height: size, fontSize: size * 0.46 }} aria-hidden="true">空</span>

export function Messages({ view, session, scene, prefs, setPrefs, back, end }: { view: View; session: MessageSession; scene: Scene; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; back: () => void; end: () => Promise<unknown> }) {
  const t = view.thread
  useVisibleHeight(true)
  useScrollLock(true)
  const [info, setInfo] = useState(false)
  const [fault, setFault] = useState<number | null>(null)
  const [ending, setEnding] = useState(false)
  const finish = () => { stick.current = true; setEnding(true); void end().finally(() => setEnding(false)) }
  const [draft, setDraft] = useState('')
  const [all, setAll] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const fr = prefs.fr !== 'off'

  // le clavier de l'iPhone réduit la page : on reste sur la dernière bulle
  const stick = useRef(true)
  const down = useCallback(() => { const el = list.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [])
  useLayoutEffect(down, [t.lines, view.typing, view.hints, view.hintsState, view.error, down])
  useEffect(() => {
    const el = list.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(down)
    o.observe(el)
    if (el.firstElementChild) o.observe(el.firstElementChild)
    return () => o.disconnect()
  }, [down])
  useEffect(() => () => stopSpeaking(), [])

  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.min(120, el.scrollHeight)}px`
  }, [draft])

  const send = () => {
    if (!draft.trim()) return
    stick.current = true
    session.send(draft)
    setDraft('')
    field.current?.focus()
  }

  const mine = t.lines.filter((l) => l.who === 'me')
  const last = t.lines[t.lines.length - 1]
  const lastMine = mine[mine.length - 1]
  const seen = lastMine && t.lines.some((l) => l.who === 'sora' && l.id > lastMine.id)
  const goals = goalsFor(scene, repOf(t.played), t.jlpt)
  const hasSora = t.lines.some((l) => l.who === 'sora')
  const failed = t.lines.some((l) => l.state === 'failed')

  const bubbles = (lines: Msg[], old = false) => lines.map((l, i) => {
    const prev = lines[i - 1], next = lines[i + 1]
    const tail = !next || next.who !== l.who || showsTime(next, l)
    return (
      <div key={l.id} className={old ? 'smsg-old' : undefined}>
        {showsTime(l, prev) && <p className="smsg-time"><b>{dayLabel(l.at, Date.now())}</b> {hour(l.at)}</p>}
        {l.who === 'sora'
          ? <SoraBubble line={l} tail={tail} display={prefs.display} fr={fr} newWord={t.newWord?.word} />
          : <MyBubble line={l} tail={tail} display={prefs.display} fr={fr} open={() => { field.current?.blur(); setFault(l.id) }} session={session} retry={() => session.retry()}
              foot={old || l !== lastMine || l.state ? '' : seen ? 'Lu' : 'Distribué'} />}
      </div>
    )
  })

  return (
    <div className="smsg">
      <header className="smsg-top">
        <button className="smsg-back" onClick={back} aria-label="Retour. La conversation est gardée"><svg width="13" height="22" viewBox="0 0 13 22" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 2 2 11l9 9" /></svg></button>
        <button className="smsg-who" onClick={() => setInfo(true)} aria-label="Sora : tes objectifs">
          <Face size={46} />
          <span>Sora<svg width="7" height="11" viewBox="0 0 7 11" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1.500 1 4 4.500-4 4.500" /></svg></span>
        </button>
        <button className="smsg-end" disabled={ending} onClick={finish}>{ending ? '…' : 'Terminer'}</button>
      </header>
      <div className="smsg-view">
        <div className="smsg-seg" role="radiogroup" aria-label="Écriture">
          {(['romaji', 'kana', 'kanji'] as Display[]).map((d) => <button key={d} role="radio" aria-checked={prefs.display === d} className={prefs.display === d ? 'on' : ''} onClick={() => setPrefs({ display: d })}>{d === 'kanji' ? 'Kanji' : d === 'kana' ? 'Kana' : 'Rōmaji'}</button>)}
        </div>
        <button className={'smsg-frb' + (fr ? ' on' : '')} aria-pressed={fr} onClick={() => setPrefs({ fr: fr ? 'off' : 'screen' })}>Français</button>
      </div>

      <div className="smsg-list" ref={list} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90 }}>
        <div className="smsg-in" role="log" aria-live="polite">
          {t.past.length > 0 && (all ? bubbles(t.past, true) : <button className="smsg-more" onClick={() => { stick.current = false; setAll(true) }}>Voir les messages d'avant</button>)}
          <p className="smsg-scene">{scene.title}</p>
          {bubbles(t.lines)}
          {view.typing && <div className="smsg-row"><div className="smsg-b sora tail smsg-dots" role="status" aria-label="Sora écrit"><i /><i /><i /></div></div>}
          {t.bye && !view.typing && last?.who === 'sora' && <button className="smsg-more" onClick={finish} disabled={ending}>Voir le bilan</button>}
          {view.error && (
            <div className="smsg-err" role="alert"><p>{view.error.text}</p>{(failed || !hasSora || view.error.again) && <button onClick={() => session.retry()}>Réessayer</button>}</div>
          )}
        </div>
      </div>

      {(view.hints || view.hintsState) && <Ideas hints={view.hints} state={view.hintsState} display={prefs.display} close={() => session.hideHints()} retry={() => { session.hideHints(); void session.hints() }} pick={(h) => { setDraft(h.full); field.current?.focus() }} />}

      <div className="smsg-bar">
        {hasSora && !view.hints && !view.hintsState && (
          <div className="smsg-help">
            <button onClick={() => void session.hints()} disabled={view.typing}>Idées</button>
            <button onClick={() => { stick.current = true; session.simpler() }} disabled={view.typing}>Plus simple</button>
            <button onClick={() => { stick.current = true; session.explain() }} disabled={view.typing}>Explique</button>
          </div>
        )}
        <Composer draft={draft} setDraft={setDraft} field={field} send={send} voice={(w, s, p) => { stick.current = true; void session.sendVoice(w, s, p) }} />
      </div>

      <FaultSheet line={[...t.lines, ...t.past].find((l) => l.id === fault && l.fix)} display={prefs.display} close={() => setFault(null)} undo={fault != null && fault > 0 ? () => { session.undo(fault); setFault(null) } : undefined} />
      <Sheet open={info} onClose={() => setInfo(false)}>
        <div className="sp-sheet">
          <h2>{scene.title}</h2>
          <small>Niveau {t.jlpt}</small>
          <h3>Tes objectifs</h3>
          <ol>{goals.map((g, i) => <li key={i}><i>{t.goals.includes(i + 1) ? '✓' : i + 1}</i><span>{goalForYou(g)}</span></li>)}</ol>
          <p className="sp-tip">La flèche garde la conversation pour plus tard. « Terminer » donne le bilan et la note.</p>
        </div>
      </Sheet>
    </div>
  )
}

function SoraBubble({ line, tail, display, fr, newWord }: { line: Msg; tail: boolean; display: Display; fr: boolean; newWord?: string }) {
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<string | null>(null)
  const ja = line.lang !== 'fr'
  const show = ja && (fr || open)
  // la traduction vient avec le message ; demandée à part seulement si elle manque
  useEffect(() => {
    if (!show || line.fr) return
    let on = true
    toFr(line.text).then((x) => { if (on) setAsked(x) }).catch(() => { if (on) setAsked(REST_MSG) })
    return () => { on = false }
  }, [show, line.fr, line.text])
  return (
    <div className="smsg-row">
      <div className={'smsg-b sora' + (tail ? ' tail' : '')}>
        {ja ? <SoraText line={line} display={display} newWord={newWord} /> : <p className="kw-sora fr"><WithRomaji text={line.text} /></p>}
        {show && <p className="smsg-fr">{line.fr ?? asked ?? '…'}</p>}
      </div>
      {ja && (
        <div className="smsg-act">
          {!fr && <button onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Masquer' : 'Traduire'}</button>}
          {canSpeak() && <button onClick={() => void speak(line.text.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f]/gu, ''), 0.8)}>Écouter</button>}
        </div>
      )}
    </div>
  )
}

function MyBubble({ line, tail, display, fr, foot, session, retry, open }: { line: Msg; tail: boolean; display: Display; fr: boolean; foot: string; session: MessageSession; retry: () => void; open: () => void }) {
  const natural = line.fix?.type === 'naturel'
  return (
    <div className="smsg-row me">
      <div className={'smsg-b me' + (tail ? ' tail' : '') + (line.state === 'failed' || line.state === 'unheard' ? ' off' : '')}>
        {line.voice && <Voice line={line} session={session} />}
        {line.text && <p className={line.voice ? 'smsg-said' : undefined}>{line.fix && !natural ? <FixText line={line} display={display} /> : line.voice || display !== 'kanji' ? <MeText line={tidyLine(line)} display={display} /> : <span className="jp">{line.text}</span>}</p>}
      </div>
      {line.state === 'failed' && <button className="smsg-foot bad" onClick={retry}>Non envoyé. Toucher pour renvoyer</button>}
      {line.state === 'unheard' && <small className="smsg-foot bad">Rien entendu. Refais ton vocal</small>}
      {line.fix && <button className={'smsg-fault' + (natural ? ' soft' : '')} onClick={open}>{natural ? 'Plus naturel' : line.fix.light ? 'Petite faute' : 'Faute'}<svg width="6" height="10" viewBox="0 0 7 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1.5 1 4 4.5-4 4.5" /></svg></button>}
      {fr && line.fr && !line.state && <small className="smsg-foot">{line.fr}</small>}
      {foot && <small className="smsg-foot">{foot}</small>}
    </div>
  )
}

/** Ce qu'il a vraiment dit : pour un vocal, ce que le correcteur a entendu. */
const heardOf = (l: Msg) => (l.voice && l.heard) || l.text
/** Un texte dicté met des espaces au milieu des mots : on les enlève pour bien lire. */
const tidyLine = (l: Msg): Msg => (l.heard ? l : { ...l, text: l.text.replace(/(?<=[\u3040-\u30ff\u4e00-\u9fff、。])[ \u3000]+(?=[\u3040-\u30ff\u4e00-\u9fff])/g, '') })
const Words = ({ words, display, mark }: { words: Array<Yomi & { ok: boolean; gap?: boolean }>; display: Display; mark: string }) => (
  <span className={display === 'romaji' ? 'ro' : 'jp'}>
    {words.map((w, i) => {
      const t = display === 'kanji' ? w.s : display === 'kana' ? kanaWord(w) : roWord(w, !i)
      const pad = /^ /.test(t) ? ' ' : ''
      return <Fragment key={i}>{w.gap && <>{pad}<i className="smsg-gap" aria-label="mot manquant" /></>}{pad}{w.ok ? t.slice(pad.length) : <mark className={mark}>{t.slice(pad.length)}</mark>}</Fragment>
    })}
  </span>
)
/** Sa phrase dans la bulle : ce qui est faux est souligné, un mot oublié laisse un trait. */
function FixText({ line, display }: { line: Msg; display: Display }) {
  const ready = useGlossReady()
  const words = useMemo(() => compare(heardOf(line), line.fix!.correct, line.fix!.correct_kana).said, [line.text, line.fix, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  // phrase refaite de bout en bout : souligner presque tout n'aide pas
  const n = words.filter((w) => !w.ok).length
  return <Words words={n > words.length / 2 ? words.map((w) => ({ ...w, ok: true, gap: false })) : words} display={display} mark="bad" />
}
/** Du français qui cite du japonais : chaque mot japonais suivi de son rōmaji. */
function WithRomaji({ text }: { text: string }) {
  const ready = useGlossReady()
  const bits = useMemo(() => quoted(text).map((b, i, l) => (b.ro ? b : { ...b, t: b.t.replace(l[i + 1]?.ro ? /「$/ : /$^/, '').replace(l[i - 1]?.ro ? /^」/ : /$^/, '') })), [text, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  return <>{bits.map((b, i) => (b.ro ? <Fragment key={i}><b className="smsg-ro">{b.ro}</b> <span className="jp smsg-jp">{b.t}</span></Fragment> : <Fragment key={i}>{b.t}</Fragment>))}</>
}
/** Ouvert en touchant « Faute » : sa phrase, la bonne, et pourquoi. Le japonais est toujours là en rōmaji et en écriture japonaise. */
export function FaultSheet({ line, display, close, undo }: { line?: Msg; display: Display; close: () => void; undo?: () => void }) {
  const kept = useRef(line)
  if (line) kept.current = line // le panneau garde son texte pendant qu'il se ferme
  const l = line ?? kept.current
  const ready = useGlossReady()
  const c = useMemo(() => (l?.fix ? compare(heardOf(l), l.fix.correct, l.fix.correct_kana) : null), [l, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  const fix = l?.fix
  const natural = fix?.type === 'naturel'
  const [why, trick] = (fix?.explain ?? '').split(/\s*Astuce\s*:\s*/)
  const jp: Display = display === 'kana' ? 'kana' : 'kanji'
  return (
    <Sheet open={!!line} onClose={close}>
      {fix && c && (
        <div className="sp-sheet smsg-sheet">
          <h2>{natural ? 'Plus naturel' : fix.light ? 'Petite faute' : 'Faute'}</h2>
          <h3>{l.voice ? 'Tu as dit' : 'Tu as écrit'}</h3>
          <p className="big"><Words words={c.said} display="romaji" mark="bad" /></p>
          <p className="sub"><Words words={c.said} display={jp} mark="bad" /></p>
          <h3>{natural ? 'Un Japonais dirait' : 'La bonne phrase'}</h3>
          <p className="big"><Words words={c.correct} display="romaji" mark="good" /></p>
          <p className="sub"><Words words={c.correct} display={jp} mark="good" /></p>
          {fix.fr && <p className="fr">{fix.fr}</p>}
          {canSpeak() && <button className="smsg-say" onClick={() => void speak(fix.correct, 0.8)}>Écouter</button>}
          {why && <><h3>Pourquoi</h3><p className="why"><WithRomaji text={why} /></p></>}
          {trick && <><h3>Astuce</h3><p className="why"><WithRomaji text={trick} /></p></>}
          {undo && <button className="smsg-undo" onClick={undo}>{natural ? 'Garder ma phrase' : 'Ce n\'est pas une faute'}</button>}
        </div>
      )}
    </Sheet>
  )
}

function Voice({ line, session }: { line: Msg; session: MessageSession }) {
  const [on, setOn] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  const url = useRef<string | null>(null)
  const stop = () => { audio.current?.pause(); audio.current = null; if (url.current) URL.revokeObjectURL(url.current); url.current = null; setOn(false) }
  useEffect(() => stop, []) // eslint-disable-line react-hooks/exhaustive-deps
  const play = async () => {
    if (on) return stop()
    const a = new Audio() // créé pendant le toucher : règle de l'iPhone pour le son
    audio.current = a
    setOn(true)
    const wav = await session.voiceOf(line.id)
    if (audio.current !== a) return
    if (!wav) return stop()
    url.current = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
    a.src = url.current
    a.onended = stop
    await a.play().catch(stop)
  }
  return (
    <button className="smsg-voice" onClick={() => void play()} aria-label={on ? 'Arrêter ton vocal' : `Réécouter ton vocal, ${clock(line.voice!.sec)}`}>
      <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">{on ? <path d="M4 3h3.500v12H4zM10.500 3H14v12h-3.500z" /> : <path d="M4.500 2.500v13l11-6.500z" />}</svg>
      <span className="smsg-wave">{bars(line.voice!.peaks).map((h, i) => <i key={i} style={{ height: `${Math.round(h * 22)}px` }} />)}</span>
      <small className="tnum">{clock(line.voice!.sec)}</small>
    </button>
  )
}

function Ideas({ hints, state, display, close, retry, pick }: { hints?: Hint[]; state?: 'loading' | 'error'; display: Display; close: () => void; retry: () => void; pick: (h: Hint) => void }) {
  return (
    <div className="smsg-ideas">
      <div className="smsg-ideas-h"><small>{state === 'loading' ? 'Recherche d\'idées…' : state === 'error' ? 'Pas d\'idées pour l\'instant' : 'Touche une idée, puis change-la à ta façon'}</small>{state === 'error' && <button onClick={retry}>Réessayer</button>}<button onClick={close}>Fermer</button></div>
      {hints?.map((h) => (
        <button key={h.full} className="smsg-idea" onClick={() => pick(h)}>
          <b className={display === 'romaji' ? '' : 'jp'}>{display === 'romaji' ? romajiOf(h.full, h.kana) : display === 'kana' ? hintKana(h) : h.full}</b>
          <small>{h.fr}</small>
        </button>
      ))}
    </div>
  )
}

/** Le champ de l'iPhone : du texte, ou un vocal quand il est vide. */
function Composer({ draft, setDraft, field, send, voice }: { draft: string; setDraft: (t: string) => void; field: React.RefObject<HTMLTextAreaElement>; send: () => void; voice: (wav: ArrayBuffer, sec: number, peaks: number[]) => void }) {
  const [rec, setRec] = useState<{ peaks: number[]; full?: boolean } | null>(null)
  const [note, setNote] = useState('')
  const cur = useRef<{ chunks: ArrayBuffer[]; peaks: number[]; mic?: Mic; stream: Promise<MediaStream>; over: boolean } | null>(null)

  const close = () => {
    const c = cur.current
    cur.current = null
    if (!c) return null
    c.over = true
    c.mic?.stop()
    releaseMicStream(c.stream) // éteint le voyant du micro
    setMicAudioSession(false)
    setRec(null)
    return c
  }
  useEffect(() => () => { close() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // l'iPhone coupe le micro quand on change d'app : ce qui est déjà dit reste prêt à partir
  useEffect(() => {
    const h = () => { const c = cur.current; if (document.hidden && c) { c.over = true; c.mic?.stop(); releaseMicStream(c.stream); setRec({ peaks: c.peaks, full: true }) } }
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  }, [])

  const start = async () => {
    setNote('')
    stopSpeaking()
    const ctx = newAudioContext() // tout de suite, pendant le toucher (règle de l'iPhone)
    const c: NonNullable<typeof cur.current> = { chunks: [], peaks: [], stream: requestMicStream(), over: false }
    cur.current = c
    setRec({ peaks: [] })
    try {
      const mic = await openMic((pcm, peak) => {
        if (c.over) return
        c.chunks.push(pcm)
        c.peaks.push(peak)
        if (c.peaks.length >= MAX_VOICE * 10) { c.over = true; mic.stop(); releaseMicStream(c.stream); setRec({ peaks: [...c.peaks], full: true }) } else setRec({ peaks: [...c.peaks] })
      }, ctx, c.stream)
      c.mic = mic
      if (c.over) mic.stop()
    } catch {
      if (cur.current !== c) return
      close()
      setNote('Le micro ne s\'est pas ouvert. Autorise-le pour Kioku dans Réglages, Safari, Micro.')
    }
  }
  const ship = () => {
    const c = close()
    if (!c) return
    if (c.chunks.length < 4 || Math.max(0, ...c.peaks) < SILENT) return setNote('Rien entendu. Réessaie un peu plus fort.')
    voice(toWav(c.chunks), Math.max(1, Math.round(c.chunks.length / 10)), c.peaks.map((x) => Math.round(x * 100) / 100))
  }

  const arrow = <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 15V3.500M4 8l5-5 5 5" /></svg>
  if (rec) {
    return (
      <div className="smsg-field rec">
        <button className="smsg-x" onClick={() => close()} aria-label="Annuler le vocal"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" aria-hidden="true"><path d="m2 2 10 10M12 2 2 12" /></svg></button>
        <span className="smsg-wave live">{[...Array(Math.max(0, 34 - rec.peaks.length)).fill(0), ...rec.peaks.slice(-34)].map((h: number, i) => <i key={i} style={{ height: `${Math.round(3 + Math.min(1, h * 2.5) * 21)}px` }} />)}</span>
        <small className="tnum" role="timer">{rec.full && rec.peaks.length >= MAX_VOICE * 10 ? '1 min max' : clock(rec.peaks.length / 10)}</small>
        <button className="smsg-send" onClick={ship} aria-label="Envoyer le vocal">{arrow}</button>
      </div>
    )
  }
  return (
    <>
      {note && <p className="smsg-note" role="alert">{note}</p>}
      <div className="smsg-field">
        <textarea ref={field} rows={1} value={draft} placeholder="Message" aria-label="Message" maxLength={300} autoComplete="off" enterKeyHint="send"
          onChange={(e) => { setDraft(e.target.value); if (note) setNote('') }}
          onKeyDown={(e) => {
            // la touche Entrée valide d'abord les kanji du clavier japonais (229 : Safari)
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
            e.preventDefault()
            send()
          }} />
        {draft.trim()
          ? <button className="smsg-send" onPointerDown={(e) => e.preventDefault()} onClick={send} aria-label="Envoyer">{arrow}</button>
          : <button className="smsg-mic" onClick={() => void start()} aria-label="Enregistrer un vocal"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></svg></button>}
      </div>
    </>
  )
}
