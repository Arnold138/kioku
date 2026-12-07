import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { unlockSpeech } from '../lib/tts'
import type { StudyKind } from '../lib/queue'

// v1.28 : le mode voiture est retiré ; il reste Normal et Lecture en boucle.
export type StudyMode = 'normal' | 'loop'
const LS_MODE = 'kioku:mode'
/** Dernier mode choisi (un ancien « voiture » redevient « normal »). */
export function lastMode(): StudyMode {
  try {
    return localStorage.getItem(LS_MODE) === 'loop' ? 'loop' : 'normal'
  } catch {
    return 'normal'
  }
}

// Icônes pleines, dans un carré arrondi de couleur (comme les réglages de l'iPhone)
const BOOK = <><path d="M11 5.6C9.1 4.3 6.5 3.8 3.9 4.1c-.5.1-.9.5-.9 1v12.2c0 .6.5 1.1 1.1 1 2.5-.2 4.8.3 6.9 1.5z" /><path d="M13 5.6c1.9-1.3 4.5-1.8 7.1-1.5.5.1.9.5.9 1v12.2c0 .6-.5 1.1-1.1 1-2.5-.2-4.8.3-6.9 1.5z" /></>
const CAR = <path fillRule="evenodd" d="M5.3 10.1 6.7 6.5C7.1 5.5 8 4.9 9.1 4.9h5.8c1.1 0 2 .6 2.4 1.6l1.4 3.6c1.4.3 2.3 1.5 2.3 2.9v3.4c0 .6-.4 1-1 1h-.8v1.3c0 .7-.6 1.3-1.3 1.3h-1c-.7 0-1.3-.6-1.3-1.3v-1.3H8.4v1.3c0 .7-.6 1.3-1.3 1.3h-1c-.7 0-1.3-.6-1.3-1.3v-1.3H4c-.6 0-1-.4-1-1V13c0-1.4.9-2.6 2.3-2.9zM7.6 9.9h8.8l-1-2.6c-.2-.5-.6-.8-1.1-.8H9.7c-.5 0-.9.3-1.1.8zM5.6 13.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0zM15.8 13.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0z" />

const MODES: Array<{ id: StudyMode; title: string; text: string; icon: JSX.Element; tone: string }> = [
  { id: 'normal', title: 'Normal', text: 'Les cartes à l\'écran', icon: BOOK, tone: 'blue' },
  { id: 'loop', title: 'En boucle', text: 'Audio, mains libres', icon: CAR, tone: 'green' },
]

type What = 'all' | StudyKind
const WHAT: Array<{ id: What; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: 'words', label: 'Mots' },
  { id: 'sentences', label: 'Phrases' },
]
/** Temps estimé d'une séance (≈ 25 s par carte). */
export const estMins = (n: number) => Math.max(1, Math.round((n * 25) / 60))

/**
 * v1.28 — Avant la séance : deux tuiles, Normal (livre) ou Lecture en boucle (voiture). Le dernier choix est présélectionné.
 * v1.29 — En mode Normal : Tout / Mots / Phrases, avec le nombre de cartes de chaque. Revient à « Tout » à chaque fois.
 */
export function ModeSheet({ counts, onPick, onClose }: { counts: Record<What, number>; onPick: (m: StudyMode, kind?: StudyKind) => void; onClose: () => void }) {
  const [mode, setMode] = useState<StudyMode>(lastMode)
  const [what, setWhat] = useState<What>('all')
  const count = mode === 'normal' ? counts[what] : counts.all
  const go = () => {
    try { localStorage.setItem(LS_MODE, mode) } catch { /* navigation privée */ }
    unlockSpeech()
    onPick(mode, mode === 'normal' && what !== 'all' ? what : undefined)
  }
  return createPortal(
    <div className="mode-veil" onClick={onClose}>
      <motion.div className="mode-sheet" role="dialog" aria-label="Choisir le mode" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }} onClick={(e) => e.stopPropagation()}>
        <div className="mode-grab" aria-hidden="true" />
        <div className="mode-head">
          <h2>Réviser</h2>
          <span className="tnum">{count} carte{count > 1 ? 's' : ''} · environ {estMins(count)} min</span>
        </div>
        <div className="mode-tiles">
          {MODES.map((m) => (
            <button key={m.id} className={'mode-tile' + (mode === m.id ? ' on' : '')} onClick={() => setMode(m.id)} aria-pressed={mode === m.id}>
              <span className={'mode-ic ' + m.tone}><svg width="26" height="26" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">{m.icon}</svg></span>
              <b>{m.title}</b>
              <span>{m.text}</span>
              <i className="mode-check" aria-hidden="true">
                {mode === m.id && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </i>
            </button>
          ))}
        </div>
        {mode === 'normal' && (
          <div className="mode-what" role="radiogroup" aria-label="Quoi réviser">
            {WHAT.map((w) => (
              <button key={w.id} role="radio" aria-checked={what === w.id} className={what === w.id ? 'on' : ''} disabled={!counts[w.id]} onClick={() => setWhat(w.id)}>
                {w.label}
                <small className="tnum">{counts[w.id]}</small>
              </button>
            ))}
          </div>
        )}
        <button className="mode-go" onClick={go} disabled={!count}>Commencer</button>
      </motion.div>
    </div>,
    document.body,
  )
}
