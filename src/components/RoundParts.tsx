import type { Ease } from '../lib/rounds'

/** v1.70 — Le haut d'un jeu : titre, avancement, croix. */
export const RoundTop = ({ title, text, onClose }: { title: string; text: string; onClose: () => void }) => (
  <header className="till-top">
    <div><h2>{title}</h2><p>{text}</p></div>
    <button className="till-x" onClick={onClose} aria-label="Fermer">✕</button>
  </header>
)

/** Le début et la fin d'une partie : les familles, avec une coche pour ce qui est acquis. */
export function RoundList<P extends string>({ head, places, ease, ended, onClose, onBegin }: { head: string; places: Array<{ id: P; label: string; ex: string }>; ease: Record<P, Ease>; ended: boolean; onClose: () => void; onBegin: () => void }) {
  return (
    <div className="sp-list">
      <h3>{head}</h3>
      <ul>
        {places.map((p) => (
          <li key={p.id}>
            <span><i>{p.label}</i><b className="jp" lang="ja">{p.ex}</b></span>
            {ease[p.id] === 'known' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="acquis"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
          </li>
        ))}
      </ul>
      <div className={ended ? 'till-after' : 'sp-foot'}>
        {ended && <button className="till-go soft" onClick={onClose}>Terminer</button>}
        <button className="till-go" onClick={onBegin}>{ended ? 'Encore' : 'Commencer'}</button>
      </div>
    </div>
  )
}
