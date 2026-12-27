import { memo } from 'react'
import { seasonOf, type Season } from '../lib/bay'

/**
 * v1.48 — Le décor de l'accueil : une baie, un torii, et Sora en lune au milieu.
 * Dessiné en CSS et SVG (aucune image à charger) ; la lumière vient de `data-t` sur .bay.
 */
export const BayScene = memo(function BayScene() {
  return (
    <div className="bay-art" aria-hidden="true">
      <div className="bay-sky"><svg className="bay-stars" width="100%" height="100%"><circle cx="8%" cy="38%" r="1" opacity="0.6"/><circle cx="46%" cy="33%" r="1.2" opacity="0.8"/><circle cx="58%" cy="44%" r="0.8" opacity="0.5"/><circle cx="68%" cy="20%" r="1" opacity="0.6"/><circle cx="77%" cy="35%" r="1.3" opacity="0.85"/><circle cx="90%" cy="27%" r="0.9" opacity="0.5"/><circle cx="88%" cy="50%" r="1" opacity="0.6"/><circle cx="50%" cy="57%" r="0.8" opacity="0.5"/><circle cx="10%" cy="60%" r="0.8" opacity="0.45"/><circle cx="62%" cy="15%" r="0.8" opacity="0.5"/></svg></div>
      <svg className="bay-hills" viewBox="0 0 390 96" preserveAspectRatio="none"><path fill="var(--m1)" d="M0 70C40 62 70 52 104 44c30-7 48-24 66-37q8-5 17 0c22 15 40 32 74 41 44 11 88 16 129 20V96H0z"/><path fill="var(--m2)" d="M0 60c30 2 52 14 88 21s78 7 112 11c62 3 90-6 124-13 26-6 46-9 66-9V96H0z"/></svg>
      <div className="bay-sea" />
      <div className="bay-mist" />
      <div className="bay-glint"><i /><i /><i /><i /><i /></div>
      <svg className="bay-refl" viewBox="0 62 138 60" preserveAspectRatio="none"><g transform="matrix(1 0 0 -1 0 184)"><path d="M1 5C40 14 98 14 137 5l-4 13C98 24 40 24 5 18zM12 23c36 4 78 4 114 0l-1 6c-34 4-78 4-112 0zM64 30h10v15H64zM17 44h104v9H17zM32 28h10l-3 94H26zM96 28h10l6 94H99z"/></g></svg>
      <svg className="bay-torii" viewBox="0 0 138 122"><path d="M1 5C40 14 98 14 137 5l-4 13C98 24 40 24 5 18zM12 23c36 4 78 4 114 0l-1 6c-34 4-78 4-112 0zM64 30h10v15H64zM17 44h104v9H17zM32 28h10l-3 94H26zM96 28h10l6 94H99z"/></svg>
      <div className="bay-moon"><i /></div>
    </div>
  )
})

const TORII = 'M1 5C40 14 98 14 137 5l-4 13C98 24 40 24 5 18zM12 23c36 4 78 4 114 0l-1 6c-34 4-78 4-112 0zM64 30h10v15H64zM17 44h104v9H17zM32 28h10l-3 94H26zM96 28h10l6 94H99z'
/** étoiles : x et y en %, forte ou non */
const STARS: Array<[number, number, boolean]> = [[10, 7, true], [28, 14, false], [51, 5, false], [67, 20, true], [85, 27, false], [15, 31, false], [38, 37, true], [77, 11, false], [90, 39, false], [8, 47, true], [59, 30, false], [46, 21, false]]

/** ce qui tombe du ciel (flocon, pétale, feuille) : x et y en %, angle. Surtout sur les bords, loin du texte. */
const FALL: Array<[number, number, number]> = [[70, 6, 176], [73, 8, 120], [92, 13, 136], [75, 17, 46], [99, 19, 91], [95, 23, 171], [95, 28, 87], [98, 30, 70], [96, 33, 88], [64, 37, 44], [69, 42, 85], [9, 45, 122], [2, 48, 148], [95, 52, 7], [8, 56, 46], [1, 58, 34], [3, 63, 106], [7, 66, 95], [95, 71, 176], [59, 74, 140], [95, 78, 75], [28, 80, 144], [6, 84, 97], [4, 88, 169], [2, 91, 144], [94, 95, 97]]
/** le feuillage d'un arbre du bord : x, y, rayon, teinte. L'arbre de droite est le même, retourné. */
const TREE: Array<[number, number, number, number]> = [[-12, 648, 11, 2], [-4, 649, 11, 0], [-10, 644, 6, 1], [28, 652, 6, 0], [30, 665, 7, 1], [31, 684, 6, 2], [-1, 667, 12, 0], [17, 676, 12, 0], [3, 689, 9, 2], [0, 656, 12, 0], [48, 659, 7, 1], [-20, 677, 7, 1], [2, 683, 5, 2], [9, 658, 7, 1], [-10, 666, 8, 2], [21, 676, 12, 2], [-4, 677, 9, 1], [-8, 679, 5, 0], [4, 644, 12, 0], [13, 639, 12, 1], [-25, 662, 7, 1], [38, 678, 11, 1], [49, 670, 6, 1], [-11, 663, 6, 1], [38, 655, 7, 1], [0, 686, 9, 2], [-3, 640, 6, 0], [38, 674, 11, 0], [14, 684, 11, 1], [3, 656, 12, 2], [39, 668, 11, 0], [41, 662, 6, 1], [32, 675, 6, 1], [5, 681, 12, 0]]
/** un feu d'artifice : 12 traits et leurs étincelles, dessinés autour de 0,0 */
const RAYS = Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return [Math.cos(a), Math.sin(a)] as const })

