import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { dayKey, dayNumber } from '../lib/scheduler'
import { mergeTalks, sinceStart, type Talk } from '../lib/bilan'
import { loadTalks, type TalkDigest } from '../lib/talks'
import { loadLocal } from '../lib/kaiwa/memory'
import { fmtHours, japaneseTime, JT_BASE_DAYS } from '../lib/jtime'
import { Sheet } from './ui'

const QUICK = [20, 30, 45, 60]
const STEP = 10
const START = '2026-09-01'
const shortDay = (t: number) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })

/**
 * v1.58 — Ajouter l'immersion faite hors de Kioku (série, musique, cours, vrai échange), de la durée qu'il veut,
 * aujourd'hui ou un jour passé ; et le total d'heures de japonais depuis le 1er septembre.
 */
export function ImmersionSheet({ open, onClose, talks, day }: { open: boolean; onClose: () => void; talks: Talk[]; day?: number }) {
  const state = useStore((s) => s.state)
  const add = useStore((s) => s.addImmersion)
  const remove = useStore((s) => s.removeJpTime)
  const today = dayNumber(Date.now())
  const [min, setMin] = useState(30)
  const [date, setDate] = useState('')
  const [done, setDone] = useState(false)
  const [all, setAll] = useState(false)
  useEffect(() => { if (open) { setDate(dayKey(day ?? today)); setDone(false); setAll(false) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const sum = useMemo(() => sinceStart(state, talks, today), [state.daily, state.ach, talks, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const entries = useMemo(() => japaneseTime(state.ach).entries, [state.ach])
  const valid = /^\d{4}-\d\d-\d\d$/.test(date) && date >= START && date <= dayKey(today)
  const save = () => {
    // un jour passé : rangé à midi, heure de l'appareil
    add(min, date === dayKey(today) ? Date.now() : new Date(`${date}T12:00:00`).getTime())
    setDone(true)
    window.setTimeout(() => setDone(false), 1600)
  }
  const list = all ? entries : entries.slice(0, 3)
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="stack">
        <div>
          <h2 style={{ margin: 0, fontSize: 24 }}>Ajouter de l'immersion</h2>
          <p className="muted small" style={{ margin: '4px 0 0' }}>Série, musique, cours, vrai échange : ce que tu fais hors de Kioku.</p>
        </div>
        <div className="imm-dial">
          <button onClick={() => setMin((m) => Math.max(STEP, m - STEP))} aria-label={`${STEP} minutes de moins`}>−</button>
          <b className="tnum" aria-live="polite">{fmtHours(min)}</b>
          <button onClick={() => setMin((m) => Math.min(600, m + STEP))} aria-label={`${STEP} minutes de plus`}>+</button>
        </div>
        <div className="imm-quick">
          {QUICK.map((m) => <button key={m} className={m === min ? 'on' : ''} aria-pressed={m === min} onClick={() => setMin(m)}>{fmtHours(m)}</button>)}
        </div>
        <label className="imm-date"><span className="grow">Quel jour</span><input type="date" value={date} min={START} max={dayKey(today)} onChange={(e) => setDate(e.target.value)} /></label>
        <button className="btn" disabled={!valid} onClick={save}>{done ? 'Ajouté ✓' : `Ajouter ${fmtHours(min)}`}</button>

        <div className="imm-sum">
          <div className="imm-top"><span className="grow">Depuis le 1er septembre</span><b className="tnum">{fmtHours(sum.total)}</b></div>
          <div><span className="grow">Jusqu'au 9 décembre<small>Estimé : {JT_BASE_DAYS} jours de 45 min</small></span><b className="tnum">{fmtHours(sum.base)}</b></div>
          <div><span className="grow">Dans Kioku depuis<small>Sora, cartes et écoute, mesuré</small></span><b className="tnum">{fmtHours(sum.app)}</b></div>
          {sum.sessions > 0 && <div><span className="grow">Séances ajoutées avant<small>Sans le temps déjà compté dans Kioku</small></span><b className="tnum">{fmtHours(sum.sessions)}</b></div>}
          <div><span className="grow">Immersion</span><b className="tnum">{fmtHours(sum.immersion)}</b></div>
        </div>

        {entries.length > 0 && (
          <div className="imm-list">
            <span className="caps-label">Tes ajouts</span>
            {list.map((e) => (
              <div key={e.t}><span className="grow">{shortDay(e.t)}</span><b className="tnum">{fmtHours(e.min)}</b>
                <button onClick={() => remove(e.t)} aria-label={`Retirer ${fmtHours(e.min)} du ${shortDay(e.t)}`}>Retirer</button></div>
            ))}
            {entries.length > 3 && <button className="bl-more" onClick={() => setAll(!all)}>{all ? 'Réduire' : `Voir les ${entries.length}`}</button>}
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** Réglages → Mon japonais : le même total, qui ouvre la même feuille. */
export default function JapaneseTimeRow() {
  const state = useStore((s) => s.state)
  const [open, setOpen] = useState(false)
  const [digests, setDigests] = useState<TalkDigest[]>([])
  useEffect(() => { let on = true; void loadTalks().then((t) => on && setDigests(t)); return () => { on = false } }, [])
  const talks = useMemo(() => mergeTalks(loadLocal(), digests), [digests])
  const total = useMemo(() => sinceStart(state, talks, dayNumber(Date.now())).total, [state.daily, state.ach, talks]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="list">
      <button className="list-row tap" onClick={() => setOpen(true)}>
        <span className="grow">
          <div style={{ fontWeight: 600 }}>Temps total de japonais</div>
          <div className="muted small">Depuis le 1er septembre, immersion comprise</div>
        </span>
        <span className="jt-total tnum">{fmtHours(total)}</span>
        <span className="muted" aria-hidden="true">›</span>
      </button>
      <ImmersionSheet open={open} onClose={() => setOpen(false)} talks={talks} />
    </div>
  )
}
