// v1.46 — 会話 en voiture : rien à lire, rien à toucher. Une sphère, un mot, et tout le reste à la voix.
import { useEffect, useRef } from 'react'
import { offlineDrill, speakTime } from '../lib/kaiwa/car'
import { CarEar } from '../lib/kaiwa/carear'
import { hearAnswer, keepTake } from '../lib/kaiwa/trip'
import { drillCards } from '../lib/kaiwa/cardrill'
import type { DrillCard } from '../lib/kaiwa/car'
import type { KaiwaSession, Snapshot } from '../lib/kaiwa/session'
import { speak, speakFr, stopSpeaking } from '../lib/tts'
import { Icon } from './ui'

/** Une coupure plus courte que ça passe inaperçue : la révision ne démarre pas pour rien. */
export const DRILL_AFTER = 5000

export function carState(s: Pick<Snapshot, 'status' | 'offline' | 'paused' | 'explaining'> & { hearing?: boolean }): { title: string; sub?: string } {
  if (s.offline) return { title: 'Pas de réseau', sub: 'Parle, Sora corrigera après' }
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

  const atStart = !snap.lines.length

  // v1.63 : sans réseau, il dit les phrases et Kioku garde sa voix ; avant, il parlait dans le vide
  // sans réseau : on révise avec les voix du téléphone, jusqu'au retour de Sora
  useEffect(() => {
    if (!snap.offline) return
    let on = true
    void (async () => {
      const ear = new CarEar()
      const mic = (cb: ((pcm: ArrayBuffer) => void) | null) => { if (session) session.offlineMic = cb }
      // le bruit de la route s'apprend pendant l'attente, sans aucune voix
      mic((pcm) => { ear.learn(pcm) })
      await sleep(atStart ? 1500 : DRILL_AFTER)
      if (!on) return
      mic(null)
      await speakFr(atStart ? 'Pas de réseau. On commence sans Sora. Dis chaque phrase en japonais, après le petit son.' : 'Plus de réseau. Dis chaque phrase en japonais, après le petit son. Sora te corrigera.')
      const answer = async (c: DrillCard) => {
        await sleep(400) // l'écho de la voix, et le retard du Bluetooth
        if (!on || !session) return
        session.ding()
        await sleep(300)
        const said = await hearAnswer(ear, { mic, on: () => on }, speakTime(c.kana) + 2000)
        if (said && (await keepTake(c, said))) session.noteTake()
      }
      while (on) await offlineDrill(drillCards(sceneId), { fr: (t) => speakFr(t), ja: (t) => speak(t), wait: sleep, answer, on: () => on })
    })()
    return () => { on = false; if (session) session.offlineMic = null; stopSpeaking() }
  }, [snap.offline, sceneId, session]) // eslint-disable-line react-hooks/exhaustive-deps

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
