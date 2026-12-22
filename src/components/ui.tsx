import { motion, AnimatePresence, animate, useMotionValue } from 'framer-motion'
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const Icon = {
  home: (a?: boolean) => (
    <svg viewBox="0 0 24 24" {...S} fill={a ? 'currentColor' : 'none'}>
      <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  ),
  /** v1.45 : onglet Révision — un livre ouvert, très simple (deux pages, le dos en creux) */
  book: (a?: boolean) => (
    <svg viewBox="0 0 24 24" {...S} fill={a ? 'currentColor' : 'none'}>
      <path d="M11 6.4C9.3 5.2 7 4.7 3.8 5v13.2c3.1-.2 5.3.2 7.2 1.4z" />
      <path d="M13 6.4c1.7-1.2 4-1.7 7.2-1.4v13.2c-3.1-.2-5.3.2-7.2 1.4z" />
    </svg>
  ),
  cards: (a?: boolean) => (
    <svg viewBox="0 0 24 24" {...S}>
      <rect x="4" y="5" width="16" height="14" rx="3" fill={a ? 'currentColor' : 'none'} />
      <path d="M8 10h8M8 14h5" stroke={a ? '#fff' : 'currentColor'} />
    </svg>
  ),
  chart: (a?: boolean) => (
    <svg viewBox="0 0 24 24" {...S}>
      <rect x="4" y="12" width="4" height="8" rx="1.5" fill={a ? 'currentColor' : 'none'} />
      <rect x="10" y="6" width="4" height="14" rx="1.5" fill={a ? 'currentColor' : 'none'} />
      <rect x="16" y="9" width="4" height="11" rx="1.5" fill={a ? 'currentColor' : 'none'} />
    </svg>
  ),
  gear: (a?: boolean) => (
    <svg viewBox="0 0 24 24" {...S}>
      <circle cx="12" cy="12" r="3.2" fill={a ? 'currentColor' : 'none'} />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  ),
  close: () => (
    <svg viewBox="0 0 24 24" {...S}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
  undo: () => (
    <svg viewBox="0 0 24 24" {...S}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  ),
  speaker: () => (
    <svg viewBox="0 0 24 24" {...S}>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  ),
  search: () => (
    <svg viewBox="0 0 24 24" {...S}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  ),
  plus: () => (
    <svg viewBox="0 0 24 24" {...S}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  check: () => (
    <svg viewBox="0 0 24 24" {...S}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

/** Anneau de progression animé. */
export function Ring({ pct, size = 96, stroke = 11, children, color = 'url(#g)' }: { pct: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(1, pct))
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - p) }}
          transition={{ type: 'spring', stiffness: 60, damping: 16 }}
        />
      </svg>
      <div className="center">{children}</div>
    </div>
  )
}

export function Bar({ pct, thin }: { pct: number; thin?: boolean }) {
  return (
    <div className={'bar' + (thin ? ' thin' : '')}>
      <motion.i initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%` }} transition={{ type: 'spring', stiffness: 80, damping: 18 }} />
    </div>
  )
}

/**
 * Hauteur réellement visible (iPhone : la barre Safari et le clavier changent la hauteur disponible).
 * Exposée en variables CSS --vvh (hauteur) et --vvt (décalage haut) pour que les feuilles ne dépassent jamais de l'écran.
 */
export function useVisibleHeight(active: boolean) {
  useEffect(() => {
    if (!active) return
    const vv = window.visualViewport
    const root = document.documentElement
    const apply = () => {
      root.style.setProperty('--vvh', `${Math.round(vv?.height ?? window.innerHeight)}px`)
      root.style.setProperty('--vvt', `${Math.round(vv?.offsetTop ?? 0)}px`)
    }
    apply()
    vv?.addEventListener('resize', apply)
    vv?.addEventListener('scroll', apply)
    window.addEventListener('resize', apply)
    window.addEventListener('orientationchange', apply)
    return () => {
      vv?.removeEventListener('resize', apply)
      vv?.removeEventListener('scroll', apply)
      window.removeEventListener('resize', apply)
      window.removeEventListener('orientationchange', apply)
    }
  }, [active])
}

/** Verrouille le défilement de la page derrière une feuille / un examen (compteur : plusieurs couches possibles). */
let locks = 0
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    locks++
    document.documentElement.classList.add('sheet-open')
    return () => {
      locks = Math.max(0, locks - 1)
      if (locks === 0) document.documentElement.classList.remove('sheet-open')
    }
  }, [active])
}

const sheetStack: object[] = []

/**
 * Feuille modale. Structure pensée pour iPhone :
 *  - la feuille elle-même ne défile pas (seul le corps défile) ;
 *  - l'en-tête (poignée + ✕) et le pied (bouton d'action) restent toujours visibles ;
 *  - la page derrière est verrouillée tant que la feuille est ouverte.
 */
export function Sheet({ open, onClose, children, footer, back }: { open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; back?: { label: string; onBack: () => void } }) {
  const y = useMotionValue(0)
  const drag = useRef<{ y0: number; last: number; lastT: number; v: number } | null>(null)
  useVisibleHeight(open)
  useScrollLock(open)
  const handlers = useRef({ onClose, back })
  handlers.current = { onClose, back }
  useEffect(() => {
    if (!open) return
    // Feuilles empilées (ex. Écoute ouverte depuis Réviser librement) : Échap ne ferme que celle du dessus.
    const me = {}
    sheetStack.push(me)
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || sheetStack[sheetStack.length - 1] !== me) return
      const { back: b, onClose: c } = handlers.current
      if (b) b.onBack()
      else c()
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      const i = sheetStack.indexOf(me)
      if (i >= 0) sheetStack.splice(i, 1)
    }
  }, [open])

  // Glisser vers le bas pour fermer : uniquement depuis la poignée. La feuille n'a volontairement PAS de `drag` framer :
  // il impose `touch-action` sur toute la feuille et peut bloquer le défilement tactile (iPhone).
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y0: e.clientY, last: e.clientY, lastT: performance.now(), v: 0 }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const now = performance.now()
    d.v = ((e.clientY - d.last) / Math.max(1, now - d.lastT)) * 1000
    d.last = e.clientY
    d.lastT = now
    y.set(Math.max(0, e.clientY - d.y0))
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (y.get() > 110 || d.v > 600) onClose()
    else animate(y, 0, { type: 'spring', stiffness: 420, damping: 40 })
  }
  const off = typeof window === 'undefined' ? 800 : window.innerHeight

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className={'sheet' + (back ? ' page' : '')}
            role="dialog"
            aria-modal="true"
            style={{ y }}
            initial={{ y: off }}
            animate={{ y: 0 }}
            exit={{ y: off }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <div className="sheet-head">
              <div className="grab-zone" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                <div className="grab" />
              </div>
              {back && (
                <button className="sheet-back" onClick={back.onBack}>‹ {back.label}</button>
              )}
              <button className="sheet-x" onClick={onClose} aria-label="Fermer">✕</button>
            </div>
            <div className={'sheet-body' + (footer ? '' : ' no-foot')}>{children}</div>
            {footer && <div className="sheet-foot">{footer}</div>}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  )
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} onClick={() => onChange(!on)} />
}

export function Stepper({ value, onChange, min, max, step = 1 }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  return (
    <div className="stepper">
      <button onClick={() => onChange(Math.max(min, value - step))} aria-label="Moins">−</button>
      <b className="tnum">{value}</b>
      <button onClick={() => onChange(Math.min(max, value + step))} aria-label="Plus">+</button>
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}
