import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { clipReady, speak, stopSpeaking, unlockSpeech } from '../lib/tts'
import { pauseVoiceDownload } from '../lib/voicecache'
import { actsOf, CALL_N, CALL_XP, callEntries, drawCalls, eases, hallOf, PLACES, type Call, type Place } from '../lib/station'
import { BayBackdrop } from './Bay'
import { useScrollLock } from './ui'

type Phase = 'start' | 'load' | 'ask' | 'told' | 'end'

/** Le panneau du quai : où il va, et le haut-parleur qui parle. */
const Board = ({ text, on }: { text: string; on: boolean }) => (
  <div className={'an-board' + (on ? ' on' : '')}>
    <p>{text}</p>
    <svg width="64" height="48" viewBox="0 0 60 44" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 15v14h9l13 10V5L13 15z" fill="currentColor" /><path className="w" d="M37 14q6 8 0 16" /><path className="w" d="M47 7q12 15 0 30" /></svg>
  </div>
)

/** v1.66 — « Les annonces » : tu entends l'annonce comme à la gare, tu choisis quoi faire. */
export default function StationGame({ onClose }: { onClose: () => void }) {
  const { state, recordGame } = useStore()
  const [phase, setPhase] = useState<Phase>('start')
  const [note, setNote] = useState('')
  const [list, setList] = useState<Call[]>([])
  /** les vraies questions ; après, celles qui reviennent */
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  const [opts, setOpts] = useState<ReturnType<typeof actsOf>>([])
  const [ok, setOk] = useState(false)
  const [talking, setTalking] = useState(false)
  const [heard, setHeard] = useState(0)
  const [answers, setAnswers] = useState<Array<{ p: Place; ok: boolean }>>([])
  const turn = useRef(0)
  const begun = useRef(0)
  useScrollLock(true)

  const say = async (text: string) => {
    const t = ++turn.current
    setTalking(true)
    await speak(text)
    if (t === turn.current) setTalking(false)
  }
  const ask = (q: Call, i: number) => { setAt(i); setOpts(actsOf(q)); setHeard(1); setPhase('ask'); void say(hallOf(q)) }

  const begin = async () => {
    unlockSpeech()
    const t = ++turn.current
    setPhase('load')
    // seulement des annonces dont les deux sons sont là : sans réseau, celles déjà sur le téléphone
    const pool = drawCalls(eases(state.ach))
    const ready = async (l: Call[]) => { const y = await Promise.all(l.map(async (q) => (await clipReady(hallOf(q))) && clipReady(q.kana))); return l.filter((_, i) => y[i]) }
    let qs = await ready(pool.slice(0, CALL_N))
    if (qs.length < CALL_N) qs = [...qs, ...await ready(pool.slice(CALL_N))].slice(0, CALL_N)
    if (t !== turn.current) return
    if (qs.length < 4) { setNote('Les voix ne sont pas encore sur ton téléphone. Réessaie avec du réseau.'); setPhase('start'); return }
    setNote(''); setList(qs); setCount(qs.length); setAnswers([])
    begun.current = Date.now()
    ask(qs[0], 0)
  }

  const q = list[at]
  // une question ratée revient une fois à la fin, sans compter dans le score
  const again = at >= count
  const choose = (good: boolean) => {
    if (phase !== 'ask' || !q) return
    if (!again) setAnswers((a) => [...a, { p: q.p, ok: good }])
    if (!good && !again) setList((l) => [...l, q])
    setOk(good)
    setPhase('told')
    void say(q.kana)
  }
  const next = () => {
    if (at + 1 < list.length) return ask(list[at + 1], at + 1)
    ++turn.current
    stopSpeaking()
    recordGame(callEntries(answers, Date.now()), CALL_XP * answers.filter((a) => a.ok).length, (Date.now() - begun.current) / 1000)
    setPhase('end')
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    pauseVoiceDownload(true)
    return () => { window.removeEventListener('keydown', h); turn.current = -1e9; stopSpeaking(); pauseVoiceDownload(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const good = answers.filter((a) => a.ok).length
  const ease = eases(state.ach)
  const board = q && (q.ctx || PLACES.find((p) => p.id === q.p)!.label)

  return createPortal(
    <div className="till sp an" role="dialog" aria-modal="true" aria-label="Les annonces">
      <BayBackdrop />
      <header className="till-top">
        <div>
          <h2>{phase === 'end' ? `${good} sur ${answers.length}` : 'Les annonces'}</h2>
          <p>{phase === 'end' ? (good >= answers.length * 0.8 ? 'Tu ne rateras pas ton train !' : 'Ton oreille se fait.') : phase === 'ask' || phase === 'told' ? (again ? 'On réessaie celle-ci' : `${at + 1} sur ${count}`) : 'Écoute comme à la gare'}</p>
        </div>
        <button className="till-x" onClick={onClose} aria-label="Fermer">✕</button>
      </header>

      {(phase === 'start' || phase === 'load' || phase === 'end') && (
        <div className="sp-list">
          <h3>Tu entends, puis tu décides</h3>
          <ul>
            {PLACES.map((p) => (
              <li key={p.id}>
                <span><i>{p.label}</i><b className="jp" lang="ja">{p.ex}</b></span>
                {ease[p.id] === 'known' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="acquis"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </li>
            ))}
          </ul>
          {note && <p className="till-note" role="alert">{note}</p>}
          <div className={phase === 'end' ? 'till-after' : 'sp-foot'}>
            {phase === 'end' && <button className="till-go soft" onClick={onClose}>Terminer</button>}
            <button className="till-go" disabled={phase === 'load'} onClick={() => void begin()}>{phase === 'load' ? 'Je prépare les voix…' : phase === 'end' ? 'Encore' : 'Commencer'}</button>
          </div>
        </div>
      )}

      {(phase === 'ask' || phase === 'told') && q && <Board text={board!} on={talking} />}

      {phase === 'ask' && q && (
        <>
          <div className="till-mid">
            <button className="till-hear" disabled={talking} onClick={() => { setHeard(heard + 1); void say(heard > 1 ? q.kana : hallOf(q)) }}>{talking ? 'Écoute…' : heard > 1 ? 'Sans le bruit' : 'Réécouter'}</button>
          </div>
          <div className="sp-ask">
            <h3>Tu fais quoi{'\u00a0'}?</h3>
            {opts.map((o) => <button key={o.t} onClick={() => choose(o.ok)}><b>{o.t}</b></button>)}
          </div>
        </>
      )}

      {phase === 'told' && q && (
        <>
          <div className="an-told">
            <p role="status">{ok ? 'Oui, c\'est ça' : <>La bonne réaction : <b>{q.acts[0]}</b></>}</p>
            <button onClick={() => void say(q.kana)}><b className="jp" lang="ja">{q.kana}</b><small>{q.fr}</small></button>
            <div><b className="jp" lang="ja">{q.key}</b><small>{q.keyFr}</small></div>
          </div>
          <div className="sp-foot"><button className="till-go" onClick={next}>{at + 1 < list.length ? 'Annonce suivante' : 'Terminer'}</button></div>
        </>
      )}
    </div>,
    document.body,
  )
}
