import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { clipReady, speak, stopSpeaking, unlockSpeech } from '../lib/tts'
import { pauseVoiceDownload } from '../lib/voicecache'
import { answerText, cells, digitsOf, draw, TILL_KINDS, TILL_MS, TILL_N, TILL_NEXT, tillLevels, type TillAnswer, type TillKind, type TillPick, type TillQ } from '../lib/till'
import { useScrollLock } from './ui'

const LS_PICK = 'kioku:caisse'
const lastPick = (): TillPick => { try { const v = localStorage.getItem(LS_PICK); return TILL_KINDS.find((k) => k.id === v)?.id ?? 'tout' } catch { return 'tout' } }

type Phase = 'start' | 'load' | 'ask' | 'good' | 'bad' | 'end'
const Lanterns = () => (
  <svg className="till-art" viewBox="0 0 390 84" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <path d="M-600 3h1600" stroke="#2a1d1f" strokeWidth="6" />
    {[36, 116, 274, 354].map((x, i) => { const y = i % 3 ? 34 : 24; return <g key={x}><path d={`M${x} 3v${y - 6}`} stroke="#2a1d1f" strokeWidth="2" /><ellipse cx={x} cy={y + 21} rx="19" ry="23" fill="#e8674a" /><path d={`M${x - 9} ${y - 3}h18v5h-18zM${x - 9} ${y + 41}h18v5h-18z`} fill="#2a1d1f" /></g> })}
  </svg>
)

