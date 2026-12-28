import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { clipReady, speak, stopSpeaking, unlockSpeech } from '../lib/tts'
import { pauseVoiceDownload } from '../lib/voicecache'
import { choicesOf, drawSpoken, ears, FORMS, SPOKEN_N, SPOKEN_XP, spokenEntries, textOf, type FormId, type Parts, type SpokenQ } from '../lib/spoken'
import { BayBackdrop } from './Bay'
import { useScrollLock } from './ui'

type Phase = 'start' | 'load' | 'ask' | 'told' | 'end'
const Kana = ({ p }: { p: Parts }) => <span className="jp sp-kana" lang="ja">{p[0]}<em>{p[1]}</em>{p[2]}</span>

/** v1.64 — « Le vrai parlé » : tu entends la version de la rue, tu retrouves le sens. */
export default function Spoken({ onClose }: { onClose: () => void }) {
  const { state, recordGame } = useStore()
  const [phase, setPhase] = useState<Phase>('start')
  const [note, setNote] = useState('')
  const [list, setList] = useState<SpokenQ[]>([])
  /** les vraies questions ; après, celles qui reviennent */
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  const [opts, setOpts] = useState<ReturnType<typeof choicesOf>>([])
  const [ok, setOk] = useState(false)
  const [talking, setTalking] = useState(false)
  const [heard, setHeard] = useState(0)
  const [answers, setAnswers] = useState<Array<{ f: FormId; ok: boolean }>>([])
  const turn = useRef(0)
  const begun = useRef(0)
  useScrollLock(true)

  const say = async (p: Parts, slow = false) => {
    const t = ++turn.current
    setTalking(true)
    await speak(textOf(p), slow ? 0.7 : undefined)
    if (t === turn.current) setTalking(false)
  }
  const ask = (q: SpokenQ, i: number) => { setAt(i); setOpts(choicesOf(q)); setHeard(1); setPhase('ask'); void say(q.street) }

  const begin = async () => {
    unlockSpeech()
    const t = ++turn.current
    setPhase('load')
    // seulement des phrases dont le son est là : sans réseau, celles déjà sur le téléphone
    const pool = drawSpoken(ears(state.ach))
    const ready = async (l: SpokenQ[]) => { const y = await Promise.all(l.map((q) => clipReady(textOf(q.street)))); return l.filter((_, i) => y[i]) }
    let qs = await ready(pool.slice(0, SPOKEN_N))
    if (qs.length < SPOKEN_N) qs = [...qs, ...await ready(pool.slice(SPOKEN_N))].slice(0, SPOKEN_N)
    if (t !== turn.current) return
    if (qs.length < 4) { setNote('Les voix ne sont pas encore sur ton téléphone. Réessaie avec du réseau.'); setPhase('start'); return }
    setNote(''); setList(qs); setCount(qs.length); setAnswers([])
    begun.current = Date.now()
    ask(qs[0], 0)
  }

  const q = list[at]
  // une question ratée revient une fois à la fin, sans compter dans le score
  const again = at >= count
  const choose = (good: boolean) => {
    if (phase !== 'ask' || !q) return
    if (!again) setAnswers((a) => [...a, { f: q.f, ok: good }])
    if (!good && !again) setList((l) => [...l, q])
    setOk(good)
    setPhase('told')
    void say(q.street)
  }
  const next = () => {
    if (at + 1 < list.length) return ask(list[at + 1], at + 1)
    ++turn.current
    stopSpeaking()
    recordGame(spokenEntries(answers, Date.now()), SPOKEN_XP * answers.filter((a) => a.ok).length, (Date.now() - begun.current) / 1000)
    setPhase('end')
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    pauseVoiceDownload(true)
    return () => { window.removeEventListener('keydown', h); turn.current = -1e9; stopSpeaking(); pauseVoiceDownload(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const good = answers.filter((a) => a.ok).length
  const ear = ears(state.ach)
  const known = FORMS.filter((f) => ear[f.id] === 'known').length
  const form = q && FORMS.find((f) => f.id === q.f)!

  return createPortal(
    <div className="till sp" role="dialog" aria-modal="true" aria-label="Le vrai parlé">
      <BayBackdrop />
      <header className="till-top">
        <div>
          <h2>{phase === 'end' ? `${good} sur ${answers.length}` : 'Le vrai parlé'}</h2>
          <p>{phase === 'end' ? (good >= answers.length * 0.8 ? 'Tu les comprends !' : 'Ton oreille se fait.') : phase === 'ask' || phase === 'told' ? (again ? 'On réessaie celle-ci' : `${at + 1} sur ${count}`) : 'Écoute comme dans la rue'}</p>
        </div>
        <button className="till-x" onClick={onClose} aria-label="Fermer">✕</button>
      </header>

      {(phase === 'start' || phase === 'load' || phase === 'end') && (
        <div className="sp-list">
          <h3>{known ? `${known} forme${known > 1 ? 's' : ''} sur ${FORMS.length} bien entendue${known > 1 ? 's' : ''}` : 'Ce que la rue raccourcit'}</h3>
          <ul>
            {FORMS.map((f) => (
              <li key={f.id}>
                <span className="jp" lang="ja"><i>{f.book}</i><b>{f.street}</b></span>
                {ear[f.id] === 'known' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="bien entendue"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </li>
            ))}
          </ul>
          {note && <p className="till-note" role="alert">{note}</p>}
          <div className={phase === 'end' ? 'till-after' : 'sp-foot'}>
            {phase === 'end' && <button className="till-go soft" onClick={onClose}>Terminer</button>}
            <button className="till-go" disabled={phase === 'load'} onClick={() => void begin()}>{phase === 'load' ? 'Je prépare les voix…' : phase === 'end' ? 'Encore' : 'Commencer'}</button>
          </div>
        </div>
      )}

      {phase === 'ask' && q && (
        <>
          <div className="till-mid">
            <button className="till-hear" disabled={talking} onClick={() => { setHeard(heard + 1); void say(q.street, heard > 1) }}>{talking ? 'Écoute…' : heard > 1 ? 'Plus lentement' : 'Réécouter'}</button>
          </div>
          <div className="sp-ask">
            <h3>Qu'est-ce que tu as entendu ?</h3>
            {opts.map((o) => <button key={o.fr} onClick={() => choose(o.ok)}><b>{o.fr}</b><small className="jp" lang="ja">{o.kana}</small></button>)}
          </div>
        </>
      )}

      {phase === 'told' && q && form && (
        <>
          <div className="sp-told">
            <p role="status">{ok ? 'Oui, c\'est ça' : 'Pas tout à fait'}</p>
            <b>{q.fr}</b>
            <button onClick={() => void say(q.book)}><small>Dans les livres</small><Kana p={q.book} /></button>
            <button onClick={() => void say(q.street)}><small>Dans la rue</small><Kana p={q.street} /></button>
          </div>
          <div className="sp-foot">
            <p className="sp-tip"><b className="jp" lang="ja">{form.book} → {form.street}</b>{form.tip}</p>
            <button className="till-go" onClick={next}>{at + 1 < list.length ? 'Suivant' : 'Terminer'}</button>
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}
