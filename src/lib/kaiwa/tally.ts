// v1.52.2 — demandes faites à Google pendant une séance [faites, ratées], pour le journal des conversations.
const GOOGLE = ['check', 'translate', 'gloss', 'reading', 'hints', 'strict', 'tts']
let tally: Record<string, [number, number]> = {}
export const resetTally = () => { tally = {} }
export const getTally = () => tally
export function count(action: string, ok: boolean) {
  if (!GOOGLE.includes(action)) return
  const n = (tally[action] ??= [0, 0])
  n[0]++
  if (!ok) n[1]++
}