/** v1.60 — « À la caisse » : tu entends un prix, une heure, une date ou un quai, et tu le tapes avant la fin du temps. */
export default function Till({ onClose, onOrder }: { onClose: () => void; /** v1.65 : « La commande » */ onOrder: () => void }) {
  const { state, recordTill } = useStore()
  const [pick, setPick] = useState<TillPick>(lastPick)
  const [phase, setPhase] = useState<Phase>('start')
  const [note, setNote] = useState('')
  const [list, setList] = useState<TillQ[]>([])
  /** les vraies questions ; après, celles qui reviennent */
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  const [typed, setTyped] = useState('')
  const [left, setLeft] = useState(TILL_MS)
  const [talking, setTalking] = useState(false)
  const [heard, setHeard] = useState(0)
  const [answers, setAnswers] = useState<TillAnswer[]>([])
  const [ups, setUps] = useState<Array<{ k: TillKind; lvl: number }>>([])
  const turn = useRef(0)
  const begun = useRef(0)
  useScrollLock(true)

  const say = async (q: TillQ, slow = false) => {
    const t = ++turn.current
    setTalking(true)
    await speak(q.kana, slow ? 0.7 : undefined)
    if (t === turn.current) setTalking(false)
  }
  const ask = (q: TillQ, i: number) => { setAt(i); setTyped(''); setLeft(TILL_MS); setHeard(1); setPhase('ask'); void say(q) }

  const begin = async () => {
    unlockSpeech()
    try { localStorage.setItem(LS_PICK, pick) } catch { /* navigation privée */ }
    const t = ++turn.current
    setPhase('load')
    // seulement des phrases dont le son est là : sans réseau, celles déjà sur le téléphone
    const pool = draw(pick, tillLevels(state.ach), 30)
    const ready = async (l: TillQ[]) => { const ok = await Promise.all(l.map((q) => clipReady(q.kana))); return l.filter((_, i) => ok[i]) }
    let qs = await ready(pool.slice(0, TILL_N))
    if (qs.length < TILL_N) qs = [...qs, ...await ready(pool.slice(TILL_N))].slice(0, TILL_N)
    if (t !== turn.current) return
    if (qs.length < 4) { setNote('Les voix ne sont pas encore sur ton téléphone. Réessaie avec du réseau.'); setPhase('start'); return }
    setNote(''); setList(qs); setCount(qs.length); setAnswers([]); setUps([])
    begun.current = Date.now()
    ask(qs[0], 0)
  }

  const q = list[at]
  // une question ratée revient une fois à la fin, sans compter dans le score
  const again = at >= count

  const judge = (ok: boolean) => {
    if (!q) return
    if (!again) setAnswers((a) => [...a, { k: q.k, lvl: q.lvl, ok }])
    if (!ok && !again) setList((l) => [...l, q])
    setPhase(ok ? 'good' : 'bad')
    if (!ok) void say(q)
  }
  const finish = () => {
    ++turn.current
    stopSpeaking()
    const before = tillLevels(state.ach)
    recordTill(answers, (Date.now() - begun.current) / 1000)
    const after = tillLevels(useStore.getState().state.ach)
    setUps((Object.keys(after) as TillKind[]).filter((k) => after[k] > before[k]).map((k) => ({ k, lvl: after[k] })))
    setPhase('end')
  }
  const next = () => { if (at + 1 < list.length) ask(list[at + 1], at + 1); else finish() }

  const press = (d: string) => {
    if (phase !== 'ask' || !q) return
    const want = digitsOf(q)
    const now = (typed + d).slice(0, want.length)
    setTyped(now)
    if (now.length === want.length) judge(now === want)
  }
  const back = () => { if (phase === 'ask') setTyped((t) => t.slice(0, -1)) }

  // le temps ne court que quand la voix s'est tue et que l'app est à l'écran
  useEffect(() => {
    if (phase !== 'ask' || talking) return
    const id = window.setInterval(() => { if (!document.hidden) setLeft((l) => Math.max(0, l - 100)) }, 100)
    return () => window.clearInterval(id)
  }, [phase, talking])
  useEffect(() => { if (phase === 'ask' && left === 0) judge(false) }, [left]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== 'good') return
    const id = window.setTimeout(next, 750)
    return () => window.clearTimeout(id)
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (e.key === 'Escape') onClose()
    else if (/^\d$/.test(e.key)) press(e.key)
    else if (e.key === 'Backspace') back()
    else if (e.key === 'Enter' && phase === 'bad') { e.preventDefault(); next() }
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', h)
    pauseVoiceDownload(true)
    return () => { window.removeEventListener('keydown', h); turn.current = -1e9; stopSpeaking(); pauseVoiceDownload(false) }
  }, [])

  const good = answers.filter((a) => a.ok).length
  const missed = list.slice(0, count).filter((_, i) => answers[i] && !answers[i].ok)
  const levels = tillLevels(state.ach)
  const playing = phase === 'ask' || phase === 'good' || phase === 'bad'

  return createPortal(
    <div className={'till ' + phase} role="dialog" aria-modal="true" aria-label="À la caisse">
      <header className="till-top">
        <div>
          <h2>{phase === 'end' ? `${good} sur ${answers.length}` : 'À la caisse'}</h2>
          <p>{phase === 'end' ? (good >= answers.length * 0.8 ? 'Bien entendu !' : 'Ton oreille se fait.') : playing ? (again ? 'On réessaie celle-ci' : `${at + 1} sur ${count}`) : 'Écoute, puis tape avant la fin'}</p>
        </div>
        <button className="till-x" onClick={onClose} aria-label="Fermer">✕</button>
      </header>
      <Lanterns />

      {(phase === 'start' || phase === 'load') && (
        <div className="till-start">
          <button className="till-order" disabled={phase === 'load'} onClick={onOrder}>
            <span><b>La commande</b><small>{'À toi de parler : combien de bières\u00a0?'}</small></span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5" /></svg>
          </button>
          <div className="till-kinds" role="radiogroup" aria-label="Que veux-tu entendre ?">
            {TILL_KINDS.map((k) => (
              <button key={k.id} role="radio" aria-checked={pick === k.id} className={pick === k.id ? 'on' : ''} disabled={phase === 'load'} onClick={() => setPick(k.id)}>
                <b>{k.label}</b><small>{k.id === 'tout' ? 'Un peu de chaque' : `Niveau ${levels[k.id]}`}</small>
              </button>
            ))}
          </div>
          {note && <p className="till-note" role="alert">{note}</p>}
          <button className="till-go" disabled={phase === 'load'} onClick={() => void begin()}>{phase === 'load' ? 'Je prépare les voix…' : 'Commencer'}</button>
        </div>
      )}

      {playing && q && (
        <>
          <div className="till-mid">
            {phase === 'bad' ? (
              <div className="till-fix">
                <b className="jp" lang="ja">{q.jp}</b>
                <span className="jp" lang="ja">{q.kana}</span>
              </div>
            ) : (
              <button className="till-hear" disabled={talking || phase !== 'ask'} onClick={() => { setHeard(heard + 1); void say(q, heard > 1) }}>
                {talking ? 'Écoute…' : heard > 1 ? 'Plus lentement' : 'Réécouter'}
              </button>
            )}
          </div>
          <div className="till-panel">
            <div className={'till-num' + (q.a.includes('|') ? ' long' : '')} role="status" aria-label={phase === 'bad' ? `C'était ${answerText(q)}` : undefined}>
              {cells(q, phase === 'bad' ? digitsOf(q) : typed).map((c, i) => <span key={i} className={c.fix ? 'fix' : c.empty ? 'none' : ''}>{c.c}</span>)}
            </div>
            {phase === 'bad'
              ? <p className="till-was">{typed.length === digitsOf(q).length ? <>Tu as tapé <s>{cells(q, typed).map((c) => c.c).join('')}</s></> : 'Le temps est écoulé'}</p>
              : <div className="till-time" aria-hidden="true"><i style={{ transform: `scaleX(${left / TILL_MS})` }} /></div>}
            {phase === 'bad' ? (
              <div className="till-after">
                <button className="till-go soft" disabled={talking} onClick={() => void say(q, true)}>Plus lentement</button>
                <button className="till-go" onClick={next}>Continuer</button>
              </div>
            ) : (
              <div className="till-keys">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} onClick={() => press(d)}>{d}</button>)}
                <span /><button onClick={() => press('0')}>0</button><button onClick={back} aria-label="Effacer">⌫</button>
              </div>
            )}
          </div>
        </>
      )}

      {phase === 'end' && (
        <div className="till-end">
          {ups.map((u) => <p key={u.k} className="till-up"><b>{TILL_KINDS.find((k) => k.id === u.k)!.label}, niveau {u.lvl}</b>Maintenant, {TILL_NEXT[u.k][u.lvl - 2]}.</p>)}
          {missed.length > 0 && <h3>À réécouter</h3>}
          <div className="till-missed">
            {missed.map((m) => <button key={m.jp} onClick={() => void say(m)}><b className="tnum">{answerText(m)}</b><span className="jp" lang="ja">{m.kana}</span></button>)}
          </div>
          <div className="till-after">
            <button className="till-go soft" onClick={onClose}>Terminer</button>
            <button className="till-go" onClick={() => void begin()}>Encore</button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
