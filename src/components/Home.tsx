import { useMemo, useState } from 'react'
import { preloadKaiwa } from './KaiwaLazy'
import { motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { countDue, ALL, exerciseQueue, type ExoKind, type StudyKind, type Filter } from '../lib/queue'

const REVIEW: Filter = { ...ALL, scope: 'review' }
const NEW: Filter = { ...ALL, scope: 'new' }
import { computeProgress, dayTotal, levelFromXp, levelTitle, streaks, totalXp } from '../lib/state'
import { dayKey, dayNumber } from '../lib/scheduler'
import { estimateLevel } from '../lib/level'
import { bestByLevel, examHistory, recommendedLevel } from '../lib/exam'
import { buildingsFor, cityStatuses, currentCity, skyFor, type Sky } from '../lib/village'
import { Exams } from './Exams'
import { VillageScene } from './VillageScene'
import { earnedDecorations } from '../lib/festivals'
import { VillageSheet } from './Village'
import { RoomScene } from './RoomScene'
import { ModeSheet, type StudyMode } from './ModeSheet'
import { roomBase, roomBooks, roomPoints } from '../lib/room'

const QUICK = 10 // séance « 2 minutes » : 10 cartes
const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } }
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 260, damping: 26 } } }

export function currentSky(setting: string | undefined, now = Date.now()): Sky {
  return setting === 'nuit' || setting === 'aube' || setting === 'jour' ? setting : skyFor(new Date(now).getHours())
}

