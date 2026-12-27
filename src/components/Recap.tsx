import { useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'
import { useStore, type Session } from '../lib/store'
import { computeProgress, dayTotal, streaks } from '../lib/state'
import { dayKey, dayNumber } from '../lib/scheduler'
import { parseCardId } from '../lib/deck'
import { buildRecap, shortDate, type Recap as RecapData } from '../lib/recap'
import { Icon } from './ui'
import { BayBackdrop } from './Bay'

const W = 326

/** Anneaux façon Apple : objectif du jour, retenues, temps. */
function Rings({ goal, acc, time }: { goal: number; acc: number; time: number }) {
  const ring = (r: number, c: string, v: number) => {
    const len = 2 * Math.PI * r
    return (
      <>
        <circle cx="62" cy="62" r={r} stroke={c} strokeOpacity="0.17" />
        {v > 0 && <motion.circle cx="62" cy="62" r={r} stroke={c} strokeDasharray={`${len} ${len}`} initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - Math.min(1, v)) }} transition={{ duration: 1.1, ease: 'easeOut' }} />}
      </>
    )
  }
  return (
    <svg width="124" height="124" viewBox="0 0 124 124" role="img" aria-label={`Objectif ${Math.round(goal * 100)} %, retenues ${Math.round(acc * 100)} %`}>
      <g transform="rotate(-90 62 62)" fill="none" strokeLinecap="round" strokeWidth="10">
        {ring(52, '#4d9bff', goal)}
        {ring(39, '#3dffa2', acc)}
        {ring(26, '#ffd84d', time)}
      </g>
    </svg>
  )
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
function monthTicks(from: number, to: number) {
  const out: Array<{ day: number; label: string }> = []
  for (let d = from; d <= to; d++) {
    const dt = new Date(d * 86_400_000 + 43_200_000)
    if (dt.getUTCDate() === 1) out.push({ day: d, label: MONTHS[dt.getUTCMonth()] })
  }
  return out.length > 6 ? out.filter((_, i) => i % 2 === 0) : out
}

function AccChart({ r }: { r: RecapData }) {
  const pts = r.weeks.filter((w) => w.acc !== null) as Array<{ end: number; acc: number }>
  if (pts.length < 2) return <p className="rc-empty">La courbe apparaîtra dès ta 2e semaine.</p>
  const lo = Math.max(0, Math.min(...pts.map((p) => p.acc)) - 6)
  const hi = Math.min(100, Math.max(...pts.map((p) => p.acc)) + 4)
  const x0 = pts[0].end, x1 = pts[pts.length - 1].end
  const X = (d: number) => (x1 === x0 ? W : ((d - x0) / (x1 - x0)) * (W - 8))
  const Y = (v: number) => 8 + ((hi - v) / Math.max(1, hi - lo)) * 104
  const line = pts.map((p) => `${X(p.end).toFixed(1)},${Y(p.acc).toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1]
  const ticks = monthTicks(x0, x1)
  return (
    <svg width={W} height="140" viewBox={`0 0 ${W} 140`} role="img" aria-label={`Bonnes réponses par semaine, de ${pts[0].acc} % à ${last.acc} %`}>
      <defs>
        <linearGradient id="rc-g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3dffa2" stopOpacity="0.35" /><stop offset="1" stopColor="#3dffa2" stopOpacity="0" /></linearGradient>
      </defs>
      <path d={`M${X(x0)},120 L${line.split(' ').join(' L')} L${X(x1)},120 Z`} fill="url(#rc-g1)" />
      <polyline points={line} fill="none" stroke="#3dffa2" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(last.end)} cy={Y(last.acc)} r="5" fill="#0a0a18" stroke="#3dffa2" strokeWidth="2.5" />
      <line x1="0" y1="120.5" x2={W} y2="120.5" stroke="rgba(255,255,255,0.1)" />
      {ticks.map((t) => <text key={t.day} x={Math.min(W - 30, X(t.day))} y="136" className="rc-tick">{t.label}</text>)}
      <text x={W} y="136" className="rc-tick" textAnchor="end">cette sem.</text>
    </svg>
  )
}

function WordsChart({ r, today }: { r: RecapData; today: number }) {
  const H = 170
  const proj = r.options[0]
  const x0 = r.weeks[0].end - 6
  const x1 = Math.max(today + 14, proj?.day ?? today)
  const top = Math.max(r.target?.at ?? 0, r.known, 50) * 1.05
  const X = (d: number) => ((d - x0) / (x1 - x0)) * (W - 8) + 4
  const Y = (v: number) => 8 + ((top - v) / top) * (H - 36)
  const pts = [{ end: x0, known: 0 }, ...r.weeks]
  const line = pts.map((p) => `${X(p.end).toFixed(1)},${Y(p.known).toFixed(1)}`).join(' ')
  const nowX = X(today), nowY = Y(r.known)
  const n5 = r.target?.label === 'N4 solide' ? 540 : null
  const ticks = monthTicks(x0, x1)
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mots retenus : ${r.known}${r.target ? `, objectif ${r.target.label} à ${r.target.at}` : ''}`}>
      <defs>
        <linearGradient id="rc-g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4d9bff" stopOpacity="0.4" /><stop offset="1" stopColor="#4d9bff" stopOpacity="0" /></linearGradient>
      </defs>
      {r.target && (
        <>
          <line x1="0" y1={Y(r.target.at)} x2={W} y2={Y(r.target.at)} stroke="#4d9bff" strokeOpacity="0.35" strokeDasharray="3 4" />
          <text x="0" y={Y(r.target.at) - 5} className="rc-tick rc-goal">{r.target.label} · {r.target.at.toLocaleString('fr-FR')}</text>
        </>
      )}
      {n5 && r.known < n5 + 200 && (
        <>
          <line x1="0" y1={Y(n5)} x2={W} y2={Y(n5)} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 4" />
          <text x={W} y={Y(n5) - 5} className="rc-tick" textAnchor="end">N5 solide · 540</text>
        </>
      )}
      <path d={`M${X(x0)},${H - 28} L${line.split(' ').join(' L')} L${nowX},${H - 28} Z`} fill="url(#rc-g2)" />
      <polyline points={line} fill="none" stroke="#4d9bff" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {proj && r.target && <line x1={nowX} y1={nowY} x2={X(proj.day)} y2={Y(r.target.at)} stroke="#4d9bff" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />}
      {proj && r.target && <circle cx={X(proj.day)} cy={Y(r.target.at)} r="4" fill="#4d9bff" />}
      <circle cx={nowX} cy={nowY} r="5" fill="#0a0a18" stroke="#4d9bff" strokeWidth="2.5" />
      <line x1="0" y1={H - 27.5} x2={W} y2={H - 27.5} stroke="rgba(255,255,255,0.1)" />
      {ticks.map((t) => <text key={t.day} x={Math.min(W - 26, X(t.day))} y={H - 10} className="rc-tick">{t.label}</text>)}
    </svg>
  )
}

