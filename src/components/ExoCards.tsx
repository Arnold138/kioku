import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { Item } from '../lib/deck'
import { canSpeak, speak } from '../lib/tts'
import { gapRating, particleSwaps, type Block, type SentenceBlocks } from '../lib/blocks'
import { blocksFr, pieceFr } from '../lib/readaid'
import { useGlossReady } from '../lib/gloss'
import { AidChips, AidLines, useReadAid } from './AidChips'
import { checkWritten, writeRating } from '../lib/exercise'
import type { GapResult } from './GapCard'

const clean = (s: string) => s.replace(/[、。！？!?]$/, '')
const say = (t: string) => { if (canSpeak()) void speak(t) }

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
export function OrderCard({ it, sb, seed, onDone }: { it: Item; sb: SentenceBlocks; seed: number; onDone: (r: GapResult) => void }) {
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
  const aid = useReadAid()
  const glossOk = useGlossReady()
  const fr = useMemo(() => {
    const own = blocksFr(it.id, it.jp, sb.blocks)
    return Object.fromEntries(chips.map((c) => [c.key, c.ok ? own[Number(c.key.slice(1))] : pieceFr(c.b.jp)])) as Record<string, string>
  }, [it.id, it.jp, sb, chips, glossOk])
  // v1.44 : on pose les blocs librement et on peut en enlever ; la phrase est vérifiée quand elle est complète
  const [slots, setSlots] = useState<Array<string | null>>(() => sb.blocks.map(() => null))
  const [checked, setChecked] = useState<'ok' | 'no' | null>(null)
  const [tries, setTries] = useState(0)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const chipOf = (k: string) => chips.find((c) => c.key === k)!
  const right = (k: string, i: number) => clean(chipOf(k).b.jp) === clean(sb.blocks[i].jp)

  const place = (c: Chip) => {
    if (checked || slots.includes(c.key)) return
    const n = [...slots]
    n[n.indexOf(null)] = c.key
    setSlots(n)
    if (n.includes(null)) return
    if (n.every((k, i) => right(k!, i))) {
      setChecked('ok')
      say(it.kana || it.jp)
      timer.current = window.setTimeout(() => onDone({ rating: gapRating(tries), note: tries ? `Juste au ${tries + 1}e essai` : 'Juste' }), 700)
    } else {
      // les blocs mal placés deviennent rouges puis retournent en bas ; les bons restent
      setChecked('no')
      setTries((t) => t + 1)
      timer.current = window.setTimeout(() => {
        setSlots(n.map((k, i) => (right(k!, i) ? k : null)))
        setChecked(null)
      }, 1100)
    }
  }
  const remove = (i: number) => {
    if (!checked) setSlots((s) => s.map((k, j) => (j === i ? null : k)))
  }
  const next = slots.indexOf(null)
  // on montre les blocs posés, les trous entre eux et la prochaine place
  const shown = slots.slice(0, Math.max(next, slots.reduce((m, k, i) => (k ? i : m), -1)) + 1)

  return (
    <div className="face front exo-order" onClick={(e) => e.stopPropagation()}>
      <AidChips />
      <div className="exo-slots" aria-live="polite">
        {shown.map((k, i) => {
          if (!k) return <span key={i} className={'exo-hole' + (i === next ? ' next' : '')} aria-label="place libre" />
          const c = chipOf(k)
          return (
            <button key={k} type="button" className={'exo-blk' + (checked ? (right(k, i) ? ' ok' : ' no') : '')} onClick={() => remove(i)} aria-label={`Enlever ${clean(c.b.jp)}`}>
              <span className="jp">{clean(c.b.jp)}</span><AidLines b={c.b} fr={fr[c.key]} aid={aid} />
            </button>
          )
        })}
      </div>
      <div className="exo-pool">
        {chips.filter((c) => !slots.includes(c.key)).map((c) => (
          <button key={c.key} type="button" className="exo-blk" onClick={() => place(c)}>
            <span className="jp">{clean(c.b.jp)}</span><AidLines b={c.b} fr={fr[c.key]} aid={aid} />
          </button>
        ))}
      </div>
      <button type="button" className="exo-quiet" disabled={!!checked} onClick={() => onDone({ rating: gapRating(tries, true), note: 'À revoir' })}>Voir la réponse</button>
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
        <button type="button" className="known-btn" onClick={() => onDone({ rating: 1, note: 'Pas trouvée cette fois' })}>Voir la réponse</button>
      </div>
    </div>
  )
}
