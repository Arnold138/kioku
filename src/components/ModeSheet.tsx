import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { unlockSpeech } from '../lib/tts'
import { SITUATIONS, type Situation } from '../lib/exercise'
import type { ExoKind, StudyKind } from '../lib/queue'

/** Ce qu'on lance : les révisions, l'écoute en boucle, ou un exercice sur une situation. */
export type Launch =
  | { mode: 'review'; kind?: StudyKind }
  | { mode: 'listen' }
  | { mode: 'exo'; exo: ExoKind; sit: Situation }

const EXOS: Array<{ id: ExoKind; label: string }> = [
  { id: 'gap', label: 'Trous' },
  { id: 'order', label: 'Blocs' },
  { id: 'write', label: 'Écrire' },
]

// Derniers choix, gardés sur cet appareil
const LS_EXO = 'kioku:exo'
const LS_SIT = 'kioku:situation'
function stored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}
export const lastExo = () => stored(LS_EXO, EXOS.map((x) => x.id), 'order')
export const lastSituation = () => stored(LS_SIT, SITUATIONS.map((x) => x.id), 'all')

/** Temps estimé d'une séance (≈ 25 s par carte). */
export const estMins = (n: number) => Math.max(1, Math.round((n * 25) / 60))

const Line = ({ children }: { children: ReactNode }) => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
const BLOCKS = <Line><path d="M4 7h7M14 7h6M4 12h4M11 12h9M4 17h9M16 17h4" /></Line>
// v1.45 : apprendre de nouveaux mots
const SPARK = <Line><path d="M12 4v16M4 12h16" /></Line>
// v1.59 : « Regarde », lire une photo
const EYE = <Line><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 10h8M8 14h5" /></Line>
// v1.66 : « Jeux », un dé
const DICE = <Line><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M8.7 8.7h.01M15.3 8.7h.01M12 12h.01M8.7 15.3h.01M15.3 15.3h.01" strokeWidth="2.4" /></Line>
// v1.60 : « À la caisse », une étiquette de prix
const TAG = <Line><path d="M4 11V5a1 1 0 0 1 1-1h6l9 9-7 7zM9 14l4-4" /><circle cx="8" cy="8" r="0.6" /></Line>
const HORN = <Line><path d="M4 9.5v5h3.5l5 4V5.5l-5 4zM16 9q2 3 0 6M18.8 6.5q4 5.5 0 11" /></Line>
const SIGN = <Line><rect x="4" y="9" width="16" height="10.5" rx="2" /><path d="M7 9l5-5 5 5M8 14.2h8" /></Line>
const BOWL = <Line><path d="M5 8h9v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM14 10h2.5a2.5 2.5 0 0 1 0 6H14M8 4.5v0M11 4.5v0" /></Line>
const CHAT = <Line><path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-7l-4.5 4v-4H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5z" /></Line>
const WAVE = <Line><path d="M3 9.500q3-4 6 0t6 0 6 0M3 15.500q3-4 6 0t6 0 6 0" /></Line>
const DUO = <Line><circle cx="8.500" cy="8" r="3.500" /><path d="M2.500 19.500q.5-5.500 6-5.500t6 5.500" /><circle cx="16.500" cy="9" r="2.700" /><path d="M17 14.200q4.200.2 4.500 4.500" /></Line>
const PHONES = <Line><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4.5" height="6" rx="2" /><rect x="16.5" y="14" width="4.5" height="6" rx="2" /></Line>

const CROSS = <Line><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Line>

/** v1.66 : les jeux d'écoute et d'oral, au même endroit. */
export type GameId = 'whom' | 'moves' | 'station' | 'signs' | 'order' | 'till' | 'spoken'
export const GAMES: Array<{ id: GameId; icon: JSX.Element; title: string; text: string }> = [
  { id: 'whom', icon: DUO, title: 'À qui tu parles ?', text: 'Ami, inconnue ou patron' },
  { id: 'moves', icon: WAVE, title: 'Les mots qui bougent', text: 'ふわふわ flotte, ぐらぐら tremble' },
  { id: 'station', icon: HORN, title: 'Les annonces', text: 'À la gare, savoir quoi faire' },
  { id: 'signs', icon: SIGN, title: 'Les panneaux', text: 'Dans la rue, les reconnaître' },
  { id: 'order', icon: BOWL, title: 'La commande', text: 'Commander à voix haute' },
  { id: 'till', icon: TAG, title: 'À la caisse', text: 'Prix, heures, dates et quais' },
  { id: 'spoken', icon: CHAT, title: 'Le vrai parlé', text: 'Les mots raccourcis de la rue' },
]

