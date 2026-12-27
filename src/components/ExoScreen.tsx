import { motion } from 'framer-motion'
import type { Item } from '../lib/deck'
import type { SentenceBlocks } from '../lib/blocks'
import type { ExoKind } from '../lib/queue'
import { canSpeak, speak } from '../lib/tts'
import { toRomaji } from '../lib/romaji'
import { GapCard, type GapResult } from './GapCard'
import { OrderCard, WriteCard } from './ExoCards'
import { TapSentence } from './TapSentence'
import { Icon } from './ui'
import { BayBackdrop } from './Bay'

/** Le japonais de l'explication en blanc, le reste en gris. */
function Tip({ text }: { text: string }) {
  return <p className="exo-tip">{text.split(/([぀-ヿ一-鿿々〜（）]+)/).map((p, i) => (i % 2 ? <b key={i} className="jp">{p}</b> : p))}</p>
}

/**
 * v1.44 — L'écran du mode Exercice : la situation et la phrase française en haut, les blocs sous le pouce.
 * Après la réponse, l'app note elle-même (`result.rating`) : un seul bouton, « Suivant ».
 */
export function ExoScreen({ it, sb, exo, cardKey, seed, noRo, pct, round, result, onAnswer, onNext, onClose }: {
  it: Item
  sb: SentenceBlocks | null
  exo: ExoKind
  cardKey: string
  seed: number
  noRo?: boolean
  pct: number
  round: number
  result: GapResult | null
  onAnswer: (r: GapResult) => void
  onNext: () => void
  onClose: () => void
}) {
  const good = !!result && result.rating >= 2
  return (
    <motion.div className="study neon exo on-bay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <BayBackdrop />
      <div className="exo-top">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer">{Icon.close()}</button>
        <div className="study-progress"><motion.i animate={{ width: `${pct * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} /></div>
        <span className="tnum">Tour {round}</span>
      </div>
      {!result ? (
        <motion.div key={cardKey} className="exo-main" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }}>
          <div className="exo-q">
            {it.note && <small>{it.note}</small>}
            <h2>{it.fr.replace(/ ([?!:;»])/g, '\u00a0$1')}</h2>
          </div>
          {!sb ? null
            : exo === 'order' ? <OrderCard it={it} sb={sb} seed={seed} onDone={onAnswer} />
            : exo === 'write' ? <WriteCard it={it} onDone={onAnswer} />
            : <GapCard it={it} sb={sb} seed={seed} bare onDone={onAnswer} />}
        </motion.div>
      ) : (
        <motion.div key={`${cardKey}-a`} className="exo-main" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
          <div className="exo-ans">
            <div className={'exo-res ' + (good ? 'ok' : 'no')} role="status">
              {good && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              {result.note.replace(/ ✓$/, '')}
            </div>
            <TapSentence id={it.id} jp={it.jp} className="exo-jp jp" />
            <p className="exo-kana jp">{it.kana}</p>
            {!noRo && <p className="exo-ro">{toRomaji(it.kana)}</p>}
            <p className="exo-fr">{it.fr.replace(/ ([?!:;»])/g, '\u00a0$1')}</p>
            {canSpeak() && (
              <button className="exo-play" aria-label="Réécouter" onClick={() => void speak(it.kana || it.jp)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7l1.2 1.2a6.7 6.7 0 0 0 0-9.4z" /></svg>
              </button>
            )}
            {it.gram && <Tip text={it.gram} />}
          </div>
          <button className="mode-go" onClick={onNext}>Suivant</button>
        </motion.div>
      )}
    </motion.div>
  )
}
