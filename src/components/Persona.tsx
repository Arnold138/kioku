import { memo, useEffect, useRef, useState } from 'react'
import { drawScene, type Place } from './personaArt'
import { ERRAND_GAP, ERRAND_MS, errandOf, mouthOf, type Errand } from '../lib/kaiwa/persona'

/** Le dessin ne change jamais pendant l'appel : React ne le refait pas. */
const Drawing = memo(function Drawing({ place, tag }: { place: Place; tag?: string }) {
  return <div className="ps-in" dangerouslySetInnerHTML={{ __html: drawScene(place, tag) }} />
})
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export interface PersonaProps {
  place: Place
  tag?: string
  status: string
  /** la dernière réplique de Sora */
  line?: { id: number; text: string }
  /** Arnold parle : Sora le regarde */
  hearing?: boolean
  /** mission réussie ou au revoir */
  glad?: boolean
  /** les idées ou une correction sont à l'écran : il devient un petit portrait */
  small?: boolean
  voice: () => number
}

/** v1.67 — Sora derrière son comptoir. Il prend la place de la bulle dans quelques thèmes de voyage. */
export function Persona({ place, tag, status, line, hearing, glad, small, voice }: PersonaProps) {
  const box = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState<Errand | null>(null)
  const [item, setItem] = useState<Errand | null>(null)
  const [happy, setHappy] = useState(false)
  const done = useRef({ id: -1, at: 0 })
  const speaking = status === 'speaking'

  // sa taille : la largeur de l'écran, sans jamais prendre plus de 39 % de la hauteur sous l'en-tête
  useEffect(() => {
    const el = box.current, slot = el?.parentElement, page = slot?.closest<HTMLElement>('.kaiwa')
    if (!el || !slot || !page) return
    const fit = () => {
      const w = page.clientWidth, h = page.clientHeight
      const k = Math.min(w / 390, (h * 0.39) / 326, 1.25)
      slot.style.setProperty('--k', k.toFixed(4))
      slot.style.setProperty('--top', `${slot.offsetTop}px`)
      el.classList.toggle('side', 390 * k < w - 2)
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(fit)
    ro.observe(page)
    return () => ro.disconnect()
  }, [])

  // la bouche suit le volume de sa voix, comme la bulle (lu à chaque image, sans re-rendu React)
  useEffect(() => {
    const el = box.current
    if (!speaking || !el) return
    let raf = 0, smooth = 0, shown = 0, wide = 0, up = false
    const loop = () => {
      smooth = smooth * 0.45 + voice() * 0.55
      if (smooth > 0.3 && !up) { up = true; wide += 1 + Math.floor(Math.random() * 2) } else if (smooth < 0.2) up = false
      const m = mouthOf(smooth, wide)
      if (m !== shown) el.dataset.m = String((shown = m))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); el.dataset.m = '0' }
  }, [speaking, voice])

  // il se retourne quand il a fini de dire « 少々お待ちください » ou le prix, et revient dès que quelqu'un parle
  const id = line?.id, text = line?.text ?? ''
  useEffect(() => {
    if (speaking || hearing || status === 'connecting' || id === undefined || id === done.current.id) return
    const what = errandOf(text)
    if (!what || Date.now() - done.current.at < ERRAND_GAP) return
    done.current = { id, at: Date.now() }
    setItem(null)
    setAway(what)
  }, [status, speaking, hearing, id, text])
  useEffect(() => {
    if (!away) return
    const back = () => { setAway(null); setItem(away) }
    if (speaking || hearing) { back(); return }
    const t = setTimeout(back, ERRAND_MS)
    return () => clearTimeout(t)
  }, [away, speaking, hearing])

  useEffect(() => {
    if (!glad) return
    setHappy(true)
    const t = setTimeout(() => setHappy(false), 3500)
    return () => { clearTimeout(t); setHappy(false) }
  }, [glad])

  // petits gestes : il cligne, le chat aussi, il hoche la tête quand il écoute, sa main bouge quand il parle
  useEffect(() => {
    const el = box.current
    if (!el || calm()) return
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f() }, ms); timers.add(t) }
    const every = (min: number, more: number, cls: string, ms: number) => {
      const next = () => later(min + Math.random() * more, () => {
        if (!document.hidden) { el.classList.add(cls); later(ms, () => el.classList.remove(cls)) }
        next()
      })
      next()
    }
    every(2000, 3000, 'blink', 120)
    every(3000, 4000, 'cb', 150)
    every(1500, 1800, 'beat', 450)
    return () => timers.forEach(clearTimeout)
  }, [])

  const pet = (e: React.MouseEvent) => {
    const el = box.current
    if (!el || !(e.target as Element).closest('.ps-cat')) return
    el.classList.add('pet')
    setTimeout(() => el.classList.remove('pet'), 1500)
  }
  // les classes des petits gestes sont posées à la main : l'humeur passe donc par des attributs, que React peut changer sans les effacer
  return (
    <div className="ps-slot" data-small={small ? '' : undefined}>
      <div ref={box} className="ps" data-m="0" data-mood={away ? 'away' : speaking ? 'speaking' : happy ? 'happy' : status === 'thinking' || status === 'connecting' ? 'thinking' : 'listening'} data-item={item ?? undefined} onClick={pet}>
        <Drawing place={place} tag={tag} />
      </div>
    </div>
  )
}
