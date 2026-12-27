import { memo } from 'react'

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

/**
 * v1.56 — La même baie, à la tombée de la nuit, derrière les cartes et les phrases (choix d'Arnold parmi 4 fonds).
 * Un seul décor fixe, sans animation ni flou : il est peint une fois et ne coûte rien pendant la séance.
 * Le paysage est collé en bas et sa hauteur est limitée (--h) : le mot reste sur un ciel uni, sur petit iPhone comme sur PC.
 */
export const BayBackdrop = memo(function BayBackdrop() {
  return (
    <div className="bay-back" aria-hidden="true">
      <svg className="bb-stars" width="100%" height="100%">{STARS.map(([x, y, big]) => <circle key={x} cx={`${x}%`} cy={`${y}%`} r={big ? 1.3 : 0.8} fill="#fff" opacity={big ? 0.65 : 0.45} />)}</svg>
      <svg className="bb-land" viewBox="0 624 390 220" preserveAspectRatio="none">
        <defs><linearGradient id="bb-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8c6a5b" /><stop offset="0.3" stopColor="#17384b" /><stop offset="1" stopColor="#071624" /></linearGradient></defs>
        <path fill="#5b7078" d="M-20 699C40 686 80 672 120 662c26-7 40-20 56-28q8-4 16 0c20 12 40 28 74 36 44 10 88 14 150 20V729H-20z" />
        <path fill="#22404f" d="M-20 702c50 0 80 8 120 13s90 4 130 4c62 2 90-6 180-14V729H-20z" />
        <rect y="724" width="390" height="121" fill="url(#bb-sea)" />
      </svg>
      <svg className="bb-land" viewBox="0 624 390 220" preserveAspectRatio="xMidYMax meet">
        <path d={TORII} transform="translate(151 650) scale(0.64)" fill="#a93823" />
        <path d={TORII} transform="translate(151 804) scale(0.64 -0.64)" fill="#c9472f" opacity="0.28" />
      </svg>
    </div>
  )
})
