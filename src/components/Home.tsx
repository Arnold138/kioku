import { useMemo, useState, type ReactNode } from 'react'
import { preloadKaiwa } from './KaiwaLazy'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { countDue, ALL, exerciseQueue, type ExoKind, type StudyKind, type Filter } from '../lib/queue'

const REVIEW: Filter = { ...ALL, scope: 'review' }
const NEW: Filter = { ...ALL, scope: 'new' }
import { computeProgress, dayTotal, levelFromXp, levelTitle, streaks, totalXp } from '../lib/state'
import { dayKey, dayNumber } from '../lib/scheduler'
import { estimateLevel } from '../lib/level'
import { bestByLevel, examHistory, recommendedLevel } from '../lib/exam'
import { challengeProgress, ALL_CHALLENGES_BONUS } from '../lib/rewards'
import { buildingsFor, cityStatuses, currentCity, levelProgress, skyFor, type Sky } from '../lib/village'
import { Exams } from './Exams'
import { Challenges } from './Rewards'
import { VillageScene } from './VillageScene'
import { activeFestival, earnedDecorations } from '../lib/festivals'
import { FestivalCard } from './Festival'
import { VillageSheet } from './Village'
import { RoomScene } from './RoomScene'
import { ModeSheet, type StudyMode } from './ModeSheet'
import { ROOM_TOTAL, nextRoomBook, roomBase, roomBooks, roomPoints } from '../lib/room'

const QUICK = 10 // séance « 2 minutes » : 10 cartes
const STREAK_STEPS = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000]
const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } }
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 260, damping: 26 } } }

export function currentSky(setting: string | undefined, now = Date.now()): Sky {
  return setting === 'nuit' || setting === 'aube' || setting === 'jour' ? setting : skyFor(new Date(now).getHours())
}

/** Un anneau de progression (Objectif, Défis, Série). */
function RingStat({ pct, color, children, label, sub }: { pct: number; color: string; children: ReactNode; label: string; sub: string }) {
  const r = 32
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(1, pct))
  return (
    <div className="ring-stat">
      <div className="ring-box">
        <svg width="78" height="78" viewBox="0 0 78 78" aria-hidden="true">
          <circle cx="39" cy="39" r={r} fill="none" stroke={color} strokeOpacity={0.18} strokeWidth="8" />
          <motion.circle
            cx="39" cy="39" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" transform="rotate(-90 39 39)"
            strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }}
          />
        </svg>
        <div className="ring-in">{children}</div>
      </div>
      <b>{label}</b>
      <span>{sub}</span>
    </div>
  )
}

