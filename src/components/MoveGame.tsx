import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { speak } from '../lib/tts'
import { mixActs } from '../lib/rounds'
import { drawMoves, FEELS, MOVE_XP, moveEases, moveEntries, type Moving } from '../lib/moves'
import { BayBackdrop } from './Bay'
import { RoundList, RoundTop } from './RoundParts'
import { useRound } from './useRound'

/** Le mot, qui bouge selon son sens : seulement des `transform`, une lettre après l'autre. */
const Word = ({ m }: { m: Moving }) => (
  <div className={`mq-word mv-${m.move}`} role="img" aria-label={m.word} lang="ja">
    {[...m.word].map((c, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} aria-hidden="true">{c}</i>)}
  </div>
)

/** v1.70 — « Les mots qui bougent » : tu entends la phrase, tu vois le mot bouger, tu trouves son sens. */
export default function MoveGame({ onClose }: { onClose: () => void }) {
  const ach = useStore((s) => s.state.ach)
  const [opts, setOpts] = useState<ReturnType<typeof mixActs>>([])
  const g = useRound({
    draw: () => drawMoves(moveEases(ach)), entries: moveEntries, xp: MOVE_XP, onClose,
    onAsk: (q: Moving) => { setOpts(mixActs(q.acts)); void speak(q.kana) },
  })
  const { phase, q } = g
  const playing = phase === 'ask' || phase === 'told'
  return createPortal(
    <div className="till sp an mq" role="dialog" aria-modal="true" aria-label="Les mots qui bougent">
      <BayBackdrop />
      <RoundTop onClose={onClose} title={phase === 'end' ? `${g.good} sur ${g.total}` : 'Les mots qui bougent'}
        text={phase === 'end' ? (g.good >= g.total * 0.8 ? 'Tu les sens, ces mots !' : 'Ça commence à te parler.') : playing ? (g.again ? 'On réessaie celui-ci' : `${g.at + 1} sur ${g.count}`) : 'Des mots qu\'on sent avant de les comprendre'} />
      {!playing && <RoundList head="Tu écoutes, puis tu devines" places={FEELS} ease={moveEases(ach)} ended={phase === 'end'} onClose={onClose} onBegin={g.begin} />}
      {playing && q && <Word key={g.at} m={q} />}
      {phase === 'ask' && q && (
        <div className="sp-ask">
          <button className="mq-say" onClick={() => void speak(q.kana)} aria-label="Réécouter la phrase"><span className="jp" lang="ja">{q.kana}</span></button>
          <h3>{q.word}, ça veut dire quoi{'\u00a0'}?</h3>
          {opts.map((o) => <button key={o.t} onClick={() => g.answer(o.ok)}><b>{o.t}</b></button>)}
        </div>
      )}
      {phase === 'told' && q && (
        <>
          <div className="an-told">
            <p role="status">{g.ok ? 'Oui, c\'est ça' : 'Pas tout à fait'}<b>{q.acts[0]}</b></p>
            <button onClick={() => void speak(q.kana)}><b className="jp" lang="ja">{q.kana}</b><small>{q.fr}</small></button>
          </div>
          <div className="sp-foot"><button className="till-go" onClick={g.next}>{g.last ? 'Terminer' : 'Mot suivant'}</button></div>
        </>
      )}
    </div>,
    document.body,
  )
}