/** Un raccourci : une icône ronde et un mot. VoiceOver lit le nom entier et l'explication. */
function Shortcut({ icon, title, label = title, text, onClick, disabled }: { icon: JSX.Element; title: string; label?: string; text: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={`${title}, ${text}`}>
      <i>{icon}</i>{label}
    </button>
  )
}

/**
 * v1.62 — Avant la séance, en verre sur la baie (maquette choisie par Arnold) : les cartes du jour et « Commencer »,
 * puis cinq raccourcis. Avant, six lignes se suivaient dans un panneau opaque.
 * « Construire » ouvre le choix de la situation.
 */
export function ModeSheet({ counts, onPick, onClose, onQuick, onMore, situations, fresh = 0, onLearn, onLook, onGame }: {
  counts: { all: number } & Record<StudyKind, number>
  onPick: (l: Launch) => void
  onClose: () => void
  onQuick: () => void
  onMore?: () => void
  situations: Record<Situation, { known: number; total: number }>
  /** v1.45 : nouveaux mots du jour, et de quoi les lancer (Apprendre a quitté l'accueil) */
  fresh?: number
  onLearn?: () => void
  /** v1.59 : la photo d'un menu ou d'un panneau */
  onLook?: () => void
  /** v1.66 : lance un jeu */
  onGame?: (id: GameId) => void
}) {
  const [build, setBuild] = useState(false)
  const [games, setGames] = useState(false)
  const [kind, setKind] = useState<StudyKind>()
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (build || games) { setBuild(false); setGames(false) } else onClose() } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [build, games, onClose])
  const pick = (l: Launch) => {
    unlockSpeech()
    onPick(l)
  }
  if (build) return <SituationPicker situations={situations} onBack={() => setBuild(false)} onGo={(exo, sit) => pick({ mode: 'exo', exo, sit })} />
  if (games && onGame) return <GamePicker onBack={() => setGames(false)} onPick={(g) => { unlockSpeech(); onGame(g) }} />
  const n = kind ? counts[kind] : counts.all
  const kinds: Array<{ label: string; n: number; kind?: StudyKind }> = [
    { label: 'Tout', n: counts.all },
    { label: 'Mots', n: counts.words, kind: 'words' },
    { label: 'Phrases', n: counts.sentences, kind: 'sentences' },
  ]
  return createPortal(
    <div className="mode-veil" onClick={onClose}>
      <motion.div className="mode-stack" role="dialog" aria-modal="true" aria-label="Réviser" initial={{ y: 40 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }} onClick={(e) => e.stopPropagation()}>
        <div className="mode-glass mode-main">
          <div className="mode-head">
            <div>
              <h2 className="tnum">{n ? `${n} carte${n > 1 ? 's' : ''}` : 'Tout est fait'}</h2>
              <p className="tnum">{n ? `environ ${estMins(n)} min` : 'Tes révisions du jour sont finies'}</p>
            </div>
            <button className="mode-x" onClick={onClose} aria-label="Fermer">{CROSS}</button>
          </div>
          {counts.all > 0 ? (
            <>
              <div className="mode-seg" role="radiogroup" aria-label="Cartes à réviser">
                {kinds.map((k) => (
                  <button key={k.label} role="radio" aria-checked={kind === k.kind} className={kind === k.kind ? 'on' : ''} disabled={!k.n} onClick={() => setKind(k.kind)}>{k.label}<small className="tnum">{k.n}</small></button>
                ))}
              </div>
              <div className="mode-cta">
                <button className="mode-start" onClick={() => pick({ mode: 'review', kind })}>Commencer</button>
                {/* la séance courte prend dans toutes les cartes */}
                {!kind && <button className="mode-quick" onClick={() => { unlockSpeech(); onQuick() }} aria-label="Séance de 2 minutes">2 min</button>}
              </div>
            </>
          ) : onMore && <div className="mode-cta"><button className="mode-start" onClick={() => { unlockSpeech(); onMore() }}>+10 révisions</button></div>}
        </div>
        <div className="mode-glass mode-short">
          {onLearn && <Shortcut icon={SPARK} title="Apprendre" text={fresh ? `${fresh} nouveau${fresh > 1 ? 'x' : ''} mot${fresh > 1 ? 's' : ''}` : 'fini pour aujourd\'hui'} disabled={!fresh} onClick={() => { unlockSpeech(); onLearn() }} />}
          <Shortcut icon={BLOCKS} title="Construire des phrases" label="Construire" text="voyage, en boucle" onClick={() => setBuild(true)} />
          <Shortcut icon={PHONES} title="Écouter" text="en voiture, mains libres" onClick={() => pick({ mode: 'listen' })} />
          {onGame && <Shortcut icon={DICE} title="Jeux" text={GAMES.map((g) => g.title.toLowerCase()).join(', ')} onClick={() => setGames(true)} />}
          {onLook && <Shortcut icon={EYE} title="Regarde" text="un menu ou un panneau en photo" onClick={onLook} />}
        </div>
      </motion.div>
    </div>,
    document.body,
  )
}

