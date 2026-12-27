import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { canSpeak, speak, unlockSpeech } from '../lib/tts'
import { asCard, canRead, knowOf, lookup, readPhoto, shrink, type LookLine, type LookWord } from '../lib/look'
import { KaiwaError } from '../lib/kaiwa/api'
import { useScrollLock } from './ui'

type Step = { at: 'start' } | { at: 'wait'; url: string } | { at: 'done'; url: string; lines: LookLine[] } | { at: 'error'; text: string; data?: string; url?: string }

const why = (e: unknown) => {
  if (e instanceof KaiwaError && e.kind === 'login') return 'Connecte-toi à ton compte Kioku (Réglages, Synchronisation) pour lire une photo.'
  if (e instanceof KaiwaError && e.kind === 'network') return 'Il faut du réseau pour lire une photo. Réessaie quand tu en as.'
  return e instanceof KaiwaError ? e.message : 'Cette photo ne s\'ouvre pas. Essaie avec une autre.'
}

/** v1.59 — « Regarde » : la photo, les lignes que tu sais déjà lire en jaune, et les nouveaux mots à garder. */
export default function Look({ onClose }: { onClose: () => void }) {
  const { state, items, addCustom } = useStore()
  const [step, setStep] = useState<Step>({ at: 'start' })
  const [open, setOpen] = useState<number | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const turn = useRef(0)
  useScrollLock(true)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => { turn.current = -1; window.removeEventListener('keydown', esc) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const read = async (url: string, data: string) => {
    const t = ++turn.current
    setOpen(null)
    setStep({ at: 'wait', url })
    try {
      const lines = await readPhoto(data)
      if (t !== turn.current) return
      setStep(lines.length ? { at: 'done', url, lines } : { at: 'error', text: 'Je ne vois pas de japonais sur cette photo. Rapproche-toi, avec plus de lumière.', url })
    } catch (e) { if (t === turn.current) setStep({ at: 'error', text: why(e), data, url }) }
  }
  const onFile = async (f?: File) => {
    if (!f) return
    try { const p = await shrink(f); await read(p.url, p.data) } catch (e) { setStep({ at: 'error', text: why(e) }) }
  }
  const camera = () => { unlockSpeech(); pick.current?.click() }

  const find = useMemo(() => lookup(items), [items])
  const know = (w: LookWord) => knowOf(w, find, state.cards)
  const lines = step.at === 'done' ? step.lines : []
  const can = lines.map((l) => canRead(l, know))
  const total = can.filter((c) => c !== null).length
  const mine = can.filter((c) => c === true).length
  const tap = (i: number) => { setOpen(i); if (canSpeak()) void speak(lines[i].kana || lines[i].jp) }
  const line = open === null ? null : lines[open]

  return createPortal(
    <div className="look" role="dialog" aria-modal="true" aria-label="Regarde">
      <header className="look-top">
        <div><h2>Regarde</h2>{step.at === 'start' && <p>Un menu, un panneau, une page</p>}</div>
        <button className="look-x" onClick={onClose} aria-label="Fermer">✕</button>
      </header>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void onFile(f) }} />

      <div className="look-body">
        {step.at === 'start' && (
          <div className="look-start">
            <svg width="84" height="84" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M8 9.5h8M8 12.5h8M8 15.5h5" /></svg>
            <p>Ce que tu sais déjà lire s'allume en jaune. Le reste devient des mots à apprendre.</p>
            <small>La photo est envoyée à Google pour être lue. Kioku ne la garde pas. Évite les papiers personnels.</small>
          </div>
        )}
        {'url' in step && step.url && (
          <div className={'look-photo' + (step.at === 'wait' ? ' wait' : '')}>
            <img src={step.url} alt="Ta photo" />
            {lines.map((l, i) => l.box && (
              <button key={i} className={'look-box' + (can[i] ? ' yes' : '') + (open === i ? ' on' : '')} onClick={() => tap(i)} aria-label={l.jp}
                style={{ top: `${l.box.top}%`, left: `${l.box.left}%`, width: `${l.box.width}%`, height: `${l.box.height}%` }} />
            ))}
          </div>
        )}
        {step.at === 'wait' && <p className="look-msg" role="status">Je lis ta photo…</p>}
        {step.at === 'error' && <p className="look-msg" role="alert">{step.text}</p>}
        {step.at === 'done' && (
          <div className="look-lines">
            {lines.map((l, i) => (
              <button key={i} className={(can[i] ? 'yes' : '') + (open === i ? ' on' : '')} onClick={() => tap(i)}>
                <b className="jp" lang="ja">{l.jp}</b>{can[i] !== false && <small>{l.fr}</small>}
              </button>
            ))}
          </div>
        )}
      </div>

      <footer className="look-foot">
        {line ? (
          <div className="look-card">
            <div className="look-head">
              <div className="grow"><b className="jp" lang="ja">{line.jp}</b>{line.kana !== line.jp && <span className="jp" lang="ja">{line.kana}</span>}<p>{line.fr}</p></div>
              <button onClick={() => setOpen(null)} aria-label="Fermer la ligne">✕</button>
            </div>
            {line.words.filter((w) => know(w) !== 'none').map((w, i) => {
              const k = know(w)
              return (
                <div key={i} className="look-word">
                  <button className="grow" onClick={() => void speak(asCard(w).kana)} aria-label={`Écouter ${w.s}`}><b className="jp" lang="ja">{asCard(w).jp}</b><small><span className="jp" lang="ja">{asCard(w).kana}</span> · {w.fr}</small></button>
                  {k === 'new' ? <button className="look-keep" onClick={() => addCustom(asCard(w))}>Garder</button> : <em className={k}>{k === 'known' ? 'Tu le sais' : 'Dans tes cartes'}</em>}
                </div>
              )
            })}
          </div>
        ) : step.at === 'done' && (
          <div className="look-card"><b className="look-score">{total ? `Tu lis déjà ${mine} ligne${mine > 1 ? 's' : ''} sur ${total}` : 'Voilà ce qui est écrit'}</b><p>Touche une ligne pour l'entendre, ou garder ses mots.</p></div>
        )}
        {!line && step.at !== 'wait' && (
          step.at === 'error' && step.data
            ? <button className="look-go" onClick={() => void read(step.url!, step.data!)}>Réessayer</button>
            : <button className={'look-go' + (step.at === 'done' ? ' soft' : '')} onClick={camera}>{step.at === 'start' ? 'Prendre une photo' : 'Une autre photo'}</button>
        )}
      </footer>
    </div>,
    document.body,
  )
}
