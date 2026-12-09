import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { parseCardId, type Item } from '../lib/deck'
import { JLPT_LEVELS, LIGHT_AT, kanjiCounts, knownSnap, levelTotals, roundKanji, type KnownSnap } from '../lib/roundmem'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const fmt = (n: number) => n.toLocaleString('fr-FR')

/** Le nombre défile de `from` à `to` (le défilement s'accélère puis ralentit). */
function useCountUp(from: number, to: number, delay = 250, ms = 1200): number {
  const [v, setV] = useState(reduced() ? to : from)
  useEffect(() => {
    if (reduced() || from === to) return setV(to)
    let raf = 0
    const t0 = performance.now() + delay
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / ms))
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [from, to, delay, ms])
  return v
}

const COLORS: Record<string, string> = { N5: '#7ee0a8', N4: '#4d9bff', N3: '#a78bfa' }

/**
 * v1.31 — Bilan de manche « Tes mots » : compteur des mots et phrases connus, part du vocabulaire JLPT
 * (en doré : ce que la manche a ajouté) et kanji qui s'allument.
 */
export function RoundMemory({ before, roundKeys }: { before?: KnownSnap; roundKeys: string[] }) {
  const state = useStore((s) => s.state)
  const items = useStore((s) => s.items)
  const byId = useStore((s) => s.byId)
  const now = useMemo(() => knownSnap(state, items), [state, items])
  const totals = useMemo(() => levelTotals(items), [items])
  const b = before ?? now
  const gained = now.total - b.total
  const shown = useCountUp(b.total, now.total)
  const kanji = useMemo(() => {
    const its = roundKeys.map((k) => byId.get(parseCardId(k).itemId)).filter((x): x is Item => !!x)
    return roundKanji(its, kanjiCounts(state, items), b.lit)
  }, [roundKeys, byId, state, items, b.lit])
  const almost = kanji.find((k) => !k.lit && k.n === LIGHT_AT - 1)

  return (
    <div className="rm">
      <div className="rm-count">
        <b className="tnum" aria-live="polite">{fmt(shown)}</b>
        <span>mots et phrases que tu connais</span>
        {gained > 0 && (
          <motion.span className="rm-gain" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3 }}>
            +{gained} dans cette manche
          </motion.span>
        )}
      </div>

      <section className="rm-card">
        <div className="rm-head"><b>Vocabulaire du JLPT</b>{gained > 0 && <span>en doré : cette manche</span>}</div>
        {JLPT_LEVELS.map((l, i) => {
          const t = totals[l] || 1
          const base = Math.min(b.lvl[l], now.lvl[l])
          const inc = Math.max(0, now.lvl[l] - b.lvl[l])
          return (
            <div key={l} className="rm-lvl">
              <div className="rm-lvl-top">
                <b>JLPT {l}</b>
                <span className="tnum"><b>{Math.round((now.lvl[l] / t) * 100)} %</b>{inc > 0 && <em> · +{inc} mot{inc > 1 ? 's' : ''}</em>}</span>
              </div>
              <span className="rm-bar">
                <motion.i style={{ background: COLORS[l], width: `${(base / t) * 100}%` }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.2 + i * 0.12, duration: 0.9, ease: [0.2, 0.9, 0.3, 1] }} />
                {inc > 0 && <motion.i className="gold" style={{ left: `${(base / t) * 100}%`, width: `max(4px, ${(inc / t) * 100}%)` }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 1.1 + i * 0.12, duration: 0.6 }} />}
              </span>
            </div>
          )
        })}
      </section>

      {kanji.length > 0 && (
        <section className="rm-card">
          <div className="rm-head"><b>Kanji qui s'allument</b><span className="tnum"><b>{fmt(now.lit.length)}</b> allumés</span></div>
          <div className="rm-kanji">
            {kanji.map((k, i) => (
              <motion.span
                key={k.k}
                className={'jp' + (k.fresh ? ' fresh' : k.lit ? ' lit' : '')}
                title={k.lit ? `${k.n} mots connus` : `${k.n} / ${LIGHT_AT} mots connus`}
                initial={k.fresh ? { opacity: 0.2, scale: 0.6 } : false}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 1.4 + i * 0.15, type: 'spring', stiffness: 300, damping: 14 }}
              >
                {k.k}
              </motion.span>
            ))}
          </div>
          {almost && <p className="rm-hint">Encore <b>1 mot avec <span className="jp">{almost.k}</span></b> pour qu'il s'allume</p>}
        </section>
      )}
    </div>
  )
}
