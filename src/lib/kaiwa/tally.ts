// v1.52.2 — demandes faites à Google pendant une séance [faites, ratées], pour le journal des conversations.
const GOOGLE = ['check', 'translate', 'gloss', 'reading', 'hints', 'strict', 'tts']
let tally: Record<string, [number, number]> = {}
/** v1.59.1 : les demandes qui traînent (plus de 8 s) et la plus longue, en ms */
let slow = { n: 0, max: 0 }
export const resetTally = () => { tally = {}; slow = { n: 0, max: 0 } }
export const getTally = () => tally
export const getSlow = () => slow
export function count(action: string, ok: boolean, ms = 0) {
  if (!GOOGLE.includes(action)) return
  const n = (tally[action] ??= [0, 0])
  n[0]++
  if (!ok) n[1]++
  if (ms > 8000) slow.n++
  if (ms > slow.max) slow.max = ms
}