/** v1.66 — « Jeux » : les jeux, dans le même verre que le choix de la situation. */
export function GamePicker({ onBack, onPick }: { onBack: () => void; onPick: (id: GameId) => void }) {
  return createPortal(
    <motion.div className="situ mode-glass" role="dialog" aria-label="Jeux" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
      <div className="situ-body">
        <button className="situ-back" onClick={onBack} aria-label="Retour">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" /></svg>
        </button>
        <h2>Jeux</h2>
        <div className="games">
          {GAMES.map((g) => <button key={g.id} onClick={() => onPick(g.id)}>{g.icon}<span><b>{g.title}</b><small>{g.text}</small></span></button>)}
        </div>
      </div>
    </motion.div>,
    document.body,
  )
}

/** v1.44 — La situation (tout le voyage, hôtel, gare…) et l'exercice, puis « Commencer ». Les derniers choix sont gardés. */
function SituationPicker({ situations, onBack, onGo }: { situations: Record<Situation, { known: number; total: number }>; onBack: () => void; onGo: (exo: ExoKind, sit: Situation) => void }) {
  const [exo, setExo] = useState<ExoKind>(lastExo)
  const [sit, setSit] = useState<Situation>(lastSituation)
  const go = () => {
    try { localStorage.setItem(LS_EXO, exo); localStorage.setItem(LS_SIT, sit) } catch { /* navigation privée */ }
    onGo(exo, sit)
  }
  return createPortal(
    <motion.div className="situ mode-glass" role="dialog" aria-label="Quelle situation ?" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
      <div className="situ-body">
        <button className="situ-back" onClick={onBack} aria-label="Retour">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" /></svg>
        </button>
        <h2>Quelle situation{'\u00a0'}?</h2>
        <div className="situ-grid" role="radiogroup" aria-label="Situation">
          {SITUATIONS.map((s) => (
            <button key={s.id} role="radio" aria-checked={sit === s.id} className={(s.id === 'all' || s.id === 'reste' ? 'wide ' : '') + (sit === s.id ? 'on' : '')} onClick={() => setSit(s.id)}>
              <b>{s.label}</b>
              <small className="tnum">{situations[s.id].known} sur {situations[s.id].total}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="situ-foot">
        <div className="situ-seg" role="radiogroup" aria-label="Exercice">
          {EXOS.map((x) => <button key={x.id} role="radio" aria-checked={exo === x.id} className={exo === x.id ? 'on' : ''} onClick={() => setExo(x.id)}>{x.label}</button>)}
        </div>
        <button className="mode-go" onClick={go}>Commencer</button>
      </div>
    </motion.div>,
    document.body,
  )
}
