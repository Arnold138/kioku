import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { unlockSpeech } from '../lib/tts'
import type { ExoKind, StudyKind } from '../lib/queue'

// v1.28 : le mode voiture est retiré ; il reste Normal et Lecture en boucle.
export type StudyMode = 'normal' | 'loop' | 'exo' | 'kaiwa'
const LS_MODE = 'kioku:mode'
/** Dernier mode choisi (un ancien « voiture » redevient « normal »). */
export function lastMode(): StudyMode {
  try {
    const m = localStorage.getItem(LS_MODE)
    return m === 'loop' || m === 'exo' || m === 'kaiwa' ? m : 'normal'
  } catch {
    return 'normal'
  }
}

// Icônes pleines, dans un carré arrondi de couleur (comme les réglages de l'iPhone)
const BOOK = <><path d="M11 5.6C9.1 4.3 6.5 3.8 3.9 4.1c-.5.1-.9.5-.9 1v12.2c0 .6.5 1.1 1.1 1 2.5-.2 4.8.3 6.9 1.5z" /><path d="M13 5.6c1.9-1.3 4.5-1.8 7.1-1.5.5.1.9.5.9 1v12.2c0 .6-.5 1.1-1.1 1-2.5-.2-4.8.3-6.9 1.5z" /></>
const CAR = <path fillRule="evenodd" d="M5.3 10.1 6.7 6.5C7.1 5.5 8 4.9 9.1 4.9h5.8c1.1 0 2 .6 2.4 1.6l1.4 3.6c1.4.3 2.3 1.5 2.3 2.9v3.4c0 .6-.4 1-1 1h-.8v1.3c0 .7-.6 1.3-1.3 1.3h-1c-.7 0-1.3-.6-1.3-1.3v-1.3H8.4v1.3c0 .7-.6 1.3-1.3 1.3h-1c-.7 0-1.3-.6-1.3-1.3v-1.3H4c-.6 0-1-.4-1-1V13c0-1.4.9-2.6 2.3-2.9zM7.6 9.9h8.8l-1-2.6c-.2-.5-.6-.8-1.1-.8H9.7c-.5 0-.9.3-1.1.8zM5.6 13.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0zM15.8 13.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0z" />

// v1.34 : crayon pour le mode Exercice
const PEN = <path d="M16.9 3.6a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L9.3 18.2l-4.6 1.3c-.5.1-1-.3-.8-.8l1.3-4.6zM4.5 21h15c.6 0 1-.4 1-1s-.4-1-1-1h-15c-.6 0-1 .4-1 1s.4 1 1 1z" />

// v1.36 : bulle de conversation pour 会話
const TALK = <path d="M4 5.5C4 4.7 4.7 4 5.5 4h13c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5H10l-4.2 3.4c-.5.4-1.3 0-1.3-.6V16h-.5C4.7 16 4 15.3 4 14.5z" />

const MODES: Array<{ id: StudyMode; title: string; text: string; icon: JSX.Element; tone: string }> = [
  { id: 'normal', title: 'Normal', text: 'Mots et phrases', icon: BOOK, tone: 'blue' },
  { id: 'loop', title: 'En boucle', text: 'Audio, mains libres', icon: CAR, tone: 'green' },
  { id: 'exo', title: 'Exercice', text: 'Construire des phrases', icon: PEN, tone: 'orange' },
  { id: 'kaiwa', title: '会話 Parler', text: 'Conversation vocale', icon: TALK, tone: 'violet' },
]

/** v1.34 : les trois exercices, du plus simple au plus dur */
const EXOS: Array<{ id: ExoKind; label: string; sub: string }> = [
  { id: 'gap', label: 'Trous', sub: '×1' },
  { id: 'order', label: 'Blocs', sub: '×1,5' },
  { id: 'write', label: 'Écrire', sub: '×2' },
]

