import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { preloadKaiwa } from './KaiwaLazy'
import { useStore } from '../lib/store'
import { countDue, ALL, situationCounts, type Filter } from '../lib/queue'
import { computeProgress, levelFromXp, levelTitle, streaks, totalXp } from '../lib/state'
import { buildingsFor, cityStatuses, currentCity, skyFor, type Sky } from '../lib/village'
import { VillageScene } from './VillageScene'
import { earnedDecorations } from '../lib/festivals'
import { VillageSheet } from './Village'
import { RoomScene } from './RoomScene'
import { BayScene } from './Bay'
import { Icon } from './ui'
import { bayLight } from '../lib/bay'
import { ModeSheet, type GameId, type Launch } from './ModeSheet'
import { roomBase, roomBooks, roomPoints } from '../lib/room'

// v1.59 : chargé seulement quand on l'ouvre
const Till = lazy(() => import('./Till').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const OrderGame = lazy(() => import('./OrderGame').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const StationGame = lazy(() => import('./StationGame').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const Spoken = lazy(() => import('./Spoken').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const SignGame = lazy(() => import('./SignGame').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const WhomGame = lazy(() => import('./WhomGame').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const MoveGame = lazy(() => import('./MoveGame').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))
const PLAY: Record<GameId, typeof Till> = { whom: WhomGame, moves: MoveGame, till: Till, order: OrderGame, station: StationGame, signs: SignGame, spoken: Spoken }
const Look = lazy(() => import('./Look').catch((): { default: (p: { onClose: () => void }) => JSX.Element } => ({ default: () => <></> })))

const REVIEW: Filter = { ...ALL, scope: 'review' }
const NEW: Filter = { ...ALL, scope: 'new' }
const QUICK = 10 // séance « 2 minutes » : 10 cartes

export function currentSky(setting: string | undefined, now = Date.now()): Sky {
  return setting === 'nuit' || setting === 'aube' || setting === 'jour' ? setting : skyFor(new Date(now).getHours())
}

/**
 * v1.48 — Accueil « la baie » : un seul grand bouton (parler avec Sora), puis Réviser.
 * La chambre (ou le village) ne s'ouvre que par l'icône maison, et n'est chargée qu'à ce moment-là.
 * Examens est dans l'onglet Cartes ; Apprendre, « 2 minutes » et « +10 révisions » dans le choix du mode.
 */
export function Home({ onOpenProgress }: { onOpenProgress?: () => void }) {
  const { state, items, startSession, setLoop, setKaiwa } = useStore()
  const [modeOpen, setModeOpen] = useState(false)
  const [game, setGame] = useState<GameId | null>(null)
  const Game = game && PLAY[game]
  const [lookOpen, setLookOpen] = useState(false)
  const [villageOpen, setVillageOpen] = useState(false)
  // la chambre : fermée, ouverte, ou en train de se refermer (démontée ensuite : plus rien ne tourne)
  const [room, setRoom] = useState<'off' | 'on' | 'out'>('off')
  const closing = useRef<number>()
  const toggleRoom = () => {
    window.clearTimeout(closing.current)
    if (room === 'on') { setRoom('out'); closing.current = window.setTimeout(() => setRoom('off'), 520) } else setRoom('on')
  }
  // l'heure est relue au retour dans l'app et toutes les 5 minutes
  const [hour, setHour] = useState(() => new Date().getHours())
  useEffect(() => {
    const read = () => setHour(new Date().getHours())
    const id = window.setInterval(read, 5 * 60_000)
    document.addEventListener('visibilitychange', read)
    return () => { window.clearInterval(id); window.clearTimeout(closing.current); document.removeEventListener('visibilitychange', read) }
  }, [])
  const now = Date.now()
  const roomMode = (state.settings.home ?? 'chambre') === 'chambre'
  const due = useMemo(() => countDue(state, items, REVIEW, now), [state, items]) // eslint-disable-line
  const fresh = useMemo(() => countDue(state, items, NEW, now).fresh, [state, items]) // eslint-disable-line
  // Comptes du choix du mode : calculés seulement quand on l'ouvre (démarrage plus rapide)
  const situations = useMemo(() => (modeOpen ? situationCounts(state, items) : null), [state, items, modeOpen])
  const dueBy = useMemo(() => (modeOpen ? { words: countDue(state, items, { ...REVIEW, kind: 'words' }, now).total, sentences: countDue(state, items, { ...REVIEW, kind: 'sentences' }, now).total } : { words: 0, sentences: 0 }), [state, items, modeOpen]) // eslint-disable-line
  const village = useMemo(() => {
    if (roomMode || room === 'off') return null
    const city = currentCity(cityStatuses(state, items))
    return { city, buildings: buildingsFor(state, items, city.lvl, now) }
  }, [state, items, roomMode, room === 'off']) // eslint-disable-line
  const roomN = useMemo(() => {
    if (!roomMode || room === 'off') return 0
    const pts = roomPoints(computeProgress(state, items))
    return roomBooks(pts, roomBase(state.ach, pts))
  }, [state, items, roomMode, room === 'off']) // eslint-disable-line
  const xp = totalXp(state)
  const lv = levelFromXp(xp)
  const title = levelTitle(lv.level)
  const warm = state.settings.preSentences

  const onReview = () => {
    // v1.43 : le choix du mode s'ouvre toujours ; les exercices et l'écoute marchent même quand les révisions sont finies
    setModeOpen(true)
  }

  return (
    <div className={'bay' + (room === 'on' ? ' room' : '') + (modeOpen ? ' picking' : '')} data-t={bayLight(state.settings.sky, hour)}>
      <BayScene />

      <div className="vb-top">
        <div className="vb-brand"><span className="jp-display">記憶</span></div>
        <div className="row" style={{ gap: 10 }}>
          {village && room === 'on' && (
            <button className="glass-chip lvl-chip" onClick={() => setVillageOpen(true)} aria-label={`Village : ${village.city.name}`}>
              <span className="jp-display">{village.city.kanji}</span>
            </button>
          )}
          <button className="bay-round bay-house" onClick={toggleRoom} aria-pressed={room === 'on'}
            aria-label={room === 'on' ? "Revenir à l'accueil" : roomMode ? 'Voir la chambre' : 'Voir le village'}>{Icon.home()}</button>
          <button className="glass-chip lvl-chip" onClick={onOpenProgress} title={`${title.fr} · ${(lv.next - xp).toLocaleString('fr-FR')} XP avant le niveau ${lv.level + 1}`} aria-label={`Niveau ${lv.level}, voir mes progrès`}>
            <span className="lvl-chip-k">Niv.</span><span className="tnum">{lv.level}</span>
          </button>
        </div>
      </div>

      {room !== 'on' && (
        <>
          <button className="bay-go" onPointerDown={preloadKaiwa} onClick={() => setKaiwa(true)}><span>Parler avec Sora</span></button>
          <button className="bay-rev" onClick={onReview}><span>Réviser{due.total > 0 && <em className="tnum">{due.total} carte{due.total > 1 ? 's' : ''}</em>}</span></button>
        </>
      )}

      {room !== 'off' && (
        <div className={'bay-room' + (room === 'out' ? ' out' : '')}>
          {roomMode
            ? <RoomScene books={roomN} sky={state.settings.sky} weather={state.settings.weather} />
            : village && <VillageScene city={village.city} buildings={village.buildings} sky={currentSky(state.settings.sky, now)} streak={streaks(state, now).current} height={360} decor={earnedDecorations(state.ach)} />}
        </div>
      )}

      {modeOpen && situations && (
        <ModeSheet
          counts={{ all: due.total, ...dueBy }}
          fresh={fresh}
          onLearn={() => { setModeOpen(false); startSession(NEW, 0) }}
          onGame={(g) => { setModeOpen(false); setGame(g) }}
          onLook={() => { setModeOpen(false); setLookOpen(true) }}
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
      {Game && <Suspense fallback={null}><Game onClose={() => setGame(null)} /></Suspense>}
      {lookOpen && <Suspense fallback={null}><Look onClose={() => setLookOpen(false)} /></Suspense>}
      <VillageSheet open={villageOpen} onClose={() => setVillageOpen(false)} />
    </div>
  )
}
