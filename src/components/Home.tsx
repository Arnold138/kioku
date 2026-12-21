import { useMemo, useState } from 'react'
import { preloadKaiwa } from './KaiwaLazy'
import { useStore } from '../lib/store'
import { countDue, ALL, exerciseQueue, type ExoKind, type StudyKind, type Filter } from '../lib/queue'
import { computeProgress, dayTotal, levelFromXp, levelTitle, streaks, totalXp } from '../lib/state'
import { dayKey, dayNumber } from '../lib/scheduler'
import { buildingsFor, cityStatuses, currentCity, skyFor, type Sky } from '../lib/village'
import { VillageScene } from './VillageScene'
import { earnedDecorations } from '../lib/festivals'
import { VillageSheet } from './Village'
import { RoomScene } from './RoomScene'
import { ModeSheet, type StudyMode } from './ModeSheet'
import { roomBase, roomBooks, roomPoints } from '../lib/room'

const REVIEW: Filter = { ...ALL, scope: 'review' }
const NEW: Filter = { ...ALL, scope: 'new' }
const QUICK = 10 // séance « 2 minutes » : 10 cartes

export function currentSky(setting: string | undefined, now = Date.now()): Sky {
  return setting === 'nuit' || setting === 'aube' || setting === 'jour' ? setting : skyFor(new Date(now).getHours())
}

const CHECK = <path d="M24 33l6 6 11-12" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

