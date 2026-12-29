import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { speak, stopSpeaking, unlockSpeech } from '../lib/tts'
import { pauseVoiceDownload } from '../lib/voicecache'
import { alsoOn, drawSigns, SIGN_XP, signActs, signEases, signEntries, SPOTS, type Sign, type Spot } from '../lib/signs'
import { BayBackdrop } from './Bay'
import { useScrollLock } from './ui'

type Phase = 'start' | 'ask' | 'told' | 'end'

/** Le panneau, dans sa matière. Une fois la réponse donnée, le morceau à retenir s'allume. */
const Plate = ({ s, told }: { s: Sign; told: boolean }) => {
  const i = s.jp.indexOf(s.key)
  return (
    <div className="pn-wall">
      <p>{s.ctx}</p>
      <div className={`pn-sign ${s.look}`} data-n={s.jp.length} lang="ja">
        <span>{told && s.key !== s.jp ? <>{s.jp.slice(0, i)}<em>{s.key}</em>{s.jp.slice(i + s.key.length)}</> : s.jp}</span>
      </div>
    </div>
  )
}

/** v1.68 — « Les panneaux » : tu vois un panneau de la rue, tu choisis quoi faire. */
export default function SignGame({ onClose }: { onClose: () => void }) {
  const { state, recordGame } = useStore()
  const [phase, setPhase] = useState<Phase>('start')
  const [list, setList] = useState<Sign[]>([])
  /** les vraies questions ; après, celles qui reviennent */
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  const [opts, setOpts] = useState<ReturnType<typeof signActs>>([])
  const [ok, setOk] = useState(false)
  const [answers, setAnswers] = useState<Array<{ p: Spot; ok: boolean }>>([])
  const begun = useRef(0)
  useScrollLock(true)

  const ask = (q: Sign, i: number) => { stopSpeaking(); setAt(i); setOpts(signActs(q)); setPhase('ask') }
  const begin = () => {
    unlockSpeech()
    const qs = drawSigns(signEases(state.ach))
    setList(qs); setCount(qs.length); setAnswers([])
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
    void speak(q.kana)
  }
  const next = () => {
    if (at + 1 < list.length) return ask(list[at + 1], at + 1)
    stopSpeaking()
    recordGame(signEntries(answers, Date.now()), SIGN_XP * answers.filter((a) => a.ok).length, (Date.now() - begun.current) / 1000)
    setPhase('end')
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    pauseVoiceDownload(true)
    return () => { window.removeEventListener('keydown', h); stopSpeaking(); pauseVoiceDownload(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const good = answers.filter((a) => a.ok).length
  const ease = signEases(state.ach)
  const also = q ? alsoOn(q) : []

  return createPortal(
    <div className="till sp an pn" role="dialog" aria-modal="true" aria-label="Les panneaux">
      <BayBackdrop />
      <header className="till-top">
        <div>
          <h2>{phase === 'end' ? `${good} sur ${answers.length}` : 'Les panneaux'}</h2>
          <p>{phase === 'end' ? (good >= answers.length * 0.8 ? 'Tu te débrouilles dans la rue !' : 'Ton œil se fait.') : phase === 'ask' || phase === 'told' ? (again ? 'On réessaie celui-ci' : `${at + 1} sur ${count}`) : 'Reconnais-les, sans rien écrire'}</p>
        </div>
        <button className="till-x" onClick={onClose} aria-label="Fermer">✕</button>
      </header>

      {(phase === 'start' || phase === 'end') && (
        <div className="sp-list">
          <h3>Tu regardes, puis tu décides</h3>
          <ul>
            {SPOTS.map((p) => (
              <li key={p.id}>
                <span><i>{p.label}</i><b className="jp" lang="ja">{p.ex}</b></span>
                {ease[p.id] === 'known' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="acquis"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </li>
            ))}
          </ul>
          <div className={phase === 'end' ? 'till-after' : 'sp-foot'}>
            {phase === 'end' && <button className="till-go soft" onClick={onClose}>Terminer</button>}
            <button className="till-go" onClick={begin}>{phase === 'end' ? 'Encore' : 'Commencer'}</button>
          </div>
        </div>
      )}

      {(phase === 'ask' || phase === 'told') && q && <Plate key={at} s={q} told={phase === 'told'} />}

      {phase === 'ask' && q && (
        <div className="sp-ask">
          <h3>Tu fais quoi{'\u00a0'}?</h3>
          {opts.map((o) => <button key={o.t} onClick={() => choose(o.ok)}><b>{o.t}</b></button>)}
        </div>
      )}

      {phase === 'told' && q && (
        <>
          <div className="an-told">
            <p role="status">{ok ? 'Oui, c\'est ça' : <>La bonne réaction : <b>{q.acts[0]}</b></>}</p>
            <button onClick={() => void speak(q.kana)}><b className="jp" lang="ja">{q.kana}</b><small>{q.fr}</small></button>
            <div>
              <b className="jp" lang="ja">{q.key}</b><small>{q.keyFr}.</small>
              {also.length > 0 && <small>Aussi sur {also.map((x, i) => <span key={x.jp}>{i > 0 && ' et '}<b className="jp" lang="ja">{x.jp}</b> ({x.fr})</span>)}.</small>}
            </div>
          </div>
          <div className="sp-foot"><button className="till-go" onClick={next}>{at + 1 < list.length ? 'Panneau suivant' : 'Terminer'}</button></div>
        </>
      )}
    </div>,
    document.body,
  )
}
