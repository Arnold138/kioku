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
