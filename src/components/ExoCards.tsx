import { useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { Item } from '../lib/deck'
import { canSpeak, speak } from '../lib/tts'
import { gapRating, particleSwaps, type Block, type SentenceBlocks } from '../lib/blocks'
import { toRomaji } from '../lib/romaji'
import { checkWritten, writeRating } from '../lib/exercise'
import type { GapResult } from './GapCard'

const clean = (s: string) => s.replace(/[、。！？!?]$/, '')
const say = (t: string) => { if (canSpeak()) void speak(t) }
const Ro = ({ kana, off }: { kana: string; off?: boolean }) => (off ? null : <small className="gap-ro">({toRomaji(kana.replace(/\s+/g, ' ').trim())})</small>)

/** Mélange déterministe (même ordre pour la même carte et la même graine). */
function shuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr]
  let x = (seed >>> 0) || 1
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1664525 + 1013904223) >>> 0
    const j = x % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

interface Chip { key: string; b: Block; ok: boolean }

/**
 * v1.34 — Exercice « Blocs » : la traduction, et tous les blocs de la phrase mélangés (avec 1 ou 2 pièges sur les
 * particules). On les touche dans l'ordre pour reconstruire la phrase.
 */
export function OrderCard({ it, sb, seed, onDone, noRo }: { it: Item; sb: SentenceBlocks; seed: number; onDone: (r: GapResult) => void; noRo?: boolean }) {
  const chips = useMemo<Chip[]>(() => {
    const real = sb.blocks.map((b, i) => ({ key: `b${i}`, b, ok: true }))
    const seen = new Set(sb.blocks.map((b) => clean(b.jp)))
    const traps: Chip[] = []
    for (const i of shuffle(sb.blocks.map((_, i) => i), seed)) {
      for (const sw of shuffle(particleSwaps(sb.blocks[i]), seed + i)) {
        if (traps.length >= 2 || seen.has(clean(sw.jp))) continue
        seen.add(clean(sw.jp))
        traps.push({ key: `x${traps.length}`, b: sw, ok: false })
        break
      }
      if (traps.length >= 2) break
    }
    return shuffle([...real, ...traps], seed + 7)
  }, [sb, seed])
  const [placed, setPlaced] = useState<string[]>([])
  const [bad, setBad] = useState<string[]>([])
  const [errs, setErrs] = useState(0)
  const [shake, setShake] = useState<string | null>(null)
  const done = placed.length === sb.blocks.length

  const pick = (c: Chip) => {
    if (done || placed.includes(c.key) || bad.includes(c.key)) return
    const want = sb.blocks[placed.length]
    if (c.ok && clean(c.b.jp) === clean(want.jp)) {
      const n = [...placed, c.key]
      setPlaced(n)
      if (n.length === sb.blocks.length) {
        say(it.kana || it.jp)
        window.setTimeout(() => onDone({ rating: gapRating(errs), note: errs ? `Blocs : ${errs} erreur${errs > 1 ? 's' : ''}` : 'Blocs sans erreur ✓' }), 650)
      }
    } else {
      setErrs((e) => e + 1)
      if (!c.ok) setBad((b) => [...b, c.key])
      setShake(c.key)
      window.setTimeout(() => setShake(null), 420)
    }
  }

  return (
    <div className="face front blk-face gap-face exo-face" onClick={(e) => e.stopPropagation()}>
      <div className="blk-body">
        <div className="exo-tag">Remets les blocs dans l'ordre</div>
        <div className="meaning long">{it.fr}</div>
        <div className={'blk-line exo-line' + (done ? ' gap-ok' : '')}>
          {placed.length === 0 && <span className="blk-slot next" aria-label="premier bloc">？</span>}
          {placed.map((k) => {
            const c = chips.find((x) => x.key === k)!
            return <span key={k} className="blk in gap-fill"><span className="jp">{clean(c.b.jp)}</span><Ro kana={c.b.sp ?? c.b.kana} off={noRo} /></span>
          })}
          {placed.length > 0 && !done && <span className="blk-slot next" aria-label="bloc suivant">？</span>}
        </div>
        <div className="blk-pool">
          {chips.map((c) => (
            <motion.div key={c.key} animate={shake === c.key ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
              <button type="button" className={'blk choice' + (placed.includes(c.key) ? ' used' : '') + (bad.includes(c.key) ? ' bad' : '')} disabled={done || placed.includes(c.key) || bad.includes(c.key)} onClick={() => pick(c)}>
                <span className="jp">{clean(c.b.jp)}</span>
                <Ro kana={c.b.sp ?? c.b.kana} off={noRo} />
              </button>
            </motion.div>
          ))}
        </div>
        {!done && <button type="button" className="known-btn" onClick={() => onDone({ rating: gapRating(errs, true), note: 'Pas trouvée cette fois' })}>Je ne sais pas — voir la réponse</button>}
      </div>
    </div>
  )
}

/**
 * v1.34 — Exercice « Écrire » : la traduction, et on écrit la phrase en japonais (kana, kanji ou rōmaji).
 * Deux essais. Une petite faute de frappe passe, une mauvaise particule non (et on te dit laquelle).
 */
export function WriteCard({ it, onDone }: { it: Item; onDone: (r: GapResult) => void }) {
  const [text, setText] = useState('')
  const [tries, setTries] = useState(0)
  const [msg, setMsg] = useState<string | null>(null)
  const [shake, setShake] = useState(false)
  const [hint, setHint] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const firstBlock = (it.kana || '').trim().split(/\s+/)[0] ?? ''

  const check = () => {
    const r = checkWritten(it, text)
    if (r.script === 'vide') return
    if (r.ok) {
      say(it.kana || it.jp)
      const rating = writeRating(tries === 0 && !hint, true, r.close)
      onDone({ rating, note: r.close ? 'Juste, à une petite faute près ✓' : tries === 0 && !hint ? 'Écrite sans erreur ✓' : 'Juste au 2e essai' })
      return
    }
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
    if (tries >= 1) {
      onDone({ rating: 1, note: r.particle ? `Particule : ${r.particle.want} et pas ${r.particle.put}` : 'Pas encore — regarde la bonne phrase' })
      return
    }
    setTries(1)
    setMsg(r.particle ? `Presque ! Vérifie la particule ${r.particle.put}.` : 'Pas tout à fait. Encore un essai.')
    ref.current?.focus()
  }

  return (
    <div className="face front blk-face exo-face" onClick={(e) => e.stopPropagation()}>
      <div className="blk-body">
        <div className="exo-tag">Écris la phrase en japonais</div>
        <div className="meaning long">{it.fr}</div>
        {hint && <div className="exo-hint">Ça commence par <b className="jp">{firstBlock}</b></div>}
        <motion.div animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
          <textarea
            ref={ref}
            className="exo-input"
            rows={2}
            value={text}
            placeholder="Kana, kanji ou rōmaji"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            lang="ja"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check() } }}
          />
        </motion.div>
        {msg && <div className="exo-msg">{msg}</div>}
        <div className="exo-actions">
          {!hint && tries === 0 && <button type="button" className="known-btn" onClick={() => setHint(true)}>Indice</button>}
          <button type="button" className="exo-check" disabled={!text.trim()} onClick={check}>Vérifier</button>
        </div>
        <button type="button" className="known-btn" onClick={() => onDone({ rating: 1, note: 'Pas trouvée cette fois' })}>Je ne sais pas — voir la réponse</button>
      </div>
    </div>
  )
}
