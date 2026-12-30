import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { speak, stopSpeaking } from '../lib/tts'
import { askLines, drawAsks, markOf, passes, WHO, WHOM_XP, whomEases, whomEntries, type Ask, type Line, type Mark, type Who } from '../lib/whom'
import { BayBackdrop } from './Bay'
import { RoundList, RoundTop } from './RoundParts'
import { useRound } from './useRound'

const LOOK: Record<Who, { skin: string; coat: string; hair: JSX.Element; neck: JSX.Element }> = {
  ami: { skin: '#f0c9a4', coat: '#d9793f', hair: <path d="M-31 66q-4-42 31-42t31 42q-8-18-20-22-20 12-42 22z" fill="#2a1c17" />, neck: <path d="M-16 110q16 16 32 0l6 8q-22 20-44 0z" fill="#b95f2b" /> },
  inconnu: { skin: '#f3cfae', coat: '#3f8f86', hair: <path d="M-33 100q-8-78 33-78t33 78h-13q6-34-4-48-16 10-32 0-10 14-4 48z" fill="#4a2c1e" />, neck: <path d="M-14 107l14 16 14-16" fill="none" stroke="#e9f4f1" strokeWidth="5" /> },
  patron: { skin: '#eabf98', coat: '#2f475c', hair: <path d="M-30 62q-4-38 30-38t30 38q-4-18-12-22-18 6-36 0-8 4-12 22z" fill="#8b9299" />, neck: <><path d="M-15 107L0 150l15-43-15 8z" fill="#fff" /><path d="M-5 114h10l3 30-8 6-8-6z" fill="#b8453a" /></> },
}
/** Trois silhouettes simples ; celle à qui tu parles reste allumée. */
const People = ({ on }: { on: Who }) => (
  <div className="qp-row">
    {WHO.map((w) => {
      const l = LOOK[w.id]
      return (
        <figure key={w.id} className={w.id === on ? 'on' : ''} aria-hidden={w.id !== on || undefined}>
          <svg viewBox="-48 18 96 132" aria-hidden="true">
            <path d="M-46 150q2-44 46-44t46 44z" fill={l.coat} /><rect x="-10" y="84" width="20" height="30" rx="9" fill={l.skin} /><circle cy="66" r="29" fill={l.skin} />{l.hair}{l.neck}
          </svg>
          <figcaption>{w.label}</figcaption>
        </figure>
      )
    })}
  </div>
)

const SAY: Record<Mark, Record<Who, string>> = {
  ok: { ami: 'Oui, simple et naturel', inconnu: 'Oui, poli sans en faire trop', patron: 'Oui, le bon niveau de respect' },
  plus: { ami: '', inconnu: 'Ça passe, c\'est même très poli', patron: '' },
  distant: { ami: 'Trop distant pour un ami', inconnu: '', patron: '' },
  direct: { ami: '', inconnu: 'Trop direct avec une inconnue', patron: 'Trop direct avec ton patron' },
}

/** v1.70 — « À qui tu parles ? » : une situation, une personne, et la phrase qui va avec. */
export default function WhomGame({ onClose }: { onClose: () => void }) {
  const ach = useStore((s) => s.state.ach)
  const [opts, setOpts] = useState<Line[]>([])
  const [mark, setMark] = useState<Mark>('ok')
  /** la phrase en train d'être lue */
  const [now, setNow] = useState<Who | null>(null)
  const g = useRound({
    draw: () => drawAsks(whomEases(ach)), entries: whomEntries, xp: WHOM_XP, onClose,
    onAsk: (q: Ask) => { setOpts(askLines(q)); setNow(null) },
  })
  const { phase, q } = g
  const playing = phase === 'ask' || phase === 'told'

  // les trois phrases à la suite, de l'ami au patron ; un toucher ou la suite les arrête
  const [chain, setChain] = useState(0)
  useEffect(() => {
    if (!chain || !q) return
    let on = true
    void (async () => {
      for (const l of q.lines) {
        if (!on) return
        setNow(l.who)
        await speak(l.kana)
        await new Promise((r) => setTimeout(r, 250))
      }
      if (on) setNow(null)
    })()
    return () => { on = false }
  }, [chain]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (l: Line) => {
    if (phase !== 'ask' || !q) return
    const m = markOf(q.p, l.who)
    setMark(m)
    g.answer(passes(m))
    setChain((n) => n + 1)
  }
  const play = (l: Line) => { setChain(0); stopSpeaking(); setNow(l.who); void speak(l.kana).then(() => setNow((n) => (n === l.who ? null : n))) }
  const next = () => { setChain(0); g.next() }

  return createPortal(
    <div className="till sp an qp" role="dialog" aria-modal="true" aria-label="À qui tu parles ?">
      <BayBackdrop />
      <RoundTop onClose={onClose} title={phase === 'end' ? `${g.good} sur ${g.total}` : 'À qui tu parles\u00a0?'}
        text={phase === 'end' ? (g.good >= g.total * 0.8 ? 'Tu sais à qui tu parles !' : 'Le bon ton vient en l\'entendant.') : playing ? (g.again ? 'On réessaie celle-ci' : `${g.at + 1} sur ${g.count}`) : 'La même demande, trois façons de la dire'} />
      {!playing && <RoundList head="Tu regardes la personne, puis tu choisis" places={WHO} ease={whomEases(ach)} ended={phase === 'end'} onClose={onClose} onBegin={g.begin} />}
      {playing && q && <People on={q.p} />}
      {phase === 'ask' && q && (
        <div className="sp-ask">
          <h3>{q.ctx}</h3>
          {opts.map((l) => <button key={l.who} onClick={() => choose(l)}><b className="jp" lang="ja">{l.kana}</b></button>)}
        </div>
      )}
      {phase === 'told' && q && (
        <>
          <div className="an-told">
            <p role="status">{SAY[mark][q.p]}</p>
            {q.lines.map((l, i) => (
              <button key={l.who} className={(l.who === q.p ? 'on' : '') + (now === l.who ? ' say' : '')} onClick={() => play(l)}><small>{WHO[i].label}</small><b className="jp" lang="ja">{l.kana}</b>{l.who === q.p && <small className="qp-tip">{WHO[i].tip}</small>}</button>
            ))}
          </div>
          <div className="sp-foot"><button className="till-go" onClick={next}>{g.last ? 'Terminer' : 'Situation suivante'}</button></div>
        </>
      )}
    </div>,
    document.body,
  )
}