/** v1.26 — Résumé de fin de séance (maquette validée par Arnold). */
export function Recap({ s, acc, mins, deferred, onEnd, onMoreReviews, onMoreCards, onRetry }: {
  s: Session; acc: number; mins: number; deferred: number
  onEnd: () => void; onMoreReviews: () => void; onMoreCards: () => void; onRetry: () => void
}) {
  const { state, items, byId, noteKnown } = useStore()
  const now = Date.now()
  const today = dayNumber(now)
  const known = useMemo(() => computeProgress(state, items).wordsKnownR, [state.cards]) // eslint-disable-line
  useEffect(() => { noteKnown(known) }, []) // eslint-disable-line
  const r = useMemo(() => buildRecap(state, known, today), [known]) // eslint-disable-line
  const st = streaks(state, now)
  const todayN = dayTotal(state, dayKey(today)).n
  const goal = state.settings.goal || 1
  const title = acc >= 85 ? 'Superbe séance.' : acc >= 70 ? 'Belle séance.' : 'Bien tenu bon.'
  const missed = s.missed.map((k) => byId.get(parseCardId(k).itemId)).filter((it) => !!it)
  const dateLabel = new Date(now).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const proj = r.options[0]
  const showVs = r.weeks.length >= 2 && r.accFirst !== null

  return (
    <motion.div className="study neon recap on-bay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <BayBackdrop />
      <div className="rc-top">
        <button className="icon-btn" onClick={onEnd} aria-label="Fermer">{Icon.close()}</button>
        <span className="rc-date">{dateLabel}</span>
        <span style={{ width: 34 }} />
      </div>
      <div className="rc-scroll">
        <div className="rc-head">
          <span className="eyebrow" style={{ textAlign: 'left' }}>Séance terminée</span>
          <h1>{title}</h1>
        </div>

        <section className="rc-card rc-rings">
          <Rings goal={todayN / goal} acc={acc / 100} time={mins / 20} />
          <div className="rc-legend">
            <div><span style={{ color: '#4d9bff' }}>Objectif du jour</span><b className="tnum">{todayN}<small> / {goal} cartes</small></b></div>
            <div><span style={{ color: '#3dffa2' }}>Retenues</span><b className="tnum">{acc} %</b></div>
            <div><span style={{ color: '#ffd84d' }}>Temps</span><b className="tnum">{mins}<small> min</small></b></div>
          </div>
        </section>

        <div className="rc-mini">
          <div className="rc-card"><b className="tnum">+{s.xp}</b><span>XP</span></div>
          <div className="rc-card"><b className="tnum">{st.current} j</b><span>de série</span></div>
          <div className="rc-card"><b className="tnum">{r.totalHours >= 10 ? Math.round(r.totalHours) : r.totalHours} h</b><span>au total</span></div>
        </div>

        <section className="rc-card">
          <span className="rc-kicker" style={{ color: '#3dffa2' }}>Mémoire</span>
          <h2>{r.accFirst !== null && r.accNow !== null && r.accNow < r.accFirst ? 'Ta mémoire, semaine après semaine' : 'Tu retiens de mieux en mieux'}</h2>
          {r.accNow !== null && (
            <p className="rc-sub">
              {r.accNow} % de bonnes réponses cette semaine
              {r.accFirst !== null && r.weeks.length >= 2 && <>, <b>{r.accNow - r.accFirst >= 0 ? '+' : ''}{r.accNow - r.accFirst} points</b> depuis ta 1re semaine</>}.
            </p>
          )}
          <AccChart r={r} />
        </section>

        <section className="rc-card">
          <span className="rc-kicker" style={{ color: '#4d9bff' }}>{r.target ? `Objectif ${r.target.label.replace(' solide', '')}` : 'Vocabulaire'}</span>
          <h2 className="tnum">{r.known.toLocaleString('fr-FR')} mots retenus</h2>
          <p className="rc-sub">
            {r.target && proj ? <>À ton rythme, <b>{r.target.label} vers le {shortDate(proj.day).replace(/\.$/, '')}</b>. Encore {(r.target.at - r.known).toLocaleString('fr-FR')} mots.</>
              : r.target ? <>Encore {(r.target.at - r.known).toLocaleString('fr-FR')} mots pour « {r.target.label} ». Apprends quelques mots par jour pour voir une date.</>
                : <>Tout le vocabulaire jusqu'au N3 est retenu. Bravo !</>}
          </p>
          <WordsChart r={r} today={today} />
          {r.options.length > 0 && (
            <div className="rc-opts">
              {r.options.map((o) => (
                <div key={o.perDay} className={'rc-opt' + (o.mine ? ' on' : '')}>
                  <span className="tnum">{String(o.perDay).replace('.', ',')} mots/j</span>
                  <b className="tnum">≈ {shortDate(o.day)}</b>
                </div>
              ))}
            </div>
          )}
          <p className="rc-note">Estimation sur le vocabulaire seulement (moyenne des 14 derniers jours).</p>
        </section>

        {showVs && (
          <section className="rc-card">
            <span className="rc-kicker" style={{ color: '#ffd84d' }}>D'où tu viens</span>
            <h2>Cette semaine vs ta 1re semaine</h2>
            <div className="rc-vs"><span>Bonnes réponses</span><span><i>{r.accFirst} %</i> → <b>{r.accNow ?? '—'} %</b></span></div>
            <div className="rc-vs"><span>Temps par jour</span><span><i>{r.minsPerDayFirst} min</i> → <b>{r.minsPerDayNow} min</b></span></div>
            <div className="rc-vs"><span>Nouveaux mots / semaine</span><span><i>+{r.wordsWeekFirst}</i> → <b>+{r.wordsWeekNow}</b></span></div>
          </section>
        )}

        {missed.length > 0 && (
          <section className="rc-card">
            <span className="rc-kicker" style={{ color: '#ff9f43' }}>À revoir</span>
            <h2>{missed.length} mot{missed.length > 1 ? 's' : ''} t'{missed.length > 1 ? 'ont' : 'a'} résisté</h2>
            <div className="rc-chips">{missed.slice(0, 12).map((it) => <span key={it!.id} className="jp">{it!.jp}</span>)}</div>
          </section>
        )}

        <p className="rc-note" style={{ textAlign: 'center' }}>
          {deferred > 0 ? `${deferred} révision${deferred > 1 ? 's' : ''} reportée${deferred > 1 ? 's' : ''} à demain` : ''}
          {deferred > 0 && s.later.length > 0 ? ' · ' : ''}
          {s.later.length > 0 ? `${s.later.length} carte${s.later.length > 1 ? 's' : ''} gardée${s.later.length > 1 ? 's' : ''} pour la prochaine séance` : ''}
        </p>
        <div className="rc-btns">
          <button className="rc-main" onClick={onEnd}>Terminer</button>
          {missed.length > 0 && <button className="rc-ghost" onClick={onRetry}>Revoir {missed.length > 1 ? `les ${missed.length} mots` : 'ce mot'}</button>}
          {deferred > 0 && <button className="rc-ghost" onClick={onMoreReviews}>Encore 10 révisions</button>}
          <button className="rc-ghost" onClick={onMoreCards}>{deferred > 0 ? 'Découvrir 10 nouvelles cartes' : 'Encore 10 cartes'}</button>
        </div>
      </div>
    </motion.div>
  )
}
