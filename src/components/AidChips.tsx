import { useStore } from '../lib/store'
import { formatReadAid, kanaLine, parseReadAid, roLine, type ReadAid } from '../lib/readaid'
import type { Block } from '../lib/blocks'
import type { Item } from '../lib/deck'

/** v1.49 — L'aide de lecture choisie, gardée d'une carte à l'autre (et sur tous ses appareils). */
export const useReadAid = (): ReadAid => {
  const raw = useStore((st) => st.state.settings.readAid)
  return parseReadAid(raw)
}

const LABELS: Array<[keyof ReadAid, string, string]> = [['kana', 'かな', 'kana'], ['ro', 'rōmaji', 'rōmaji'], ['fr', 'français', 'français, mot à mot']]

function Chips({ aid, only, onChange }: { aid: ReadAid; only?: Array<keyof ReadAid>; onChange: (a: ReadAid) => void }) {
  return (
    <div className="aid-chips" role="group" aria-label="Aide de lecture" onClick={(e) => e.stopPropagation()}>
      {LABELS.filter(([k]) => !only || only.includes(k)).map(([k, label, name]) => (
        <button key={k} type="button" role="checkbox" aria-checked={aid[k]} aria-label={`Afficher : ${name}`} className={'aid-chip' + (aid[k] ? ' on' : '')} onClick={() => onChange({ ...aid, [k]: !aid[k] })}>
          <i aria-hidden="true">{aid[k] && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</i>
          <span className={k === 'kana' ? 'jp' : ''}>{label}</span>
        </button>
      ))}
    </div>
  )
}

/** Les cases à cocher : かな, rōmaji, français. On peut en cocher plusieurs, ou aucune. */
export function AidChips({ only }: { only?: Array<keyof ReadAid> }) {
  const aid = useReadAid()
  const update = useStore((st) => st.updateSettings)
  return <Chips aid={aid} only={only} onChange={(a) => update({ readAid: formatReadAid(a) })} />
}

/** v1.69 — Les cases des cartes de mots : かな (si le mot a un kanji) et rōmaji. Le choix vaut pour tous les mots. */
export function WordChips({ it, aid, only }: { it: Item; aid: ReadAid; only?: Array<keyof ReadAid> }) {
  const update = useStore((st) => st.updateSettings)
  const has = it.kana && it.kana !== it.jp ? (['kana', 'ro'] as const) : (['ro'] as const)
  return <Chips aid={aid} only={has.filter((k) => !only || only.includes(k))} onChange={(a) => update({ wordAid: formatReadAid(a) })} />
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
