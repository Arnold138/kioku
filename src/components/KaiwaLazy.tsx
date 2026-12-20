import { Component, Suspense, lazy, type ReactNode } from 'react'
import { useStore } from '../lib/store'

// v1.36 : l'écran 会話 n'est téléchargé que quand on l'ouvre.
// Le démarrage de l'app et les révisions ne chargent donc rien de plus.
// Si le fichier manque (nouvelle version publiée pendant que l'app était ouverte), on recharge la page une fois.
const RELOAD_FLAG = 'kioku:kaiwa-reload'
const Kaiwa = lazy(() =>
  import('./Kaiwa')
    .then((m) => {
      try { sessionStorage.removeItem(RELOAD_FLAG) } catch { /* rien */ }
      return { default: m.Kaiwa }
    })
    .catch((e) => {
      let again = false
      try { again = !sessionStorage.getItem(RELOAD_FLAG); if (again) sessionStorage.setItem(RELOAD_FLAG, '1') } catch { /* rien */ }
      if (again) location.reload()
      throw e
    }),
)

/** Précharge l'écran (appelé au toucher du bouton, avant même l'ouverture). */
export const preloadKaiwa = () => { import('./Kaiwa').catch(() => {}) }

function Loading() {
  return (
    <div className="kw-lazy" role="status" aria-live="polite">
      <div className="kw-lazy-dot" />
      <span>会話…</span>
    </div>
  )
}

/** Une erreur dans 会話 ferme seulement 会話 : le reste de Kioku continue de marcher. */
class Guard extends Component<{ children: ReactNode; onClose: () => void }, { err: boolean }> {
  state = { err: false }
  static getDerivedStateFromError() { return { err: true } }
  componentDidCatch(e: unknown) { console.error('会話 :', e) }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="kw-lazy" role="alert">
        <b>会話 n'a pas pu s'ouvrir</b>
        <span>Vérifie ta connexion puis réessaie. Tes cartes ne sont pas touchées.</span>
        <button className="btn" onClick={this.props.onClose}>Fermer</button>
      </div>
    )
  }
}

export function KaiwaLazy() {
  const setKaiwa = useStore((s) => s.setKaiwa)
  return (
    <Guard onClose={() => setKaiwa(false)}>
      <Suspense fallback={<Loading />}>
        <Kaiwa />
      </Suspense>
    </Guard>
  )
}
