import { useMemo, useState } from 'react'
import { preloadKaiwa } from './KaiwaLazy'
import { useStore } from '../lib/store'
import { countDue, ALL, situationCounts, type Filter } from '../lib/queue'
import { computeProgress, levelFromXp, levelTitle, streaks, totalXp } from '../lib/state'
import { buildingsFor, cityStatuses, currentCity, skyFor, type Sky } from '../lib/village'
import { VillageScene } from './VillageScene'
import { earnedDecorations } from '../lib/festivals'
import { VillageSheet } from './Village'
import { RoomScene } from './RoomScene'
import { ModeSheet, type Launch } from './ModeSheet'
import { roomBase, roomBooks, roomPoints } from '../lib/room'

const REVIEW: Filter = { ...ALL, scope: 'review' }
const NEW: Filter = { ...ALL, scope: 'new' }
const QUICK = 10 // séance « 2 minutes » : 10 cartes

export function currentSky(setting: string | undefined, now = Date.now()): Sky {
  return setting === 'nuit' || setting === 'aube' || setting === 'jour' ? setting : skyFor(new Date(now).getHours())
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
  const roomMode = (state.settings.home ?? 'chambre') === 'chambre'
  const due = useMemo(() => countDue(state, items, REVIEW, now), [state, items]) // eslint-disable-line
  const fresh = useMemo(() => countDue(state, items, NEW, now).fresh, [state, items]) // eslint-disable-line
  // Comptes du choix du mode : calculés seulement quand on l'ouvre (démarrage plus rapide)
  const situations = useMemo(() => (modeOpen ? situationCounts(state, items) : null), [state, items, modeOpen])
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
  const xp = totalXp(state)
  const lv = levelFromXp(xp)
  const title = levelTitle(lv.level)
  const warm = state.settings.preSentences

  const onReview = () => {
    // v1.43 : le choix du mode s'ouvre toujours ; les exercices et l'écoute marchent même quand les révisions sont finies
    setModeOpen(true)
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
        {/* v1.45 : Sora à gauche, Réviser à droite (livre dans un rond en verre, pastille = cartes à revoir) */}
        <button className="dock-btn" onPointerDown={preloadKaiwa} onClick={() => setKaiwa(true)} aria-label="Parler avec Sora">
          <span className="sora-pearl" aria-hidden="true"><i className="m1" /><i className="m2" /><i className="m3" /><b /></span>
        </button>
        <button className="dock-btn dock-review" onClick={onReview}
          aria-label={due.total > 0 ? `Réviser, ${due.total} carte${due.total > 1 ? 's' : ''} à revoir` : 'Réviser'}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 6.4C9.3 5.2 7 4.7 3.8 5v13.2c3.1-.2 5.3.2 7.2 1.4z" /><path d="M13 6.4c1.7-1.2 4-1.7 7.2-1.4v13.2c-3.1-.2-5.3.2-7.2 1.4z" />
          </svg>
          {due.total > 0 && <span className="dock-badge tnum" aria-hidden="true">{due.total > 999 ? '999+' : due.total}</span>}
        </button>
      </nav>

      {modeOpen && situations && (
        <ModeSheet
          counts={{ all: due.total, ...dueBy }}
          fresh={fresh}
          onLearn={() => { setModeOpen(false); startSession(NEW, 0) }}
          situations={situations}
          onClose={() => setModeOpen(false)}
          onQuick={() => { setModeOpen(false); startSession({ ...REVIEW, cap: QUICK }, 0) }}
          onMore={due.deferred > 0 ? () => { setModeOpen(false); startSession({ ...REVIEW, moreReviews: 10 }, 0) } : undefined}
          onPick={(l: Launch) => {
            setModeOpen(false)
            if (l.mode === 'listen') setLoop(true)
            else if (l.mode === 'exo') startSession({ ...ALL, kind: 'sentences', exo: l.exo, sit: l.sit }, 0)
            else startSession(l.kind ? { ...REVIEW, kind: l.kind } : REVIEW, 0, { warm })
          }}
        />
      )}
      <VillageSheet open={villageOpen} onClose={() => setVillageOpen(false)} />
    </div>
  )
}
