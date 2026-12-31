import { speak } from '../lib/tts'
import { twinLine, twinsOf } from '../lib/twins'

const HEAD = ['Ça arrive', 'Quelqu’un le fait']

/** v1.71 — Le verbe de la carte et son jumeau, avec la même chose : コップが割れた, コップを割った. Toucher = écouter. */
export function TwinVerbs({ id }: { id: string }) {
  const hit = twinsOf(id)
  if (!hit) return null
  return (
    <div className="twins">
      {hit.t.sides.map((s, i) => (
        <button key={s.p} className={i === hit.side ? 'me' : ''} onClick={(e) => { e.stopPropagation(); speak(twinLine(s)) }}>
          <small>{HEAD[i]}</small>
          <b className="jp">{s.noun}<em>{s.p}</em>{s.verb}</b>
          <i className="jp">{s.kana}</i>
          <span>{s.fr}</span>
        </button>
      ))}
    </div>
  )
}
