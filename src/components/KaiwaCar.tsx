// v1.46 — 会話 en voiture : rien à lire, rien à toucher. Une sphère, un mot, et tout le reste à la voix.
import { useEffect, useRef } from 'react'
import { offlineDrill } from '../lib/kaiwa/car'
import { drillCards } from '../lib/kaiwa/cardrill'
import type { KaiwaSession, Snapshot } from '../lib/kaiwa/session'
import { speak, speakFr, stopSpeaking } from '../lib/tts'
import { Icon } from './ui'

/** Une coupure plus courte que ça passe inaperçue : la révision ne démarre pas pour rien. */
export const DRILL_AFTER = 5000

export function carState(s: Pick<Snapshot, 'status' | 'offline' | 'paused' | 'explaining'> & { hearing?: boolean }): { title: string; sub?: string } {
  if (s.offline) return { title: 'Pas de réseau', sub: 'On révise en attendant Sora' }
  if (s.paused) return { title: 'En pause', sub: 'Dis « on reprend »' }
  if (s.status === 'connecting') return { title: 'Connexion' }
  if (s.status === 'thinking') return { title: 'Un instant' }
  // v1.46.1 : « À toi » seulement quand le micro est vraiment ouvert
  if (s.status === 'speaking' || s.hearing === false) return { title: 'Sora parle' }
  return { title: 'À toi', sub: s.explaining ? 'Dis « c\'est bon » pour reprendre' : undefined }
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

export function CarLive({ snap, sceneId, session, end, retry }: { snap: Snapshot; sceneId: string; session: KaiwaSession | null; end: () => void; retry: () => void }) {
  const orb = useRef<HTMLDivElement>(null)

  // sans réseau : on révise avec les voix du téléphone, jusqu'au retour de Sora
  useEffect(() => {
    if (!snap.offline) return
    let on = true
    void (async () => {
      await sleep(DRILL_AFTER)
      if (!on) return
      await speakFr('Plus de réseau. On révise en attendant.')
      while (on) await offlineDrill(drillCards(sceneId), { fr: (t) => speakFr(t), ja: (t) => speak(t), wait: sleep, on: () => on })
    })()
    return () => { on = false; stopSpeaking() }
  }, [snap.offline, sceneId])

  // le téléphone sait parfois avant nous que le réseau est parti ou revenu
  useEffect(() => {
    if (!session) return
    const up = () => session.network(true)
    const down = () => session.network(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [session])

  // un problème se dit à voix haute, puisqu'il ne regarde pas l'écran
  const error = snap.status === 'error' ? snap.error : undefined
  useEffect(() => {
    if (error) void speakFr(`La conversation s'est arrêtée. ${error}`)
    return () => { if (error) stopSpeaking() }
  }, [error])

  const soraTalks = snap.status === 'speaking' || (snap.status === 'listening' && !snap.hearing)
  useEffect(() => {
    if (!soraTalks || !session) return
    let raf = 0
    let smooth = 0
    const loop = () => {
      smooth = smooth * 0.7 + session.voiceLevel() * 0.3
      if (orb.current) orb.current.style.transform = `scale(${1 + Math.min(0.18, smooth * 0.5)})`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); if (orb.current) orb.current.style.transform = '' }
  }, [soraTalks, session])

  const st = error ? { title: 'Arrêté', sub: error } : carState(snap)
  const quiet = !!(snap.offline || snap.paused || error)
  return (
    <div className="kw-car">
      <button className="icon-btn kw-car-x" onClick={end} aria-label="Terminer la conversation">{Icon.close()}</button>
      <div ref={orb} className={'kw-orb ' + (snap.offline ? 'offline' : quiet ? 'muted' : soraTalks ? 'speaking' : snap.status)} aria-hidden="true"><span /></div>
      <div className="kw-car-t" aria-live="polite">
        <b>{st.title}</b>
        {st.sub && <small>{st.sub}</small>}
      </div>
      {error && <button className="kw-go" onClick={retry}>{snap.dropped ? 'Reprendre' : 'Réessayer'}</button>}
    </div>
  )
}
