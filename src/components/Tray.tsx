import type { Line, Order } from '../lib/order'

// Chaque plat est dessiné dans une case de 56 × 76.
const ART: Record<string, JSX.Element> = {
  biere: <><path d="M38 28h6a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7h-6" fill="none" stroke="#e9eef1" strokeWidth="4.5" /><rect x="6" y="14" width="34" height="56" rx="6" fill="#f0a93a" /><path d="M14 30v32M23 30v32M32 30v32" stroke="#ffd27a" strokeWidth="3" /><path d="M4 20a8 8 0 0 1 9-9 10 10 0 0 1 17-1 8 8 0 0 1 12 10q0 6-6 6H10q-6 0-6-6z" fill="#fff" /></>,
  the: <><path d="M9 20h38l-3 42a8 8 0 0 1-8 7H20a8 8 0 0 1-8-7z" fill="#4f7f8c" /><path d="M10.5 40h35l-.7 9H11.2z" fill="#e9eef1" opacity=".55" /><ellipse cx="28" cy="20" rx="19" ry="7" fill="#7fa6b0" /><ellipse cx="28" cy="21" rx="15" ry="4.5" fill="#a9c65a" /></>,
  cafe: <><ellipse cx="25" cy="64" rx="24" ry="7" fill="#c9d3d9" /><path d="M42 34h4a7 7 0 0 1 0 15h-5" fill="none" stroke="#fff" strokeWidth="4" /><path d="M6 28h38v14a18 18 0 0 1-18 18h-2A18 18 0 0 1 6 42z" fill="#fff" /><ellipse cx="25" cy="28" rx="19" ry="6.5" fill="#e9eef1" /><ellipse cx="25" cy="29" rx="15" ry="4.5" fill="#4a2a1a" /></>,
  yakitori: <><path d="M28 2v72" stroke="#e2bd87" strokeWidth="3.5" strokeLinecap="round" />{[10, 28, 46].map((y) => <g key={y}><rect x="15" y={y} width="26" height="16" rx="7" fill="#8a4526" /><path d={`M21 ${y + 5}h11`} stroke="#d08650" strokeWidth="3" strokeLinecap="round" /></g>)}</>,
  dango: <><path d="M28 6v68" stroke="#e2bd87" strokeWidth="3.5" strokeLinecap="round" /><circle cx="28" cy="15" r="10.5" fill="#f2a5a8" /><circle cx="28" cy="34" r="10.5" fill="#fff8ea" /><circle cx="28" cy="53" r="10.5" fill="#9dbb62" /></>,
  cola: <><path d="M23 8h10v12q0 5 4 9t4 10v28a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6V39q0-6 4-10t4-9z" fill="#4a1f17" /><path d="M15 42h26v15H15z" fill="#d8392f" /><path d="M18 51q5-6 10-2t10-2" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" /><rect x="21.5" y="3" width="13" height="7" rx="2" fill="#d5dee3" /></>,
  pizza: <><circle cx="28" cy="40" r="26" fill="#d8954a" /><circle cx="28" cy="40" r="21.5" fill="#f6cf6a" />{[[19, 32], [36, 31], [29, 46], [16, 47], [40, 47]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.5" fill="#c8402f" />)}<path d="M27 34l5 3M22 41l-4 1M36 40l3-3" stroke="#5f8f3e" strokeWidth="3" strokeLinecap="round" /></>,
  senbei: <><circle cx="28" cy="40" r="25" fill="#c98242" /><circle cx="28" cy="40" r="20" fill="#dd9d58" /><rect x="17" y="24" width="22" height="32" rx="3" fill="#26392f" /></>,
  assiette: <><ellipse cx="28" cy="42" rx="27" ry="25" fill="#fff" /><ellipse cx="28" cy="42" rx="19" ry="17.5" fill="#d9e2e7" /><ellipse cx="28" cy="43" rx="17" ry="15.5" fill="#eef3f5" /></>,
  onigiri: <><path d="M22 16q6-9 12 0l18 34q5 14-8 15H12q-13-1-8-15z" fill="#fff" /><path d="M18 44h20v21H18z" fill="#26392f" /></>,
  gateau: <><path d="M4 38l42-14 6 12v28H4z" fill="#fff3dc" /><path d="M4 48h48v6H4z" fill="#f2a5a8" /><path d="M4 38l42-14 6 12z" fill="#fff" /><path d="M4 38h48" stroke="#ead9bd" strokeWidth="2" /><path d="M24 24q-1-11 8-11t8 9q-4 8-9 8-6 0-7-6z" fill="#d8392f" /><path d="M29 13l3-5 3 5" fill="none" stroke="#5f8f3e" strokeWidth="3" strokeLinecap="round" /></>,
  pudding: <><ellipse cx="28" cy="64" rx="27" ry="8" fill="#e9eef1" /><path d="M13 28h30l7 34q-22 8-44 0z" fill="#f6cf6a" /><path d="M13 28h30l2.5 12q-4 5-7 0-4 7-9 1-5 7-10-1-4 4-8.5 0z" fill="#8a4526" /><ellipse cx="28" cy="28" rx="15" ry="5" fill="#a5562f" /></>,
}

const ROWS: Record<number, number[]> = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3] }

/** Les plats d'une ligne, rangés dans un carré de 156 (ou un rectangle plus large s'ils sont seuls). */
function Heap({ l, x, w }: { l: Line; x: number; w: number }) {
  const rows = ROWS[l.n]
  const s = Math.min(1.5, 196 / (rows.length * 82), w / (Math.max(...rows) * 62))
  const top = 110 - (rows.length * 82 * s) / 2
  return (
    <>
      {rows.flatMap((k, r) => Array.from({ length: k }, (_, i) => (
        <g key={r * 3 + i} transform={`translate(${x + w / 2 - (k * 62 * s) / 2 + (i * 62 + 3) * s} ${top + (r * 82 + 3) * s}) scale(${s})`}>{ART[l.d.id]}</g>
      )))}
    </>
  )
}

/** v1.65 — Le plateau de « La commande ». VoiceOver lit les plats en français. */
export function Tray({ order }: { order: Order }) {
  const w = 316 / order.length
  return (
    <svg className="co-tray" viewBox="0 0 346 220" role="img" aria-label={`Sur le plateau : ${order.map((l) => `${l.d.fr}, ${l.n}`).join(' ; ')}`}>
      <rect width="346" height="220" rx="34" fill="#5a2f24" />
      <rect x="9" y="9" width="328" height="202" rx="27" fill="#74402f" />
      {order.map((l, i) => <Heap key={l.d.id} l={l} x={15 + i * w + 5} w={w - 10} />)}
    </svg>
  )
}
export const DRAWN = Object.keys(ART)
