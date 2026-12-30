import { useState } from 'react'
import { useNuances } from '../lib/nuances'
import { useStore } from '../lib/store'

/** Au-delà, les autres mots se déplient d'un toucher. */
const SHOWN = 4

/** v1.72 — « À ne pas confondre » : le mot de la carte, ses voisins de sens, et quand utiliser chacun. Un mot seul montre juste son exemple. */
export function Nuances({ id }: { id: string }) {
  const group = useNuances(id)
  const byId = useStore((st) => st.byId)
  const [open, setOpen] = useState('')
  const rows = (group ?? []).flatMap((n) => { const it = byId.get(n.id); return it ? [{ ...n, it }] : [] })
  if (rows.length < 2 && !rows[0]?.tip) return null
  const all = open === id || rows.length <= SHOWN + 1
  return (
    <div className="nuances">
      <h4>{rows.length > 1 ? 'À ne pas confondre' : 'Comment l’utiliser'}</h4>
      {(all ? rows : rows.slice(0, SHOWN)).map(({ id: w, it, tip }) => (
        <div key={w} className={w === id ? 'me' : ''}>
          <span className="jp"><b>{it.jp}</b>{it.kana !== it.jp && <i>{it.kana}</i>}</span>
          <p><b>{it.fr}</b>{tip && <span>{tip}</span>}</p>
        </div>
      ))}
      {!all && <button onClick={(e) => { e.stopPropagation(); setOpen(id) }}>Voir les {rows.length - SHOWN} autres</button>}
    </div>
  )
}