/** v1.42 — Petit anneau de l'accueil (Réviser / Apprendre) : le nombre au centre = ce qui reste. */
function DockRing({ left, pct, color, label }: { left: number; pct: number; color: string; label: string }) {
  const r = 28
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(1, pct))
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={label}>
      <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeOpacity="0.22" strokeWidth="4.5" />
      {p > 0 && <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${Math.max(0.01, p) * c} ${c}`} transform="rotate(-90 32 32)" />}
      {left > 0
        ? <text x="32" y="38.5" textAnchor="middle" fill="currentColor" fontSize={left > 99 ? 17 : 19} fontWeight="700">{left}</text>
        : <g stroke={color} transform="translate(-0.5 -4)">{CHECK}</g>}
    </svg>
  )
}

/**
 * v1.42 — Accueil façon Apple : la chambre (ou le village) au milieu, et tout en bas, juste au-dessus de la barre,
 * trois cercles : Réviser à gauche, la petite boule Sora au centre, Apprendre à droite.
 * Examens est dans l'onglet Cartes ; « 2 minutes » et « +10 révisions » dans le choix du mode.
 */
export function Home({ onOpenProgress }: { onOpenProgress?: () => void }) {
  const { state, items, startSession, setLoop, setKaiwa } = useStore()
  const [modeOpen, setModeOpen] = useState(false)
  const [villageOpen, setVillageOpen] = useState(false)
  const now = Date.now()
  const day = dayKey(dayNumber(now))
  const roomMode = (state.settings.home ?? 'chambre') === 'chambre'
  const due = useMemo(() => countDue(state, items, REVIEW, now), [state, items]) // eslint-disable-line
  const fresh = useMemo(() => countDue(state, items, NEW, now).fresh, [state, items]) // eslint-disable-line
  // Comptes du choix du mode : calculés seulement quand on l'ouvre (démarrage plus rapide)
  const exoCount = useMemo(() => (modeOpen ? exerciseQueue(state, items, now).length : 0), [state, items, modeOpen]) // eslint-disable-line
  const dueBy = useMemo(() => (modeOpen ? { words: countDue(state, items, { ...REVIEW, kind: 'words' }, now).total, sentences: countDue(state, items, { ...REVIEW, kind: 'sentences' }, now).total } : { words: 0, sentences: 0 }), [state, items, modeOpen]) // eslint-disable-line
  const village = useMemo(() => {
    if (roomMode) return null
    const city = currentCity(cityStatuses(state, items))
    return { city, buildings: buildingsFor(state, items, city.lvl, now) }
  }, [state, items, roomMode]) // eslint-disable-line
  const roomN = useMemo(() => {
    if (!roomMode) return 0
    const pts = roomPoints(computeProgress(state, items))
    return roomBooks(pts, roomBase(state.ach, pts))
  }, [state, items, roomMode])
  const dt = dayTotal(state, day)
  const xp = totalXp(state)
  const lv = levelFromXp(xp)
  const title = levelTitle(lv.level)
  const warm = state.settings.preSentences
  const done = dt.rv ?? 0
  const learnedToday = Math.max(0, dt.n - done)

  const onReview = () => {
    if (due.total > 0) setModeOpen(true)
    else if (due.deferred > 0) startSession({ ...REVIEW, moreReviews: 10 }, 0)
    else setLoop(true)
  }

  return (
    <div className="home3">
      <div className="home3-art">
        {roomMode
          ? <RoomScene books={roomN} sky={state.settings.sky} weather={state.settings.weather} />
          : village && <VillageScene city={village.city} buildings={village.buildings} sky={currentSky(state.settings.sky, now)} streak={streaks(state, now).current} height={360} decor={earnedDecorations(state.ach)} />}
      </div>

      <div className="vb-top">
        <div className="vb-brand"><span className="jp-display">記憶</span></div>
        <div className="row" style={{ gap: 8 }}>
          {village && (
            <button className="glass-chip lvl-chip" onClick={() => setVillageOpen(true)} aria-label={`Village : ${village.city.name}`}>
              <span className="jp-display">{village.city.kanji}</span>
            </button>
          )}
          <button className="glass-chip lvl-chip" onClick={onOpenProgress} title={`${title.fr} · ${(lv.next - xp).toLocaleString('fr-FR')} XP avant le niveau ${lv.level + 1}`} aria-label={`Niveau ${lv.level}, voir mes progrès`}>
            <span className="lvl-chip-k">Niv.</span><span className="tnum">{lv.level}</span>
          </button>
        </div>
      </div>

      <nav className="home3-dock" aria-label="Aujourd'hui">
        <button className="dock-btn" onClick={onReview}>
          <DockRing left={due.total} pct={done + due.total > 0 ? done / (done + due.total) : 1} color="#0a84ff"
            label={due.total > 0 ? `${due.total} carte${due.total > 1 ? 's' : ''} à réviser` : 'Révisions finies'} />
          <span>{due.total > 0 || due.deferred === 0 ? 'Réviser' : '+10'}</span>
        </button>
        <button className="dock-btn dock-sora" onPointerDown={preloadKaiwa} onClick={() => setKaiwa(true)} aria-label="Parler avec Sora">
          <span className="sora-pearl" aria-hidden="true"><i className="m1" /><i className="m2" /><i className="m3" /><b /></span>
          <span>Sora</span>
        </button>
        <button className="dock-btn" onClick={() => fresh > 0 && startSession(NEW, 0)} aria-disabled={fresh === 0}>
          <DockRing left={fresh} pct={fresh > 0 ? learnedToday / (learnedToday + fresh) : 1} color="#30d158"
            label={fresh > 0 ? `${fresh} nouveau${fresh > 1 ? 'x' : ''} mot${fresh > 1 ? 's' : ''} à apprendre` : 'Nouveaux mots finis pour aujourd\'hui'} />
          <span>Apprendre</span>
        </button>
      </nav>

      {modeOpen && (
        <ModeSheet
          counts={{ all: due.total, ...dueBy, exo: exoCount }}
          onClose={() => setModeOpen(false)}
          onQuick={() => { setModeOpen(false); startSession({ ...REVIEW, cap: QUICK }, 0) }}
          onMore={due.deferred > 0 ? () => { setModeOpen(false); startSession({ ...REVIEW, moreReviews: 10 }, 0) } : undefined}
          onPick={(m: StudyMode, kind?: StudyKind, exo?: ExoKind) => {
            setModeOpen(false)
            if (m === 'loop') setLoop(true)
            else if (m === 'kaiwa') setKaiwa(true)
            else if (m === 'exo') startSession({ ...ALL, kind: 'sentences', exo: exo ?? 'gap' }, 0)
            else startSession(kind ? { ...REVIEW, kind } : REVIEW, 0, { warm })
          }}
        />
      )}
      <VillageSheet open={villageOpen} onClose={() => setVillageOpen(false)} />
    </div>
  )
}