/** v1.28 — Anneau des révisions du jour : se remplit au fil des cartes faites, le nombre au centre = ce qui reste. */
const RevRing = ({ done, left }: { done: number; left: number }) => {
  const r = 38
  const c = 2 * Math.PI * r
  const pct = done + left > 0 ? done / (done + left) : 1
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" className="rev-ring" role="img" aria-label={left > 0 ? `${left} carte${left > 1 ? 's' : ''} à faire, ${done} déjà faite${done > 1 ? 's' : ''} aujourd'hui` : 'Tout est fait aujourd\'hui'}>
      <circle cx="44" cy="44" r={r} fill="none" stroke="#4d9bff" strokeOpacity="0.18" strokeWidth="8" />
      {pct > 0 && <circle cx="44" cy="44" r={r} fill="none" stroke={left > 0 ? '#4d9bff' : '#34d399'} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${Math.max(0.01, pct) * c} ${c}`} transform="rotate(-90 44 44)" />}
      {left > 0
        ? <text x="44" y="51" textAnchor="middle" fill="#f1efff" fontSize="22" fontWeight="800">{left}</text>
        : <path d="M32 45l8 8 16-17" fill="none" stroke="#34d399" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

export function Home({ onOpenProgress }: { onOpenProgress?: () => void }) {
  const { state, items, startSession, setLoop, setKaiwa } = useStore()
  const [modeOpen, setModeOpen] = useState(false)
  const [examsOpen, setExamsOpen] = useState(false)
  const [villageOpen, setVillageOpen] = useState(false)
  const now = Date.now()
  const day = dayKey(dayNumber(now))
  const roomMode = (state.settings.home ?? 'chambre') === 'chambre'
  // v1.35 : deux compteurs séparés : ce qui est déjà appris (révisions) et ce qui est jamais vu (nouveaux mots)
  const due = useMemo(() => countDue(state, items, REVIEW, now), [state, items]) // eslint-disable-line
  const fresh = useMemo(() => countDue(state, items, NEW, now).fresh, [state, items]) // eslint-disable-line
  // v1.29 : de quoi afficher Tout / Mots / Phrases dans le choix du mode
  // v1.34 : nombre de phrases pour le mode Exercice
  // v1.34.1 : ces comptes ne servent qu'au choix du mode : calculés seulement quand on l'ouvre (démarrage plus rapide)
  const exoCount = useMemo(() => (modeOpen ? exerciseQueue(state, items, now).length : 0), [state, items, modeOpen]) // eslint-disable-line
  const dueBy = useMemo(() => (modeOpen ? { words: countDue(state, items, { ...REVIEW, kind: 'words' }, now).total, sentences: countDue(state, items, { ...REVIEW, kind: 'sentences' }, now).total } : { words: 0, sentences: 0 }), [state, items, modeOpen]) // eslint-disable-line
  const prog = useMemo(() => computeProgress(state, items), [state, items])
  // v1.41 : le village n'est calculé que s'il est affiché (accueil plus rapide en mode chambre)
  const village = useMemo(() => {
    if (roomMode) return null
    const city = currentCity(cityStatuses(state, items))
    return { city, buildings: buildingsFor(state, items, city.lvl, now) }
  }, [state, items, roomMode]) // eslint-disable-line
  const dt = dayTotal(state, day)
  const xp = totalXp(state)
  const lv = levelFromXp(xp)
  const title = levelTitle(lv.level)
  const st = streaks(state, now)
  const est = estimateLevel(prog.wordsKnownR)
  const warm = state.settings.preSentences
  const sky = currentSky(state.settings.sky, now)

  const best = useMemo(() => bestByLevel(examHistory(state.ach)), [state.ach])
  const rec = recommendedLevel(est.milestone.id, best)
  const passed = (Object.keys(best) as Array<keyof typeof best>).filter((l) => best[l].passed)
  const examSub = passed.length ? `Validé : ${passed.join(' · ')} · conseillé : ${rec}` : `Test de niveau · conseillé : ${rec}`

  // Village : bâtiments en travaux, feuilles
  const working = village ? village.buildings.filter((b) => b.stage < 3).length : 0
  const leaves = village ? village.buildings.reduce((n, b) => n + b.leaves, 0) : 0

  // Mission du jour
  const mins = Math.max(1, Math.round((due.total * 25) / 60))
  const pts = roomPoints(prog)
  const base = roomBase(state.ach, pts)
  const roomN = roomBooks(pts, base)

  return (
    <motion.div className="home2" variants={container} initial="hidden" animate="show">
      {/* 1 · La chambre d'étude (v1.15) ou le village vivant */}
      <motion.div variants={item} className={roomMode ? 'village-banner room-banner' : 'village-banner'}>
        {roomMode
          ? <RoomScene books={roomN} sky={state.settings.sky} weather={state.settings.weather} />
          : village && <VillageScene city={village.city} buildings={village.buildings} sky={sky} streak={st.current} height={300} decor={earnedDecorations(state.ach)} />}
        <div className="vb-top">
          <div className="vb-brand"><span className="jp-display">記憶</span><span>Kioku</span></div>
          <button className="glass-chip lvl-chip" onClick={onOpenProgress} title={`${title.fr} · ${(lv.next - xp).toLocaleString('fr-FR')} XP avant le niveau ${lv.level + 1}`} aria-label={`Niveau ${lv.level}, voir mes progrès`}>
            <span className="lvl-chip-k">Niv.</span><span className="tnum">{lv.level}</span>
          </button>
        </div>
      </motion.div>

      <div className="home2-body">
        {village && (
          <button className="vb-pill" onClick={() => setVillageOpen(true)}>
            <span className="grow">
              <b>{village.city.name} <span className="jp-display muted">{village.city.kanji}</span></b>
              <small>{working} bâtiment{working > 1 ? 's' : ''} en travaux · {leaves} feuille{leaves > 1 ? 's' : ''} à balayer</small>
            </span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        )}
        {/* 3 · Révisions du jour (v1.35 : révisions à gauche, nouveaux mots à droite) */}
        <motion.div variants={item} className="rev-card">
          <div className="rev-split">
            <div className="rev-col">
              <div className="rev-top">
                <RevRing done={dt.rv ?? 0} left={due.total} />
                <div className="grow">
                  <h2>Révisions du jour</h2>
                  <div className="rev-sub tnum">
                    {due.total > 0 ? <>{due.total} à revoir · ~{mins} min</> : due.deferred > 0 ? 'Quota atteint' : 'Révisions finies ✓'}
                  </div>
                </div>
              </div>
              {due.total > 0
                ? <motion.button whileTap={{ scale: 0.97 }} className="rev-go" onClick={() => setModeOpen(true)}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" /></svg>
                    Réviser
                  </motion.button>
                : due.deferred > 0
                  ? <motion.button whileTap={{ scale: 0.97 }} className="rev-go rev-go-soft" onClick={() => startSession({ ...REVIEW, moreReviews: 10 }, 0)}>+10 révisions</motion.button>
                  : <motion.button whileTap={{ scale: 0.97 }} className="rev-go rev-go-soft" onClick={() => setLoop(true)}>Lecture en boucle</motion.button>}
            </div>
            <div className={due.total > 0 ? 'rev-new' : 'rev-new rev-new-hot'}>
              <div className="rev-new-n tnum">{fresh}</div>
              <div className="rev-new-t">Nouveaux mots</div>
              <motion.button whileTap={{ scale: 0.97 }} className="rev-go" disabled={fresh === 0} onClick={() => startSession(NEW, 0)}>
                {fresh > 0 ? 'Apprendre' : 'Fini pour aujourd\'hui'}
              </motion.button>
            </div>
          </div>
          <div className="rev-foot">
            <div className="rev-links">
              {due.total > 0 && <button onClick={() => startSession({ ...REVIEW, cap: QUICK }, 0)}>2 minutes</button>}
              {due.total > 0 && due.deferred > 0 && <button onClick={() => startSession({ ...REVIEW, moreReviews: 10 }, 0)}>+10 révisions</button>}
            </div>
            {/* v1.41 : 会話 — Parler avec Sora, en petite icône dans le même bloc */}
            <motion.button whileTap={{ scale: 0.92 }} className="kw-mini" onPointerDown={preloadKaiwa} onClick={() => setKaiwa(true)} aria-label="Parler avec Sora">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 5.5C4 4.7 4.7 4 5.5 4h13c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5H10l-4.2 3.4c-.5.4-1.3 0-1.3-.6V16h-.5C4.7 16 4 15.3 4 14.5z" /></svg>
              <span>Sora</span>
            </motion.button>
          </div>
        </motion.div>

        {modeOpen && (
          <ModeSheet
            counts={{ all: due.total, ...dueBy, exo: exoCount }}
            onClose={() => setModeOpen(false)}
            onPick={(m: StudyMode, kind?: StudyKind, exo?: ExoKind) => {
              setModeOpen(false)
              if (m === 'loop') setLoop(true)
              else if (m === 'kaiwa') setKaiwa(true)
              else if (m === 'exo') startSession({ ...ALL, kind: 'sentences', exo: exo ?? 'gap' }, 0)
              else startSession(kind ? { ...REVIEW, kind } : REVIEW, 0, { warm })
            }}
          />
        )}

        {/* 6 · Examens */}
        <motion.button variants={item} className="glass-card row-card" onClick={() => setExamsOpen(true)}>
          <div className="row-ico2" style={{ background: 'rgba(251,191,36,0.18)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f5b82e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8l1 3H7l1-3z" /><rect x="5" y="6" width="14" height="15" rx="2" /><path d="M9 12h6M9 16h4" /></svg>
          </div>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 16 }}>Examens</div>
            <div className="muted small">{examSub}</div>
          </div>
          <span className="chev">›</span>
        </motion.button>
      </div>

      <VillageSheet open={villageOpen} onClose={() => setVillageOpen(false)} />
      <Exams open={examsOpen} onClose={() => setExamsOpen(false)} />
    </motion.div>
  )
}
