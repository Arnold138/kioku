import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { stopSpeaking, unlockSpeech } from '../lib/tts'
import { pauseVoiceDownload } from '../lib/voicecache'
import { useScrollLock } from './ui'

/** v1.70 — Une partie de jeu : questions, score, et une question ratée qui revient une fois à la fin sans compter. */
export function useRound<P extends string, Q extends { p: P }>(o: {
  draw: () => Q[]
  entries: (answers: Array<{ p: P; ok: boolean }>, now: number) => Record<string, number>
  xp: number
  onAsk: (q: Q) => void
  onClose: () => void
}) {
  const recordGame = useStore((s) => s.recordGame)
  const [phase, setPhase] = useState<'start' | 'ask' | 'told' | 'end'>('start')
  const [list, setList] = useState<Q[]>([])
  const [count, setCount] = useState(0)
  const [at, setAt] = useState(0)
  const [ok, setOk] = useState(false)
  const [answers, setAnswers] = useState<Array<{ p: P; ok: boolean }>>([])
  const begun = useRef(0)
  useScrollLock(true)

  const q = list[at] as Q | undefined
  const again = at >= count
  const ask = (x: Q, i: number) => { stopSpeaking(); setAt(i); setPhase('ask'); o.onAsk(x) }
  const begin = () => {
    unlockSpeech()
    const qs = o.draw()
    setList(qs); setCount(qs.length); setAnswers([])
    begun.current = Date.now()
    ask(qs[0], 0)
  }
  const answer = (good: boolean) => {
    if (phase !== 'ask' || !q) return
    if (!again) setAnswers((a) => [...a, { p: q.p, ok: good }])
    if (!good && !again) setList((l) => [...l, q])
    setOk(good)
    setPhase('told')
  }
  const next = () => {
    if (at + 1 < list.length) return ask(list[at + 1], at + 1)
    stopSpeaking()
    recordGame(o.entries(answers, Date.now()), o.xp * answers.filter((a) => a.ok).length, (Date.now() - begun.current) / 1000)
    setPhase('end')
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') o.onClose() }
    window.addEventListener('keydown', h)
    pauseVoiceDownload(true)
    return () => { window.removeEventListener('keydown', h); stopSpeaking(); pauseVoiceDownload(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { phase, q, at, count, again, ok, last: at + 1 >= list.length, good: answers.filter((a) => a.ok).length, total: answers.length, begin, answer, next }
}