const LAND = { className: 'bb-land', viewBox: '0 624 390 220' }
const Tree = () => (
  <>
    <path className="bb-wood" d="M-8 760C10 720 6 690 14 664M8 704C22 692 32 686 42 680" />
    {TREE.map(([x, y, r, c], i) => <circle key={i} className={`bb-t${c}`} cx={x} cy={y} r={r} />)}
  </>
)
const Firework = ({ x, y, k }: { x: number; y: number; k: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    {RAYS.map(([a, b], i) => <g key={i}><path d={`M${(a * 9).toFixed(1)} ${(b * 9).toFixed(1)}L${(a * 22).toFixed(1)} ${(b * 22).toFixed(1)}`} /><circle cx={(a * 27).toFixed(1)} cy={(b * 27).toFixed(1)} r="1.5" /></g>)}
  </g>
)

/**
 * v1.56 — La même baie, à la tombée de la nuit, derrière les cartes et les phrases (choix d'Arnold parmi 4 fonds).
 * v1.57 — Elle suit la saison : neige, cerisiers, feux d'artifice, érables. Les couleurs sont dans styles.css (data-s).
 * Un seul décor fixe, sans animation ni flou : il est peint une fois et ne coûte rien pendant la séance.
 * Le paysage est collé en bas et sa hauteur est limitée (--h) : le mot reste sur un ciel uni, sur petit iPhone comme sur PC.
 */
export const BayBackdrop = memo(function BayBackdrop({ season = seasonOf(new Date().getMonth()) }: { season?: Season }) {
  return (
    <div className="bay-back" data-s={season} aria-hidden="true">
      <svg className="bb-sky" width="100%" height="100%">
        {season === 'ete' || season === 'automne' ? STARS.map(([x, y, big]) => <circle key={x} cx={`${x}%`} cy={`${y}%`} r={big ? 1.3 : 0.8} fill="#fff" opacity={big ? 0.65 : 0.45} />) : null}
        {season !== 'ete' && FALL.map(([x, y, r], i) => (
          <svg key={i} x={`${x}%`} y={`${y}%`} overflow="visible">
            {season === 'hiver' ? <circle r={1 + (r % 4) * 0.5} fill="#fff" opacity={0.3 + (r % 5) * 0.08} />
              : season === 'printemps' ? <ellipse className="bb-fall" rx="3.2" ry="1.8" transform={`rotate(${r})`} />
              : i % 2 ? <path className="bb-fall" d="M0-5 1.5-1.5 5-1 2 1 3 5 0 3-3 5-2 1-5-1-1.5-1.5z" transform={`rotate(${r})`} /> : null}
          </svg>
        ))}
      </svg>
      <svg {...LAND} preserveAspectRatio="none">
        <defs><linearGradient id="bb-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" /><stop offset="0.3" /><stop offset="1" /></linearGradient></defs>
        <path className="bb-far" d="M-20 699C40 686 80 672 120 662c26-7 40-20 56-28q8-4 16 0c20 12 40 28 74 36 44 10 88 14 150 20V729H-20z" />
        {season === 'hiver' && <path className="bb-snow" d="M150 649c10-5 18-11 26-15q8-4 16 0c9 5 17 11 26 17l-12-2-10 6-11-7-11 7-9-6z" />}
        <path className="bb-near" d="M-20 702c50 0 80 8 120 13s90 4 130 4c62 2 90-6 180-14V729H-20z" />
        <rect y="724" width="390" height="121" fill="url(#bb-sea)" />
      </svg>
      <svg {...LAND} preserveAspectRatio="xMidYMax meet">
        <path d={TORII} transform="translate(151 650) scale(0.64)" fill="#a93823" />
        <path d={TORII} transform="translate(151 804) scale(0.64 -0.64)" fill="#c9472f" opacity="0.28" />
        {season === 'hiver' && <path className="bb-snow" d="M151.5 653c26 6 61 6 87.2 0l-0.5-3.500c-26 6-60 6-86.2 0z" />}
      </svg>
      {(season === 'printemps' || season === 'automne') && <>
        <svg {...LAND} preserveAspectRatio="xMinYMax meet"><Tree /></svg>
        <svg {...LAND} preserveAspectRatio="xMinYMax meet" style={{ transform: 'scaleX(-1)' }}><Tree /></svg>
      </>}
      {season === 'ete' && <>
        <svg {...LAND} className="bb-land bb-fire" preserveAspectRatio="xMinYMax meet"><Firework x={52} y={640} k={1.15} /><Firework x={100} y={618} k={0.6} /></svg>
        <svg {...LAND} className="bb-land bb-fire" preserveAspectRatio="xMaxYMax meet"><Firework x={338} y={628} k={0.95} /></svg>
      </>}
    </div>
  )
})
