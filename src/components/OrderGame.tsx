import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { clipReady, speak, stopSpeaking, unlockSpeech } from '../lib/tts'
import { pauseVoiceDownload } from '../lib/voicecache'
import { canRecognize, recognizeJa, type Listening, type RecognizeError } from '../lib/mic'
import { clipOf, drawOrders, grade, ORDER_N, ORDER_XP, orderEntries, reading, skills, THANKS, tipOf, UNITS, WELCOME, type Mark, type Order, type Unit } from '../lib/order'
import { BayBackdrop } from './Bay'
import { Tray } from './Tray'
import { useScrollLock } from './ui'

type Phase = 'start' | 'load' | 'ask' | 'listen' | 'told' | 'end'
const Check = ({ label }: { label: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
const WHY: Partial<Record<RecognizeError, string>> = {
  'no-speech': 'Je n\'ai rien entendu. Touche, puis parle tout de suite.',
  'not-allowed': 'Kioku n\'a pas accès au micro. Commande à voix haute, puis vérifie toi-même.',
  network: 'Sans réseau, le téléphone ne comprend pas ta voix. Commande à voix haute, puis vérifie toi-même.',
}
const NO_EAR = 'Le téléphone ne peut pas t\'écouter ici. Commande à voix haute, puis vérifie toi-même.'

/** v1.65 — « La commande » : tu vois un plateau, tu commandes à voix haute, le serveur répète avec les bons compteurs. */
export default function OrderGame({ onClose }: { onClose: () => void }) {
  const { state, recordGame } = useStore()
  const [phase, setPhase] = useState<Phase>('start')
  const [note, setNote] = useState('')
  const [list, setList] = useState<Order[]>([])
  /** les vraies commandes ; après, celles qui reviennent */
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  /** null : le téléphone n'a pas écouté, il juge lui-même */
  const [marks, setMarks] = useState<Mark[] | null>(null)
  const [answers, setAnswers] = useState<Array<{ c: Unit; ok: boolean }>>([])
  const [good, setGood] = useState(0)
  /** le micro ne marche pas : il parle quand même, puis se corrige */
  const [alone, setAlone] = useState(!canRecognize())
  const turn = useRef(0)
  const begun = useRef(0)
  const ear = useRef<Listening | null>(null)
  useScrollLock(true)

  const say = async (texts: string[], slow = false) => {
    const t = ++turn.current
    for (const x of texts) { if (t !== turn.current) return; await speak(x, slow ? 0.7 : undefined) }
  }
  const begin = async () => {
    unlockSpeech()
    const t = ++turn.current
    setPhase('load')
    const orders = drawOrders(skills(state.ach))
    // seulement des commandes dont le son est là
    const y = await Promise.all(orders.map(async (o) => (await Promise.all(o.map((l) => clipReady(clipOf(l))))).every(Boolean)))
    if (t !== turn.current) return
    const os = orders.filter((_, i) => y[i])
    if (os.length < 4) { setNote('Les voix ne sont pas encore sur ton téléphone. Réessaie avec du réseau.'); setPhase('start'); return }
    setNote(''); setList(os); setCount(os.length); setAnswers([]); setGood(0); setAt(0)
    begun.current = Date.now()
    setPhase('ask')
    void say([WELCOME])
  }

  const q = list[at]
  // une commande ratée revient une fois à la fin, sans compter dans le score
  const again = at >= count
  const score = (m: Mark[]) => {
    const all = m.every((x) => x.ok)
    if (!again) { setAnswers((a) => [...a, ...q.map((l, i) => ({ c: l.d.c, ok: m[i].ok }))]); if (all) setGood((g) => g + 1) }
    if (!all && !again) setList((l) => [...l, q])
  }
  const tell = (m: Mark[] | null) => {
    if (m) score(m)
    setMarks(m)
    setNote('')
    setPhase('told')
    void say([...q.map(clipOf), THANKS])
  }
  const listen = async () => {
    ++turn.current
    stopSpeaking()
    setNote('')
    const l = recognizeJa()
    const t = turn.current
    ear.current = l
    setPhase('listen')
    try {
      const alts = await l.result
      if (t === turn.current) tell(grade(q, alts))
    } catch (e) {
      if (t !== turn.current) return
      const code = e as RecognizeError
      setNote(code === 'aborted' ? '' : WHY[code] ?? NO_EAR)
      if (code !== 'no-speech' && code !== 'aborted') setAlone(true)
      setPhase('ask')
    } finally { if (ear.current === l) ear.current = null }
  }
  const next = () => {
    ++turn.current
    stopSpeaking()
    if (at + 1 < list.length) { setAt(at + 1); setPhase('ask'); return }
    recordGame(orderEntries(answers, Date.now()), ORDER_XP * answers.filter((a) => a.ok).length, (Date.now() - begun.current) / 1000)
    setPhase('end')
  }
  // il s'est corrigé lui-même : la note arrive avec le bouton (la liste peut s'allonger juste avant de passer à la suite)
  const judge = (ok: boolean) => { const m = q.map(() => ({ ok })); score(m); setMarks(m) }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    pauseVoiceDownload(true)
    return () => { window.removeEventListener('keydown', h); turn.current = -1e9; ear.current?.abort(); stopSpeaking(); pauseVoiceDownload(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const skill = skills(state.ach)
  const all = marks?.every((m) => m.ok)
  const asking = phase === 'ask' || phase === 'listen'

  return createPortal(
    <div className="till sp co" role="dialog" aria-modal="true" aria-label="La commande">
      <BayBackdrop />
      <header className="till-top">
        <div>
          <h2>{phase === 'end' ? `${good} sur ${count}` : 'La commande'}</h2>
          <p>{phase === 'end' ? (good >= count * 0.8 ? 'Le serveur a tout compris !' : 'Ça vient, commande après commande.') : asking || phase === 'told' ? (again ? 'On réessaie celle-ci' : `${at + 1} sur ${count}`) : 'Regarde le plateau, puis commande'}</p>
        </div>
        <button className="till-x" onClick={onClose} aria-label="Fermer">✕</button>
      </header>

      {(phase === 'start' || phase === 'load' || phase === 'end') && (
        <div className="sp-list">
          <h3>Au Japon, on ne compte pas tout pareil</h3>
          <ul>
            {UNITS.map((u) => (
              <li key={u.id}>
                <span><i>{u.what}</i><b className="jp" lang="ja">{u.ex}</b></span>
                {skill[u.id] === 'known' && <Check label="acquis" />}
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

      {(asking || phase === 'told') && q && <div className="co-top"><Tray order={q} /></div>}

      {asking && q && (
        <div className="co-ask">
          <p role="status">{note || (phase === 'listen' ? 'Je t\'écoute…' : alone && !at ? NO_EAR : q.length > 1 ? 'Demande tout ça au serveur' : 'Demande-le au serveur')}</p>
          {alone ? (
            <button className="till-go" onClick={() => tell(null)}>C'est dit, je vérifie</button>
          ) : (
            <>
              <button className={'co-mic' + (phase === 'listen' ? ' on' : '')} onClick={() => { if (phase === 'listen') ear.current?.stop(); else void listen() }} aria-label={phase === 'listen' ? 'J\'ai fini' : 'Parler'}>
                {phase === 'listen' ? <i /> : <svg width="32" height="38" viewBox="0 0 30 36" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><rect x="9" y="2" width="12" height="20" rx="6" fill="currentColor" /><path d="M3 16a12 12 0 0 0 24 0M15 28v6" /></svg>}
              </button>
              <button className="co-skip" disabled={phase === 'listen'} onClick={() => tell(q.map(() => ({ ok: false })))}>{phase === 'listen' ? 'Touche quand tu as fini' : 'Je ne sais pas'}</button>
            </>
          )}
        </div>
      )}

      {phase === 'told' && q && (
        <>
          <div className="co-told">
            <p role="status">{!marks ? 'Le serveur répète. C\'était pareil ?' : all ? 'Oui, le serveur a compris' : 'Écoute le serveur'}</p>
            <div>
              {q.map((l, i) => (
                <button key={l.d.id} onClick={() => void say([clipOf(l)], true)}>
                  <b className="jp" lang="ja">{l.d.kana} <em>{reading(l.n, l.d.c)}</em></b>
                  {marks?.[i].ok && <Check label="juste" />}
                  <small>{marks?.[i].said && <span>Tu as dit <i className="jp" lang="ja">{marks[i].said}</i></span>}{tipOf(l)}</small>
                </button>
              ))}
            </div>
          </div>
          {marks ? (
            <div className="sp-foot"><button className="till-go" onClick={next}>{at + 1 < list.length ? 'Commande suivante' : 'Terminer'}</button></div>
          ) : (
            <div className="sp-foot co-two"><button className="till-go soft" onClick={() => judge(false)}>Pas encore</button><button className="till-go" onClick={() => judge(true)}>Pareil</button></div>
          )}
        </>
      )}
    </div>,
    document.body,
  )
}
