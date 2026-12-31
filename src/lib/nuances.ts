// v1.72 — « À ne pas confondre » : les mots de sens proche (危険 / 危ない, 掛ける / 駆ける…) et quand utiliser chacun.
// Les explications (src/data/nuances.json) sont écrites à la main et chargées à part, pour ne pas alourdir le démarrage.
// Un mot sans explication garde simplement sa traduction. Rien n'est gardé dans la sauvegarde.
import { useEffect, useState } from 'react'

type Raw = Array<Array<[number, string?]>>
export interface Nuance { id: string; tip?: string }

let byId: Map<string, Nuance[]> | null = null
let loading: Promise<void> | null = null

export function indexNuances(raw: Raw): Map<string, Nuance[]> {
  const map = new Map<string, Nuance[]>()
  for (const g of raw) {
    const group = g.map(([n, tip]) => ({ id: `w${n}`, tip }))
    for (const w of group) map.set(w.id, group)
  }
  return map
}

export const loadNuances = (): Promise<void> => (loading ??= import('../data/nuances.json')
  .then((m) => { byId = indexNuances((m.default ?? m) as unknown as Raw) })
  .catch(() => { loading = null /* hors ligne au premier essai : on retentera à la carte suivante */ }))

/** Les mots à ne pas confondre avec celui-ci (lui compris), le sien en premier. */
export function nuancesOf(id: string): Nuance[] | null {
  const g = byId?.get(id)
  return g ? [...g].sort((a, b) => Number(b.id === id) - Number(a.id === id)) : null
}

export function useNuances(id: string): Nuance[] | null {
  const [, ready] = useState(!!byId)
  useEffect(() => {
    if (byId) return
    let on = true
    loadNuances().then(() => { if (on) ready(true) })
    return () => { on = false }
  }, [id])
  return nuancesOf(id)
}
