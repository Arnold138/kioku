import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { computeProgress } from '../lib/state'
import { dayKey, dayNumber } from '../lib/scheduler'
import type { Item } from '../lib/deck'
import { fmtHours as hours } from '../lib/jtime'
import { shortDate, buildRecap } from '../lib/recap'
import { dayBilan, daySum, HORIZON, mergeTalks, sinceStart, speakForecast, usualMinutes, wordForecast, type DaySum, type WordForecast } from '../lib/bilan'
import { ImmersionSheet } from './Immersion'
import { loadTalks, refreshTalks, type TalkDigest } from '../lib/talks'
import { loadLocal, loadMemory } from '../lib/kaiwa/memory'
import { chosenJlpt } from '../lib/kaiwa/level'
import { lastJlpt } from '../lib/kaiwa/estimate'
import { ProfilCard, DayInfo } from './Profil'
import { acquired, missing, nextForm, oralLevel, type OralLevel } from '../lib/kaiwa/oralLevel'

const SRC = [
  { k: 'sora', label: 'Sora' },
  { k: 'cards', label: 'Cartes et écoute' },
  { k: 'other', label: 'Immersion' },
] as const

// « 17 min » ne se coupe jamais en fin de ligne
const fmtHours = (min: number) => hours(min).replace(/ /g, '\u00a0')
/** Une prévision au mot près ferait croire à une précision qu'elle n'a pas. */
const about = (n: number) => (Math.round(n / 10) * 10).toLocaleString('fr-FR')
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`
const dayDate = (dn: number) => new Date(dn * 86_400_000 + 43_200_000)
const dayName = (dn: number, today: number) =>
  dn === today ? "Aujourd'hui" : dn === today - 1 ? 'Hier' : dayDate(dn).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^./, (c) => c.toUpperCase())

/** Les 7 derniers jours : toucher un jour montre son bilan. */
function Week({ days, dn, today, onPick }: { days: DaySum[]; dn: number; today: number; onPick: (dn: number) => void }) {
  const max = Math.max(20, ...days.map((d) => d.total))
  return (
    <div className="bl-week">
      {days.map((d) => (
        <button key={d.dn} className={'bl-day' + (d.dn === dn ? ' on' : '')} onClick={() => onPick(d.dn)} aria-pressed={d.dn === dn} aria-label={`${dayName(d.dn, today)} : ${fmtHours(d.total)}`}>
          <span className="bl-col">
            {[...SRC].reverse().map(({ k }) => d[k] > 0 && <i key={k} className={'bl-' + k} style={{ height: Math.max(3, (d[k] / max) * 64) }} />)}
            {d.total === 0 && <i className="bl-none" />}
          </span>
          <small>{dayDate(d.dn).toLocaleDateString('fr-FR', { weekday: 'narrow', timeZone: 'UTC' })}</small>
        </button>
      ))}
    </div>
  )
}

/** Des mots à lire d'un coup d'œil ; le reste s'ouvre en touchant. */
function Words({ title, n, items, plain, max = 6 }: { title: string; n: number; items: Item[]; plain?: boolean; max?: number }) {
  const [all, setAll] = useState(false)
  if (!n) return null
  const list = all ? items : items.slice(0, max)
  return (
    <div className="bl-words">
      <div className="bl-h"><b>{title}</b><span className="muted tnum">{n}</span></div>
      {list.length > 0 && (
        <div className={plain ? 'bl-said' : 'bl-chips'}>
          {list.map((it) => <span key={it.id}><b className="jp" lang="ja">{it.jp}</b>{!plain && <small>{it.kind === 'word' ? it.fr.split(/[,;(]/)[0].trim() : it.fr}</small>}</span>)}
          {items.length > max && <button className="bl-more" onClick={() => setAll(!all)}>{all ? 'Réduire' : `+ ${items.length - max}`}</button>}
        </div>
      )}
    </div>
  )
}

/** Mots retenus : le passé (trait plein), puis la prévision et sa fourchette. */
function Curve({ past, f, today }: { past: Array<{ end: number; known: number }>; f: WordForecast; today: number }) {
  const W = 320, H = 132, B = 20
  const goal = f.lever
  const x0 = past[0]?.end ?? today - 7
  const x1 = today + HORIZON
  const lo = Math.min(f.low, past[0]?.known ?? f.now) - 20
  const hi = Math.max(f.high, goal?.at ?? 0) + 30
  const X = (d: number) => 2 + ((d - x0) / (x1 - x0)) * (W - 8)
  const Y = (v: number) => 8 + ((hi - v) / (hi - lo)) * (H - B - 12)
  return (
    <svg className="bl-curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mots retenus : ${f.now} aujourd'hui, environ ${about(f.at)} dans 3 mois, entre ${about(f.low)} et ${about(f.high)}`}>
      <line x1="0" x2={W} y1={H - B} y2={H - B} className="bl-axis" />
      <path d={`M${X(today)},${Y(f.now)} L${X(x1)},${Y(f.high)} L${X(x1)},${Y(f.low)} Z`} className="bl-band" />
      {goal && <><line x1="0" x2={W} y1={Y(goal.at)} y2={Y(goal.at)} className="bl-goal" /><text x="0" y={Y(goal.at) - 5}>{goal.label} · {goal.at.toLocaleString('fr-FR')}</text></>}
      <polyline points={past.map((p) => `${X(p.end).toFixed(1)},${Y(p.known).toFixed(1)}`).join(' ')} className="bl-line" />
      <line x1={X(today)} y1={Y(f.now)} x2={X(x1)} y2={Y(f.at)} className="bl-line bl-dash" />
      <circle cx={X(today)} cy={Y(f.now)} r="5" className="bl-dot" />
      <circle cx={X(x1)} cy={Y(f.at)} r="5" className="bl-dot" />
      <text x={X(today)} y={H - 5} textAnchor="middle">Aujourd'hui</text>
      <text x={W} y={H - 5} textAnchor="end">{shortDate(x1)}</text>
    </svg>
  )
}