type What = 'all' | StudyKind
const WHAT: Array<{ id: What; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: 'words', label: 'Mots' },
  { id: 'sentences', label: 'Phrases' },
]
const LS_EXO = 'kioku:exo'
function lastExo(): ExoKind {
  try {
    const v = localStorage.getItem(LS_EXO)
    return v === 'order' || v === 'write' ? v : 'gap'
  } catch {
    return 'gap'
  }
}

/** Temps estimé d'une séance (≈ 25 s par carte). */
export const estMins = (n: number) => Math.max(1, Math.round((n * 25) / 60))

/**
 * v1.28 — Avant la séance : deux tuiles, Normal (livre) ou Lecture en boucle (voiture). Le dernier choix est présélectionné.
 * v1.29 — En mode Normal : Tout / Mots / Phrases, avec le nombre de cartes de chaque. Revient à « Tout » à chaque fois.
 */
export function ModeSheet({ counts, onPick, onClose, onQuick, onMore }: { counts: Record<What, number> & { exo: number }; onPick: (m: StudyMode, kind?: StudyKind, exo?: ExoKind) => void; onClose: () => void; onQuick?: () => void; onMore?: () => void }) {
  const [mode, setMode] = useState<StudyMode>(lastMode)
  const [what, setWhat] = useState<What>('all')
  const [exo, setExo] = useState<ExoKind>(lastExo)
  const count = mode === 'normal' ? counts[what] : mode === 'exo' ? counts.exo : counts.all
  const talk = mode === 'kaiwa'
  const go = () => {
    try { localStorage.setItem(LS_MODE, mode); localStorage.setItem(LS_EXO, exo) } catch { /* navigation privée */ }
    unlockSpeech()
    onPick(mode, mode === 'normal' && what !== 'all' ? what : undefined, mode === 'exo' ? exo : undefined)
  }
  return createPortal(
    <div className="mode-veil" onClick={onClose}>
      <motion.div className="mode-sheet" role="dialog" aria-label="Choisir le mode" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }} onClick={(e) => e.stopPropagation()}>
        <div className="mode-grab" aria-hidden="true" />
        <div className="mode-head">
          <h2>{mode === 'exo' ? 'Exercice' : talk ? 'Parler' : 'Réviser'}</h2>
          <span className="tnum">{talk ? 'Avec Sora, à ton niveau · environ 10 min' : mode === 'exo' ? `En boucle · tours de ${count} phrases` : mode === 'normal' && !count ? 'Tout est révisé pour aujourd\'hui' : `${count} carte${count > 1 ? 's' : ''} · environ ${estMins(count)} min`}</span>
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
        {mode === 'exo' && (
          <>
            <div className="mode-what" role="radiogroup" aria-label="Quel exercice">
              {EXOS.map((x) => (
                <button key={x.id} role="radio" aria-checked={exo === x.id} className={exo === x.id ? 'on' : ''} onClick={() => setExo(x.id)}>
                  {x.label}
                  <small className="tnum">{x.sub} pts</small>
                </button>
              ))}
            </div>
            <p className="mode-note">Tes phrases de voyage tournent en boucle : celles que tu apprends reviennent, avec quelques nouvelles à chaque tour. Tu arrêtes quand tu veux.</p>
          </>
        )}
        {/* v1.42 : les raccourcis de l'ancien accueil */}
        {mode === 'normal' && (onQuick || onMore) && (
          <div className="mode-links">
            {onQuick && counts.all > 0 && <button onClick={onQuick}>2 minutes</button>}
            {onMore && <button onClick={onMore}>+10 révisions</button>}
          </div>
        )}
        {talk && <p className="mode-note">Une scène de voyage ou une discussion libre. Sora s'adapte à tes mots, corrige tes particules, et tes erreurs deviennent des cartes.</p>}
        <button className={'mode-go' + (talk ? ' violet' : '')} onClick={go} disabled={!count && !talk && mode !== 'loop'}>{talk ? 'Choisir la séance' : 'Commencer'}</button>
      </motion.div>
    </div>,
    document.body,
  )
}