const Check = ({ color }: { color: string }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)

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
  const [questsOpen, setQuestsOpen] = useState(false)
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
  const cities = useMemo(() => cityStatuses(state, items), [state, items])
  const city = currentCity(cities)
  const buildings = useMemo(() => buildingsFor(state, items, city.lvl, now), [state, items, city.lvl]) // eslint-disable-line
  const levels = useMemo(() => levelProgress(state, items), [state, items])
  const dt = dayTotal(state, day)
  const xp = totalXp(state)
  const lv = levelFromXp(xp)
  const title = levelTitle(lv.level)
  const st = streaks(state, now)
  const est = estimateLevel(prog.wordsKnownR)
  const goal = state.settings.goal
  const goalDone = dt.n >= goal
  const warm = state.settings.preSentences
  const sky = currentSky(state.settings.sky, now)
  const quests = challengeProgress(state, day)
  const questsDone = quests.filter((q) => q.done).length
  const nextStep = STREAK_STEPS.find((n) => n > st.current) ?? st.current + 100
  const prevStep = [...STREAK_STEPS].reverse().find((n) => n <= st.current) ?? 0

  const best = useMemo(() => bestByLevel(examHistory(state.ach)), [state.ach])
  const rec = recommendedLevel(est.milestone.id, best)
  const passed = (Object.keys(best) as Array<keyof typeof best>).filter((l) => best[l].passed)
  const examSub = passed.length ? `Validé : ${passed.join(' · ')} · conseillé : ${rec}` : `Test de niveau · conseillé : ${rec}`

  // Village : bâtiments en travaux, feuilles
  const working = buildings.filter((b) => b.stage < 3).length
  const leaves = buildings.reduce((n, b) => n + b.leaves, 0)

  // Route du JLPT (N5 → N2)
  const route = levels.slice(0, 4)
  const curIdx = Math.max(0, route.findIndex((l) => !l.solid))
  const cur = route[curIdx]

  // Mission du jour
  const mins = Math.max(1, Math.round((due.total * 25) / 60))
  const pts = roomPoints(prog)
  const base = roomBase(state.ach, pts)
  const roomN = roomBooks(pts, base)
  const nextR = nextRoomBook(pts, base)

  return (
    <motion.div className="home2" variants={container} initial="hidden" animate="show">
      {/* 1 · La chambre d'étude (v1.15) ou le village vivant */}
      <motion.div variants={item} className={roomMode ? 'village-banner room-banner' : 'village-banner'}>
        {roomMode
          ? <RoomScene books={roomN} sky={state.settings.sky} weather={state.settings.weather} />
          : <VillageScene city={city} buildings={buildings} sky={sky} streak={st.current} height={300} decor={earnedDecorations(state.ach)} />}
        <div className="vb-top">
          <div className="vb-brand"><span className="jp-display">記憶</span><span>Kioku</span></div>
          <div className="glass-chip" title="Série de jours">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fb923c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1.2-3.6 2.4-4.6.3 1.6 1.2 2.6 2.1 2.6 0-3 .5-5.6.5-8z" /></svg>
            <span className="tnum">{st.current} jour{st.current > 1 ? 's' : ''}</span>
          </div>
        </div>
      </motion.div>

      <div className="home2-body">
        {roomMode ? (
          <div className="vb-pill">
            <span className="grow">
              <b>Ta pile de livres <span className="muted tnum" style={{ fontWeight: 600 }}>· {roomN} / {ROOM_TOTAL}</span></b>
              <small>{nextR ? <>Livre suivant dans <span className="tnum">{nextR.left}</span> point{nextR.left > 1 ? 's' : ''} · 1 mot = 1, 1 phrase = 3</> : 'La pile est complète. De nouveaux livres arriveront avec les prochains tableaux.'}</small>
            </span>
            <span className="room-steps" aria-hidden="true">
              {Array.from({ length: ROOM_TOTAL }, (_, i) => <i key={i} className={i < roomN ? 'on' : ''} />)}
            </span>
          </div>
        ) : (
          <button className="vb-pill" onClick={() => setVillageOpen(true)}>
            <span className="grow">
              <b>{city.name} <span className="jp-display muted">{city.kanji}</span></b>
              <small>{working} bâtiment{working > 1 ? 's' : ''} en travaux · {leaves} feuille{leaves > 1 ? 's' : ''} à balayer</small>
            </span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        )}
        {/* 2 · Niveau + route du JLPT */}
        <motion.div variants={item} className="glass-card lvl2">
          <div className="row" style={{ gap: 14 }}>
            <div className="lvl2-ring">
              <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
                <circle cx="34" cy="34" r="28" fill="none" stroke="var(--ring-track)" strokeWidth="6" />
                <motion.circle cx="34" cy="34" r="28" fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" transform="rotate(-90 34 34)"
                  strokeDasharray={175.9} initial={{ strokeDashoffset: 175.9 }} animate={{ strokeDashoffset: 175.9 * (1 - lv.pct) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
              </svg>
              <b className="tnum">{lv.level}</b>
            </div>
            <div className="grow">
              <div className="jp-display" style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.1 }}>{title.jp}</div>
              <div className="muted" style={{ fontSize: 14 }}>{title.fr} · niveau {lv.level}</div>
              <div className="muted small tnum">{(lv.next - xp).toLocaleString('fr-FR')} XP avant le niveau {lv.level + 1}</div>
            </div>
          </div>
          <div className="sep" />
          <button className="route-mini" onClick={onOpenProgress}>
            <div className="row spread" style={{ alignItems: 'baseline' }}>
              <span className="caps-label">Route du JLPT</span>
              <span className="route-now tnum">{cur.lvl} à {Math.round(cur.pct * 100)} % · {prog.wordsKnownR} mots ›</span>
            </div>
            <div className="route-dots">
              <div className="route-line" />
              <div className="route-fill" style={{ width: `${(Math.min(3, curIdx + Math.min(1, cur.pct / 0.8)) / 3) * 75}%` }} />
              {route.map((l, i) => (
                <div key={l.lvl} className="route-step">
                  <span className={'route-dot' + (l.solid ? ' done' : i === curIdx ? ' now' : '')}>{l.lvl}</span>
                  <small>{l.solid ? 'solide' : l.total === 0 ? 'objectif' : `${Math.round(l.pct * 100)} %`}</small>
                </div>
              ))}
            </div>
          </button>
        </motion.div>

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
          {due.total > 0 && (
            <div className="rev-links">
              <button onClick={() => startSession({ ...REVIEW, cap: QUICK }, 0)}>2 minutes</button>
              {due.deferred > 0 && <button onClick={() => startSession({ ...REVIEW, moreReviews: 10 }, 0)}>+10 révisions</button>}
            </div>
          )}
        </motion.div>

        {/* v1.36 : 会話 — parler avec Sora, toujours accessible (même quand les révisions sont finies) */}
        <motion.button variants={item} whileTap={{ scale: 0.98 }} className="kw-home" onPointerDown={preloadKaiwa} onClick={() => setKaiwa(true)}>
          <span className="kw-home-ic" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M4 5.5C4 4.7 4.7 4 5.5 4h13c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5H10l-4.2 3.4c-.5.4-1.3 0-1.3-.6V16h-.5C4.7 16 4 15.3 4 14.5z" /></svg>
          </span>
          <span className="grow"><b>会話 · Parler avec Sora</b><small>Une scène à ton niveau, ~10 min</small></span>
          <span className="kw-home-go" aria-hidden="true">›</span>
        </motion.button>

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

        {/* 4 · Aujourd'hui : trois anneaux */}
        <motion.div variants={item} className="glass-card">
          <button className="today-head" onClick={() => setQuestsOpen((o) => !o)} aria-expanded={questsOpen}>
            <b>Aujourd'hui</b>
            <span className="muted small">{questsOpen ? 'Masquer les défis' : `+${ALL_CHALLENGES_BONUS} XP si 3 défis sur 3 ›`}</span>
          </button>
          <button className="rings" onClick={() => setQuestsOpen((o) => !o)} aria-label="Voir les défis du jour">
            <RingStat pct={dt.n / goal} color="#34d399" label="Objectif" sub={`${dt.n} / ${goal} cartes`}>
              {goalDone ? <Check color="#34d399" /> : <b className="tnum">{Math.round((dt.n / goal) * 100)}%</b>}
            </RingStat>
            <RingStat pct={questsDone / 3} color="#60a5fa" label="Défis" sub={questsDone === 3 ? 'journée parfaite' : `encore ${3 - questsDone}`}>
              {questsDone === 3 ? <Check color="#60a5fa" /> : <b className="tnum">{questsDone}/3</b>}
            </RingStat>
            <RingStat pct={(st.current - prevStep) / Math.max(1, nextStep - prevStep)} color="#fb923c" label="Série" sub={`${nextStep - st.current} j avant ${nextStep}`}>
              <b className="tnum">{st.current}</b>
            </RingStat>
          </button>
          <AnimatePresence initial={false}>
            {questsOpen && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                <div style={{ marginTop: 12 }}><Challenges compact /></div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* 5 · Fête de saison (v1.12) */}
        {activeFestival(new Date(now)) && <motion.div variants={item}><FestivalCard /></motion.div>}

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
