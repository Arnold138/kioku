import { useStore } from '../lib/store'
import { formatReadAid, kanaLine, parseReadAid, roLine, type ReadAid } from '../lib/readaid'
import type { Block } from '../lib/blocks'

/** v1.49 — L'aide de lecture choisie, gardée d'une carte à l'autre (et sur tous ses appareils). */
export const useReadAid = (): ReadAid => {
  const raw = useStore((st) => st.state.settings.readAid)
  return parseReadAid(raw)
}

const LABELS: Array<[keyof ReadAid, string, string]> = [['kana', 'かな', 'kana'], ['ro', 'rōmaji', 'rōmaji'], ['fr', 'français', 'français, mot à mot']]

/** Les cases à cocher : かな, rōmaji, français. On peut en cocher plusieurs, ou aucune. */
export function AidChips({ only }: { only?: Array<keyof ReadAid> }) {
  const aid = useReadAid()
  const update = useStore((st) => st.updateSettings)
  return (
    <div className="aid-chips" role="group" aria-label="Aide de lecture" onClick={(e) => e.stopPropagation()}>
      {LABELS.filter(([k]) => !only || only.includes(k)).map(([k, label, name]) => (
        <button key={k} type="button" role="checkbox" aria-checked={aid[k]} aria-label={`Afficher : ${name}`} className={'aid-chip' + (aid[k] ? ' on' : '')} onClick={() => update({ readAid: formatReadAid({ ...aid, [k]: !aid[k] }) })}>
          <i aria-hidden="true">{aid[k] && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</i>
          <span className={k === 'kana' ? 'jp' : ''}>{label}</span>
        </button>
      ))}
    </div>
  )
}

/** Les lignes d'aide sous un bloc, selon les cases cochées. */
export function AidLines({ b, fr, aid }: { b: Block; fr?: string; aid: ReadAid }) {
  const kana = aid.kana ? kanaLine(b) : ''
  return (
    <>
      {kana && <small className="aid-l jp">{kana}</small>}
      {aid.ro && b.kana && <small className="aid-l">{roLine(b)}</small>}
      {aid.fr && fr && <small className="aid-l fr">{fr}</small>}
    </>
  )
}