/** v1.61 : ce qui fera le plus monter le pourcentage. */
function SpeakSub({ l }: { l: OralLevel }) {
  const k = missing(l)
  const form = nextForm(l)
  if (k === 'forms' && form) return <>Le plus utile : tes tournures ({l.forms.filter((x) => x.n > 0).length} sur {l.forms.length} déjà sorties tout seul). Essaie <b className="jp">{form.jp}</b> ({form.fr}).</>
  if (k === 'talks') return <>Le plus utile : de bonnes conversations (15/20), sur des thèmes différents.</>
  if (k === 'said') return <>Le plus utile : dire des mots {l.j} différents avec Sora ({l.said} pour l'instant).</>
  return <>Le plus utile : les mots {l.j}. Tu en connais <b>{l.words.known} sur {l.words.total}</b>.</>
}

/** v1.52 — En haut de Progrès : la journée (et les 6 d'avant), puis où tu en seras dans 3 mois. */
export default function Bilan() {
  const { state, items, byId } = useStore()
  const today = dayNumber(Date.now())
  const [dn, setDn] = useState(today)
  const [mem, setMem] = useState(loadLocal)
  const [digests, setDigests] = useState<TalkDigest[]>([])
  const [read, setRead] = useState(false)
  useEffect(() => {
    let on = true
    void loadMemory().then((m) => on && setMem(m))
    // d'abord ce qui est déjà sur l'appareil, puis les conversations nouvelles
    void loadTalks().then(async (t) => {
      if (on) { setDigests(t); setRead(true) }
      const more = await refreshTalks(items)
      if (on && more) setDigests(more)
    })
    return () => { on = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const talks = useMemo(() => mergeTalks(mem, digests), [mem, digests])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => daySum(state, talks, today - 6 + i)), [state.daily, state.ach, talks, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const b = useMemo(() => dayBilan(state, byId, talks, dn), [state, byId, talks, dn])
  const usual = useMemo(() => usualMinutes(state, talks, today), [state.daily, state.ach, talks, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const known = useMemo(() => computeProgress(state, items).wordsKnownR, [state.cards, items]) // eslint-disable-line react-hooks/exhaustive-deps
  const words = useMemo(() => wordForecast(state, known, today), [state, known, today])
  const past = useMemo(() => buildRecap(state, known, today).weeks.slice(-6), [state, known, today])
  const jlpt = chosenJlpt() ?? lastJlpt(mem)
  const speak = useMemo(() => speakForecast(mem, talks, today, jlpt), [mem, talks, today, jlpt])
  const oral = useMemo(() => oralLevel(state, items, mem.sessions, read ? digests : null, jlpt), [state.cards, items, mem, digests, read, jlpt]) // eslint-disable-line react-hooks/exhaustive-deps
  const since = useMemo(() => sinceStart(state, talks, today), [state.daily, state.ach, talks, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const [imm, setImm] = useState(false)
  const [info, setInfo] = useState(false)

  return (
    <>
      <section className="glass-card bl" aria-label="Bilan du jour">
        <div className="pf-top">
          <span className="caps-label">{dayName(dn, today)}</span>
          <button className="pf-i" onClick={() => setInfo(true)} aria-label={`Tout le détail : ${dayName(dn, today)}`}><i>i</i></button>
        </div>
        <DayInfo open={info} onClose={() => setInfo(false)} name={dayName(dn, today)} dn={dn} b={b} usual={usual} talks={talks} read={read} />
        <div className={'bl-total' + (b.total ? '' : ' none')}>{b.total ? fmtHours(b.total) : dn === today ? 'Pas encore commencé' : 'Jour de repos'}</div>
        {b.total > 0 && dn === today && usual !== null && (
          <p className="bl-sub">{b.total > usual ? <>Plus que d'habitude : ta moyenne est de {fmtHours(usual)}.</> : <>de japonais. Ta moyenne est de {fmtHours(usual)}.</>}</p>
        )}
        {b.total === 0 && dn === today && <p className="bl-sub">Deux minutes de cartes ou un petit appel à Sora suffisent.</p>}

        <div className="bl-src">
          {SRC.filter(({ k }) => b[k] > 0).map(({ k, label }) => (
            <div key={k}>
              <i className={'bl-' + k} aria-hidden="true" />
              <span className="grow">{label}
                <small>{k === 'sora' ? `${plural(b.talks, 'conversation')} · ${plural(b.turns, 'phrase dite', 'phrases dites')}` : k === 'cards' ? (b.answers ? plural(b.answers, 'réponse') : 'Écoute en boucle') : 'Hors de Kioku, ajoutée par toi'}</small>
              </span>
              <b className="tnum">{fmtHours(b[k])}</b>
            </div>
          ))}
        </div>

        <div className="bl-imm">
          <button className="bl-add" onClick={() => setImm(true)}>+ Immersion</button>
          <button className="bl-since" onClick={() => setImm(true)}><small>Depuis le 1er septembre</small><b className="tnum">{fmtHours(since.total)}</b></button>
        </div>
        <ImmersionSheet open={imm} onClose={() => setImm(false)} talks={talks} day={dn} />

        <Week days={days} dn={dn} today={today} onPick={setDn} />

        <Words title="Mots découverts" n={b.words.length} items={b.words} />
        <Words title={b.sentences.length ? 'Phrases découvertes' : 'Cartes découvertes'} n={b.sentences.length || Math.max(0, b.fresh - b.words.length)} items={b.sentences} max={2} />
        <Words title="Retenus" n={b.kept.length} items={b.kept} />
        <Words title="Mots dits à Sora" n={b.said.length} items={b.said} plain max={12} />

        {b.best && (
          <div className="bl-note">
            <b className="tnum">{b.best.n}<small>/20</small></b>
            <p>Ta meilleure note avec Sora.{b.work && <> <span>À travailler : {b.work}</span></>}</p>
          </div>
        )}
      </section>

      <ProfilCard talks={talks} digests={read ? digests : null} mem={mem} today={today} />

      {(words || (oral && speak)) && (
        <section className="glass-card bl" aria-label="Dans 3 mois">
          <span className="caps-label">Dans 3 mois, si tu continues comme ça</span>
          {words && (
            <div className="bl-fc">
              <div className="bl-h"><span>Vocabulaire</span></div>
              <div className="bl-big">≈ {about(words.at)} mots <em>{words.level.label}</em></div>
              <p className="bl-sub">
                {words.now.toLocaleString('fr-FR')} aujourd'hui, {words.perWeek >= 0.5 ? <>+{Math.round(words.perWeek)} par semaine en ce moment</> : <>stable en ce moment</>}. Entre {about(words.low)} et {about(words.high)} selon tes semaines.
              </p>
              <Curve past={past} f={words} today={today} />
              {words.lever && (
                <p className="bl-lever">
                  {words.dry >= 3 && <>Aucun mot nouveau depuis {words.dry} jours. </>}
                  Avec <b>{plural(words.lever.perDay, 'nouveau mot', 'nouveaux mots')} par jour</b>, tu serais à <b>{words.lever.label}</b>.
                </p>
              )}
            </div>
          )}
          {oral && speak && (
            <div className="bl-fc">
              <div className="bl-h"><span>Parler</span></div>
              <div className="bl-big">{oral.j} {acquired(oral) ? 'acquis' : 'en cours'} · {oral.pct} %</div>
              <p className="bl-sub"><SpeakSub l={oral} />{speak.hours > 0 && <> À ce rythme, <b>{speak.hours} h</b> de plus avec Sora.</>}</p>
              <div className="bar thin" role="img" aria-label={`Niveau ${oral.j} à l'oral : ${oral.pct} %`}><i style={{ width: `${oral.pct}%` }} /></div>
            </div>
          )}
          <p className="bl-foot">Calculé sur ce que tu as vraiment fait ces 4 dernières semaines, oublis compris. Ce n'est pas une note au JLPT, qui teste aussi la grammaire, les kanji et l'écoute.</p>
        </section>
      )}
    </>
  )
}
