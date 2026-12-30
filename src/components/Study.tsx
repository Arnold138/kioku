import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { parseCardId, POS_LABEL, type Item } from '../lib/deck'
import { RATING_LABELS, accuracyPct, dayNumber, misses, newCard, previewLabels, type Rating } from '../lib/scheduler'
import { dayTotal, streaks, levelFromXp, totalXp, computeProgress } from '../lib/state'
import { estimateLevel } from '../lib/level'
import { countDue } from '../lib/queue'
import { aidLevel, autoWordAid, romajiHidden, type Aid } from '../lib/aid'
import { SayBack, SayFront, isSayCard } from './SayCard'
import { Recap } from './Recap'
import { RoundMemory } from './RoundMemory'
import { contextFor } from '../lib/context'
import { blocksFor, useBlocksReady } from '../lib/blocks'
import { GapCard, type GapResult as BlockResult } from './GapCard'
import { ExoScreen } from './ExoScreen'
import { Nuances } from './Nuances'
import { TwinVerbs } from './TwinVerbs'
import { TapSentence } from './TapSentence'
import { AidChips, WordChips, useReadAid } from './AidChips'
import { parseWordAid, tokensFr, type ReadAid } from '../lib/readaid'
import { useGlossReady } from '../lib/gloss'
import { toRomaji } from '../lib/romaji'
import { ALL } from '../lib/queue'
import { LEECH_AT } from '../lib/insights'
import { dayKey } from '../lib/scheduler'
import { speak, canSpeak } from '../lib/tts'
import { checkTranslation, checkTyped, type TranslationResult, type TypedResult } from '../lib/typing'
import { Icon } from './ui'
import { BayBackdrop } from './Bay'
import { ComboBadge } from './Rewards'
import { cardComboBonus } from '../lib/rewards'
import { shinyBefore, SHINY_MULT, COLLECTION_MULT } from '../lib/shiny'
import { checkCloze, clozeFor, type Cloze } from '../lib/cloze'
import { TracePractice } from './TracePractice'
import { checkForm, conjKind, conjugate, pickForm } from '../lib/conjugate'
import { FormBack, FormFront, FormsSheet } from './Conjugation'

/** v1.13 — carte à trous : la phrase (en kana) avec le mot caché, sa traduction, et ton astuce en indice. */
function ClozeFront({ it, cz }: { it: Item; cz: Cloze }) {
  const [hint, setHint] = useState(false)
  const aid = useReadAid()
  const glossOk = useGlossReady()
  const fr = useMemo(() => tokensFr(cz.sentence.id, cz.tokens, cz.sentence.jp), [cz, glossOk])
  return (
    <div className="face front">
      <span className="chip kind accent">Phrase à trous</span>
      <AidChips only={['ro', 'fr']} />
      <div className="cloze-line jp">
        {cz.tokens.map((t, i) => (i === cz.index ? <span key={i} className="cloze-gap" aria-label="mot caché">？</span> : (
          <span key={i} className="cloze-w">{t}{aid.ro && <small className="aid-l">{toRomaji(t)}</small>}{aid.fr && fr[i] && <small className="aid-l fr">{fr[i]}</small>}</span>
        )))}
      </div>
      <div className="hint" style={{ maxWidth: 300 }}>{cz.sentence.fr}</div>
      {hint ? (
        <span className="chip accent">{it.fr}</span>
      ) : (
        <button className="reading-hidden hint-btn" onClick={(e) => { e.stopPropagation(); setHint(true) }}>💡 Sens du mot</button>
      )}
    </div>
  )
}

function ClozeBack({ it, cz, typed, extras }: { it: Item; cz: Cloze; typed: TypedResult | null; extras: JSX.Element }) {
  const aid = useReadAid()
  return (
    <div className="face back">
      <Speak text={cz.sentence.kana} />
      {typed && typed.script !== 'vide' && (
        <div className={'typed-result ' + (typed.ok ? 'good' : 'bad')}>
          {typed.ok ? '✓ Bonne réponse' : '✗ Pas tout à fait'}
          {!typed.ok && <span>Tu as écrit : <b className="jp">{typed.input}</b></span>}
        </div>
      )}
      <div className="cloze-line jp">
        {cz.tokens.map((t, i) => (i === cz.index ? <span key={i} className="cloze-hit">{t}</span> : <span key={i}>{t}</span>))}
      </div>
      <div className="jp muted" style={{ fontSize: 15 }}>{cz.sentence.jp}</div>
      <div className="hint" style={{ maxWidth: 300 }}>{cz.sentence.fr}</div>
      <div className="divider" />
      <div className="jp" style={{ fontSize: 28, fontWeight: 700 }}>{it.jp}</div>
      <Reading it={it} long={false} romaji={aid.ro} />
      <div className="meaning">{it.fr}</div>
      {extras}
    </div>
  )
}

// v1.11 : barre de réponses en verre, une bulle lumineuse et une icône par bouton
const RATE_ICON: Record<Rating, JSX.Element> = {
  1: <path d="M7 7l10 10M17 7L7 17" />,
  2: <path d="M4 13c2.5-3 5-3 8 0s5.5 3 8 0" />,
  3: <><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 1-1 1.7v.5" /><path d="M12 17.5h.01" /></>,
  4: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  5: <><path d="M2.5 12.5l4 4L15 8" /><path d="M10 15l1.5 1.5L21 7" /></>
}

function sizeClass(jp: string, sentence: boolean) {
  if (sentence || jp.length > 9) return 'long'
  if (jp.length > 4) return 'mid'
  return ''
}

function Reading({ it, long, kana = true, romaji = true }: { it: Item; long: boolean; kana?: boolean; romaji?: boolean }) {
  return (
    <>
      {kana && it.kana && it.kana !== it.jp && <div className={'kana-line jp' + (long ? ' long' : '')}>{it.kana}</div>}
      {romaji && <div className={'romaji-line' + (long ? ' long' : '')}>{it.romaji}</div>}
    </>
  )
}

/** Phrases réelles qui utilisent le mot + astuce personnelle. Affiché au verso. */
function Extras({ it, cardKey, ctx, lapses }: { it: Item; cardKey: string; ctx: Item[]; lapses: number }) {
  const memo = useStore((st) => st.state.cards[cardKey]?.m)
  const setMemo = useStore((st) => st.setMemo)
  const [edit, setEdit] = useState(false)
  const [trace, setTrace] = useState(false)
  const [forms, setForms] = useState(false)
  const canForms = it.kind === 'word' && !!conjKind(it)
  const hasKanji = it.kind !== 'sentence' && /[一-鿿]/.test(it.jp)
  const [v, setV] = useState('')
  const leech = lapses >= LEECH_AT
  const canMemo = it.kind !== 'sentence'
  return (
    <div className="extras" onClick={(e) => e.stopPropagation()}>
      {lapses > 0 && <span className="chip warn">🔥 Raté {lapses} fois{leech ? ' · mot difficile' : ''}</span>}
      {hasKanji && <button className="chip btn-chip accent" onClick={() => setTrace(true)}>✍️ Tracer {it.jp}</button>}
      {hasKanji && (
        // la feuille s'ouvre par-dessus (portail) : ses gestes ne doivent pas faire glisser la carte
        <span onPointerDown={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          <TracePractice open={trace} onClose={() => setTrace(false)} word={it} />
        </span>
      )}
      {canForms && <button className="chip btn-chip accent" onClick={() => setForms(true)}>📖 Formes</button>}
      {canForms && (
        <span onPointerDown={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          <FormsSheet open={forms} onClose={() => setForms(false)} word={it} />
        </span>
      )}
      {ctx.length > 0 && (
        <div className="ctx">
          <div className="ctx-label">En contexte</div>
          {ctx.map((c) => (
            <div key={c.id} className="ctx-row">
              <div className="jp ctx-jp">{c.jp}</div>
              <div className="ctx-fr">{c.fr}</div>
              <Speak text={c.kana || c.jp} inline />
            </div>
          ))}
        </div>
      )}
      {canMemo &&
        (edit ? (
          <form
            className="memo-form"
            onSubmit={(e) => {
              e.preventDefault()
              setMemo(cardKey, v)
              setEdit(false)
            }}
          >
            <input autoFocus value={v} maxLength={240} onChange={(e) => setV(e.target.value)} placeholder="Une image, un jeu de mots, un indice…" aria-label="Astuce" />
            <button className="btn" type="submit">OK</button>
          </form>
        ) : memo ? (
          <button className="memo" onClick={() => { setV(memo); setEdit(true) }}>💡 {memo}</button>
        ) : (
          <button className={'memo add' + (leech ? ' strong' : '')} onClick={() => { setV(''); setEdit(true) }}>
            {leech ? '＋ Ajouter une astuce pour t\'en souvenir' : '＋ Astuce'}
          </button>
        ))}
    </div>
  )
}

function Speak({ text, inline }: { text: string; inline?: boolean }) {
  if (!canSpeak()) return null
  return (
    <button className={'icon-btn' + (inline ? ' speak-inline' : ' speak')} aria-label="Écouter" onClick={(e) => { e.stopPropagation(); speak(text) }}>
      {Icon.speaker()}
    </button>
  )
}

/** Ton astuce, cachée derrière un bouton sur le recto : tu essaies d'abord seul, puis tu la regardes si tu bloques. */
function Hint({ memo }: { memo?: string }) {
  const [open, setOpen] = useState(false)
  if (!memo) return null
  return open ? (
    <div className="hint-memo" onClick={(e) => e.stopPropagation()}>💡 {memo}</div>
  ) : (
    <button className="reading-hidden hint-btn" onClick={(e) => { e.stopPropagation(); setOpen(true) }}>💡 Indice</button>
  )
}

function Front({ it, dir, reading, typing, aid, memo, noRo, wordAid }: { it: Item; dir: 'r' | 'p'; reading: 'always' | 'tap' | 'never'; typing: boolean; aid: Aid; memo?: string; noRo?: boolean; wordAid: ReadAid }) {
  const [shown, setShown] = useState(false)
  const long = it.kind === 'sentence' || it.jp.length > 9
  if (dir === 'p') {
    return (
      <div className="face front">
        <div className={'meaning' + (it.fr.length > 22 ? ' long' : '')}>{it.fr}</div>
        <div className="hint">{typing ? 'Écris la réponse en rōmaji ou en kana' : 'Pense à la réponse, puis retourne la carte'}</div>
        <Hint memo={memo} />
      </div>
    )
  }
  // v1.69 : sur un mot, ce sont les cases qui décident (かな, rōmaji)
  if (it.kind !== 'sentence')
    return (
      <div className="face front">
        <Speak text={it.kana || it.jp} />
        <WordChips it={it} aid={wordAid} />
        <div className={'word-jp jp ' + sizeClass(it.jp, false)}>{it.jp}</div>
        <Reading it={it} long={long} kana={wordAid.kana} romaji={wordAid.ro} />
        <div className="tap-flip">touche la carte pour la retourner</div>
        <Hint memo={memo} />
      </div>
    )
  // Aide à la lecture : tout / sans rōmaji / sans rien (selon la solidité de la carte), un tap affiche tout.
  // v1.21 : réussie 2 fois de suite → seulement le japonais (pas de rōmaji, pas de bouton pour le revoir)
  const mode0: Aid = shown ? 'full' : reading === 'always' ? aid : reading === 'tap' ? 'none' : 'none'
  const mode: Aid = noRo && mode0 === 'full' ? 'kana' : mode0
  const fadedHelp = reading === 'always' && aid !== 'full'
  return (
    <div className="face front">
      <Speak text={it.kana || it.jp} />
      <TapSentence id={it.id} jp={it.jp} className={'word-jp jp ' + sizeClass(it.jp, true)} />
      {mode === 'full' ? (
        <Reading it={it} long={long} />
      ) : mode === 'kana' ? (
        <>
          <Reading it={it} long={long} romaji={false} />
          {!noRo && <button className="reading-hidden" onClick={(e) => { e.stopPropagation(); setShown(true) }}>Voir le rōmaji</button>}
        </>
      ) : reading === 'tap' || fadedHelp ? (
        <button className="reading-hidden" onClick={(e) => { e.stopPropagation(); setShown(true) }}>Voir la lecture</button>
      ) : null}
      <div className="hint">Que veut dire cette phrase ?</div>
      <Hint memo={memo} />
    </div>
  )
}

/** v1.21 : le mot dans un cadre lumineux, sa lecture en dessous (le rōmaji disparaît quand la carte est bien sue). */
function NeonWord({ it, noRo }: { it: Item; noRo?: boolean }) {
  const sent = it.kind === 'sentence'
  const w = sent ? '' : it.jp.length > 6 ? ' xs' : it.jp.length > 3 ? ' sm' : ''
  return (
    <div className={'nbox' + (sent ? ' sent' : '') + w}>
      {sent ? <TapSentence id={it.id} jp={it.jp} className="jp w" /> : <span className="jp w">{it.jp}</span>}
      {it.kana && it.kana !== it.jp && <span className="jp k">{it.kana}</span>}
      {!noRo && <span className="r">{it.romaji}</span>}
    </div>
  )
}

/** v1.32 : le point clé de la phrase (particule, comparatif…), avec le japonais en gras. */
function GramNote({ text }: { text: string }) {
  const parts = text.split(/([぀-ヿ一-鿿々〜（）]+)/)
  return (
    <div className="gram-note">
      <span className="gram-ico" aria-hidden>💡</span>
      <span>{parts.map((p, i) => (i % 2 ? <b key={i} className="jp">{p}</b> : p))}</span>
    </div>
  )
}

function Back({ it, dir, typed, tr, extras, banner, noRo, chips }: { it: Item; dir: 'r' | 'p'; typed: TypedResult | null; tr: TranslationResult | null; extras: JSX.Element; banner?: BlockResult | null; noRo?: boolean; chips?: JSX.Element | null }) {
  if (dir === 'p') {
    return (
      <div className="face back">
        <Speak text={it.kana || it.jp} />
        {typed && typed.script !== 'vide' && (
          <div className={'typed-result ' + (typed.ok ? 'good' : 'bad')}>
            {typed.ok ? '✓ Bonne réponse' : '✗ Pas tout à fait'}
            {!typed.ok && <span>Tu as écrit : <b className="jp">{typed.input}</b></span>}
          </div>
        )}
        <NeonWord it={it} noRo={noRo} />
        {chips}
        <div className="divider" />
        <div className="hint">{it.fr}</div>
        {it.gram && <GramNote text={it.gram} />}
        <Nuances id={it.id} />
        <TwinVerbs id={it.id} />
        {extras}
      </div>
    )
  }
  return (
    <div className="face back">
      <Speak text={it.kana || it.jp} />
      <NeonWord it={it} noRo={noRo} />
      {it.kind === 'sentence' && <div className="muted small tap-help">Touche un mot pour voir son sens</div>}
      <div className="divider" />
      {banner && <div className={'typed-result ' + (banner.rating >= 4 ? 'good' : banner.rating >= 2 ? 'tr close' : 'bad')}>{banner.note}</div>}
      {tr && tr.verdict !== 'vide' && (
        <div className={'typed-result tr ' + tr.verdict}>
          <b>{tr.verdict === 'ok' ? '✓ Très proche' : tr.verdict === 'close' ? '≈ En partie' : '✗ Assez loin'}</b>
          <span>Ta traduction : <i>{tr.input}</i></span>
          {tr.missing.length > 0 && tr.verdict !== 'ok' && <span>Mots à retrouver : {tr.missing.join(' · ')}</span>}
        </div>
      )}
      <div className={'meaning' + (it.fr.length > 24 ? ' long' : '')}>{it.fr}</div>
      {it.gram && <GramNote text={it.gram} />}
      {it.note && <span className="chip accent">{it.note}</span>}
      <Nuances id={it.id} />
      <TwinVerbs id={it.id} />
      {extras}
    </div>
  )
}

/** Cartes ratées pendant la séance : elles rejoignent les points faibles. */
function Missed({ keys, onRetry }: { keys: string[]; onRetry: () => void }) {
  const byId = useStore((st) => st.byId)
  const cards = useStore((st) => st.state.cards)
  if (!keys.length) return null
  const rows = keys.map((k) => ({ k, it: byId.get(parseCardId(k).itemId) })).filter((r): r is { k: string; it: Item } => !!r.it)
  const shown = rows.slice(0, 8)
  return (
    <div className="nat">
      <div className="nat-title">🔥 À retenir · {rows.length} carte{rows.length > 1 ? 's' : ''} ratée{rows.length > 1 ? 's' : ''}</div>
      <div className="nat-sub">Ajoutée{rows.length > 1 ? 's' : ''} à tes points faibles.</div>
      <div className="missed-list" style={{ boxShadow: 'none', padding: '4px 0 0' }}>
        {shown.map(({ k, it }) => (
          <div key={k} className="missed-row">
            <span><b className="jp">{it.jp}</b> <span className="muted">{it.fr}</span></span>
            <span className="chip miss-chip tnum">{misses(cards[k])}×</span>
          </div>
        ))}
        {rows.length > shown.length && <div className="muted small" style={{ padding: '6px 0' }}>… et {rows.length - shown.length} autre{rows.length - shown.length > 1 ? 's' : ''}</div>}
      </div>
      <div className="nat-btns"><button className="btn" onClick={onRetry}>Les revoir maintenant</button></div>
    </div>
  )
}

/** Phrases naturelles (vidéos) qui reprennent les mots de la séance : « Compris » / « À revoir » les ajoute à tes révisions. */
const hashId = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 97 }


export function Study() {
  const { session: s, byId, items, state, endSession, reveal, rate, markKnown, undo, startSession, continueRound, stopRounds } = useStore()
  const now = Date.now()
  const today = dayNumber(now)

  const [typed, setTyped] = useState<TypedResult | null>(null)
  const [tr, setTr] = useState<TranslationResult | null>(null)
  const [draft, setDraft] = useState('')
  const cardKey = s?.current ?? null
  const parsed = cardKey ? parseCardId(cardKey) : null
  const item = parsed ? byId.get(parsed.itemId) : undefined
  const card = cardKey ? state.cards[cardKey] ?? newCard(now) : null
  const labels = useMemo(() => (card ? previewLabels(card, now, today, state.settings.retention ?? 0.9) : null), [cardKey, s?.revealed]) // eslint-disable-line

  const cloze = useMemo(() => (item && parsed?.dir === 'c' ? clozeFor(item, items) : null), [item, items, parsed?.dir])
  // v1.14 : carte de forme — la forme demandée dépend du nombre de révisions de la carte
  const formRev = cardKey ? state.cards[cardKey]?.r ?? 0 : 0
  const formIv = cardKey ? state.cards[cardKey]?.i ?? 0 : 0
  const formC = useMemo(() => {
    if (!item || parsed?.dir !== 'f') return null
    const fd = pickForm(item, { i: formIv, r: formRev })
    return fd ? conjugate(item, fd) : null
  }, [item, parsed?.dir, cardKey, formRev, formIv]) // eslint-disable-line
  const aid = item ? aidLevel(state.cards[`${item.id}:r`], item, state.settings.fade) : 'full'
  const ctx = useMemo(() => (item && item.kind === 'word' ? contextFor(item, items) : []), [item, items])
  const lapses = misses(card ?? undefined)
  // v1.17 : phrase en blocs (nouvelle : 4 étapes ; révision : Reconstruis ou De mémoire)
  const blocksReady = useBlocksReady()
  const exo = s?.filter.exo
  const sb = useMemo(
    () => (blocksReady && item && item.kind === 'sentence' && parsed?.dir === 'r' && (exo || (state.settings.sentenceBlocks ?? true)) ? blocksFor(item.id) : null),
    [blocksReady, item, parsed?.dir, state.settings.sentenceBlocks, exo],
  )
  const [blockRes, setBlockRes] = useState<BlockResult | null>(null)
  // v1.44 : en mode Exercice, c'est l'app qui note (sans réponse trouvée : Oublié)
  const exoRating = useRef<Rating>(1)
  exoRating.current = blockRes?.rating ?? 1
  const blockOn = useRef(false)
  blockOn.current = !!sb
  // v1.21 : 1 phrase sur 3 (déjà vue) se dit de mémoire au lieu des trous
  // v1.34 : en mode Exercice, pas de carte « Dis-la de mémoire » (c'est l'exercice choisi qui compte)
  const sayOn = !exo && !!sb && !!item && isSayCard(item.id, state.cards[cardKey ?? '']?.r ?? 0)
  const sayRef = useRef(false)
  sayRef.current = sayOn
  // v1.49 : pour les phrases, c'est la case « rōmaji » qui décide ; pour les mots, il disparaît après 2 réussites (v1.21)
  // v1.69 : les mots ont leurs propres cases ; tant qu'aucune n'est touchée, rien ne change
  const readAid = useReadAid()
  const autoNoRo = romajiHidden(cardKey ? state.cards[cardKey] : undefined)
  const touched = state.settings.wordAid
  const dirNow = parsed?.dir
  const auto: ReadAid = !item ? { kana: true, ro: true, fr: false }
    : dirNow === 'r' ? autoWordAid(item, aid, state.settings.reading, autoNoRo)
    : dirNow === 'f' ? { kana: true, ro: false, fr: false }
    : { kana: true, ro: !autoNoRo, fr: false }
  const wordAid = parseWordAid(touched, auto)
  const noRo = item?.kind === 'sentence' ? !readAid.ro : touched === undefined ? autoNoRo : !wordAid.ro

  // Gestes (iPhone) : une fois la carte retournée, glisser à droite = Bien, à gauche = Oublié.
  const [dx, setDx] = useState(0)
  const swipe = useRef<{ x: number; y: number; active: boolean } | null>(null)
  const swipeOn = !!s && state.settings.swipe && s.revealed && !!s.current && !s.finished
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!swipeOn || (e.target as HTMLElement).closest('input,textarea,button,form')) return
    swipe.current = { x: e.clientX, y: e.clientY, active: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = swipe.current
    if (!g) return
    const mx = e.clientX - g.x
    const my = e.clientY - g.y
    if (!g.active) {
      if (Math.abs(my) > 14 && Math.abs(my) > Math.abs(mx)) {
        swipe.current = null
        return
      }
      if (Math.abs(mx) > 14 && Math.abs(mx) > Math.abs(my) * 1.4) {
        g.active = true
        e.currentTarget.setPointerCapture(e.pointerId)
      } else return
    }
    setDx(Math.max(-220, Math.min(220, mx)))
  }
  const onUp = () => {
    const g = swipe.current
    swipe.current = null
    const moved = dx
    setDx(0)
    if (!g?.active || !swipeOn) return
    if (moved > 105) rate(4)
    else if (moved < -105) rate(1)
  }

  // la saisie repart de zéro à chaque carte
  useEffect(() => {
    setDraft('')
    if (!useStore.getState().session?.revealed) {
      setTyped(null)
      setTr(null)
      setBlockRes(null)
    }
  }, [cardKey]) // eslint-disable-line
  useEffect(() => {
    if (!s?.revealed) {
      setTyped(null)
      setTr(null)
      setBlockRes(null)
    }
  }, [s?.revealed]) // eslint-disable-line

  // Lecture audio automatique (v1.10) : au verso par défaut (réglable) ; « Lire aussi le recto » pour les cartes JP → FR
  useEffect(() => {
    if (!item || !parsed) return
    if (s?.revealed) {
      if (state.settings.speakBack ?? true) void speak(parsed.dir === 'c' && cloze ? cloze.sentence.kana : parsed.dir === 'f' && formC ? formC.kana : item.kana || item.jp)
    } else if (parsed.dir === 'r' && state.settings.autoPlay && !blockOn.current) void speak(item.kana || item.jp)
  }, [cardKey, s?.revealed]) // eslint-disable-line

  // Raccourcis clavier (PC) : espace = retourner, 1-5 = noter, Z = annuler
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      const st = useStore.getState().session
      if (!st || st.finished) return
      if (st.pause) {
        // pause entre deux manches : Entrée = continuer, Échap = arrêter
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          continueRound()
        } else if (e.key === 'Escape') stopRounds()
        return
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (st.filter.exo && st.revealed) rate(exoRating.current)
        else if (!st.revealed && (!blockOn.current || sayRef.current)) reveal()
      } else if (st.revealed && '12345'.includes(e.key) && e.key.length === 1) rate(Number(e.key) as Rating)
      else if (e.key.toLowerCase() === 'z') undo()
      else if (e.key === 'Escape') endSession()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [reveal, rate, undo, endSession, continueRound, stopRounds])

  if (!s) return null
  const pct = s.total ? Math.min(1, s.done / s.total) : 1

  // ── Pause entre deux manches
  if (s.pause) {
    const n = s.answered - s.roundFrom.answered
    const f = s.forgot - s.roundFrom.forgot
    const h = (s.hard ?? 0) - (s.roundFrom.hard ?? 0)
    const missedHere = s.missed.slice(s.roundFrom.missed)
    const left = s.later.length
    return (
      <motion.div className="study neon on-bay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <BayBackdrop />
        <div className="study-top">
          <button className="icon-btn" onClick={stopRounds} aria-label="Arrêter">{Icon.close()}</button>
          <div className="study-progress"><motion.i animate={{ width: `${pct * 100}%` }} /></div>
          <button className="icon-btn" onClick={undo} disabled={!s.undo} aria-label="Annuler">{Icon.undo()}</button>
        </div>
        <div className="summary rm-summary">
          <span className="rm-caps tnum">{s.loop ? `Tour ${s.round}` : `Manche ${s.round} sur ${s.rounds}`}</span>
          <RoundMemory before={s.roundFrom.known} roundKeys={(s.answeredKeys ?? []).slice(s.roundFrom.keys ?? 0)} />
          {f === 0 && h === 0 && n > 0 && <span className="rm-clean">Sans faute ✓</span>}
          {missedHere.length > 0 && (
            <div className="rm-recall">
              <span className="rm-recall-title">À revoir</span>
              {missedHere.slice(0, 6).map((k) => {
                const it = byId.get(parseCardId(k).itemId)
                return it ? <span key={k} className="rm-chip"><b className="jp">{it.jp}</b> {it.fr.split(/[;,(]/)[0].trim()}</span> : null
              })}
            </div>
          )}
          <button className="btn block" style={{ marginTop: 10 }} onClick={continueRound}>{s.loop ? 'Encore un tour' : `Continuer · manche ${s.round + 1}`}</button>
          <button className="btn plain block" onClick={stopRounds}>Arrêter pour l'instant</button>
          <p className="muted small" style={{ margin: 0 }}>{s.loop ? 'Tes phrases tournent en boucle : les dernières apprises reviennent dans les prochains tours.' : `Encore ${left} carte${left > 1 ? 's' : ''}. Si tu arrêtes, elles t'attendront à la prochaine séance.`}</p>
        </div>
      </motion.div>
    )
  }

  // ── Fin de séance
  if (s.finished || !cardKey || !item) {
    const day = dayKey(today)
    const st = streaks(state, now)
    const acc = accuracyPct(s.answered, s.forgot, s.hard ?? 0)
    const mins = Math.max(1, Math.round((now - s.start) / 60000))
    const lv = levelFromXp(totalXp(state))
    const met = dayTotal(state, day).n >= state.settings.goal
    const deferred = s.filter.free || s.practice ? 0 : countDue(state, items, s.filter, now).deferred
    const prog = computeProgress(state, items)
    const est = estimateLevel(prog.wordsKnownR)
    const toNext = est.next ? Math.max(0, est.next.at - prog.wordsKnownR) : 0
    // v1.26 : séance normale terminée → le grand résumé (anneaux, courbes, objectif N4)
    if (!s.practice && s.answered > 0)
      return (
        <Recap
          s={s} acc={acc} mins={mins} deferred={deferred}
          onEnd={endSession}
          onRetry={() => startSession({ ...ALL, scope: 'practice', keys: s.missed }, 0)}
          onMoreReviews={() => startSession({ ...s.filter, moreReviews: 10 }, s.extra, { typeTr: s.typeTr })}
          onMoreCards={() => startSession(s.filter, s.extra + 10, { typeTr: s.typeTr })}
        />
      )
    return (
      <motion.div className="study neon on-bay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <BayBackdrop />
        <div className="study-top">
          <button className="icon-btn" onClick={endSession} aria-label="Fermer">{Icon.close()}</button>
          <div className="study-progress"><i style={{ width: '100%' }} /></div>
        </div>
        <div className="summary">
          {s.practice && s.answered > 0 ? (
            <>
              <motion.div className="emoji" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>🏋️</motion.div>
              <h2 style={{ margin: 0, fontSize: 30, letterSpacing: '-0.02em' }}>Entraînement terminé</h2>
              <p className="muted" style={{ margin: 0, maxWidth: 320 }}>
                {s.missed.length > 0 ? 'Les cartes ratées sont retenues dans tes points faibles et reviendront bientôt.' : 'Aucun raté : bravo !'}
              </p>
              <div className="stat-grid">
                <div className="stat"><b>{s.answered}</b><span>réponses</span></div>
                <div className="stat"><b>{acc}%</b><span>retenues</span></div>
                <div className="stat"><b>+{s.xp}</b><span>XP</span></div>
              </div>
              {(s.bestCombo ?? 0) >= 5 && <p className="combo-line">🔥 Meilleur combo : <b className="tnum">{s.bestCombo}</b> bonnes réponses d'affilée</p>}
              <Missed keys={s.missed} onRetry={() => startSession({ ...ALL, scope: 'practice', keys: s.missed }, 0)} />
              <button className="btn block" style={{ marginTop: 14 }} onClick={endSession}>Terminer</button>
              <button className="btn plain block" onClick={() => startSession(s.filter, s.extra, { typeTr: s.typeTr })}>Recommencer</button>
            </>
          ) : s.answered === 0 ? (
            <>
              <motion.div className="emoji" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>✨</motion.div>
              <h2 style={{ margin: 0, fontSize: 28 }}>{s.practice || s.filter.free ? 'Aucune carte avec ces choix' : 'Rien à réviser pour l\'instant'}</h2>
              <p className="muted" style={{ maxWidth: 320 }}>
                {s.practice
                  ? 'Tu n\'as pas encore vu de cartes dans cette catégorie. Essaie « Nouvelles cartes » pour les découvrir.'
                  : s.filter.free
                    ? 'Il n\'y a rien à revoir ni de nouvelle carte ici. Essaie « S\'entraîner » ou une autre catégorie.'
                    : 'Tes révisions sont à jour. Tu peux apprendre quelques cartes de plus, ou revenir plus tard.'}
              </p>
              {!s.practice && !s.filter.free && <button className="btn" onClick={() => startSession(s.filter, s.extra + 10)}>Apprendre 10 cartes de plus</button>}
              <button className="btn plain" onClick={endSession}>Fermer</button>
            </>
          ) : (
            <>
              <motion.div className="emoji" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>{acc >= 80 ? '🎉' : '💪'}</motion.div>
              <h2 style={{ margin: 0, fontSize: 30, letterSpacing: '-0.02em' }}>Séance terminée</h2>
              <p className="muted" style={{ margin: 0 }}>
                {met ? `Objectif du jour atteint · série de ${st.current} jour${st.current > 1 ? 's' : ''} 🔥` : `Encore ${Math.max(0, state.settings.goal - dayTotal(state, day).n)} cartes pour ton objectif du jour`}
              </p>
              <div className="stat-grid">
                <div className="stat"><b>{s.answered}</b><span>cartes</span></div>
                <div className="stat"><b>{acc}%</b><span>retenues</span></div>
                <div className="stat"><b>+{s.xp}</b><span>XP</span></div>
              </div>
              {(s.bestCombo ?? 0) >= 5 && <p className="combo-line">🔥 Meilleur combo : <b className="tnum">{s.bestCombo}</b> bonnes réponses d'affilée</p>}
              <div className="sum-prog">
                <div className="row spread small"><b>Niveau {lv.level}</b><span className="muted tnum">{lv.next - totalXp(state)} XP avant le niveau {lv.level + 1}</span></div>
                <div className="bar thin"><i style={{ width: `${Math.round(lv.pct * 100)}%` }} /></div>
                {est.next && (
                  <div className="row spread small" style={{ marginTop: 10 }}>
                    <b>{est.milestone.label}</b>
                    <span className="muted tnum">encore {toNext} mot{toNext > 1 ? 's' : ''} pour « {est.next.label} »</span>
                  </div>
                )}
                {est.next && <div className="bar thin"><i style={{ width: `${Math.round(est.pct * 100)}%` }} /></div>}
              </div>
              <Missed keys={s.missed} onRetry={() => startSession({ ...ALL, scope: 'practice', keys: s.missed }, 0)} />
              <p className="muted small" style={{ margin: 0 }}>
                {mins} min{s.newSeen > 0 ? ` · ${s.newSeen} nouvelle${s.newSeen > 1 ? 's' : ''} carte${s.newSeen > 1 ? 's' : ''} découverte${s.newSeen > 1 ? 's' : ''}` : ''}
                {deferred > 0 ? ` · ${deferred} révision${deferred > 1 ? 's' : ''} reportée${deferred > 1 ? 's' : ''} à demain` : ''}
                {s.later.length > 0 ? ` · ${s.later.length} carte${s.later.length > 1 ? 's' : ''} gardée${s.later.length > 1 ? 's' : ''} pour ta prochaine séance` : ''}
              </p>
              <button className="btn block" style={{ marginTop: 10 }} onClick={endSession}>Terminer</button>
              {deferred > 0 && (
                <button className="btn plain block" onClick={() => startSession({ ...s.filter, moreReviews: 10 }, s.extra, { typeTr: s.typeTr })}>Encore 10 révisions</button>
              )}
              <button className="btn plain block" onClick={() => startSession(s.filter, s.extra + 10, { typeTr: s.typeTr })}>{deferred > 0 ? 'Découvrir 10 nouvelles cartes' : 'Encore 10 cartes'}</button>
            </>
          )}
        </div>
      </motion.div>
    )
  }

  // v1.44 — mode Exercice : son propre écran, et un seul bouton « Suivant » après la réponse
  if (exo && (sb || !blocksReady))
    return (
      <ExoScreen
        it={item} sb={sb} exo={exo} cardKey={cardKey!} seed={(state.cards[cardKey!]?.r ?? 0) + hashId(item.id)}
        noRo={noRo} pct={pct} round={s.round} result={s.revealed ? blockRes ?? { rating: 1, note: 'À revoir' } : null}
        onAnswer={(r) => { setBlockRes(r); reveal() }}
        onNext={() => rate(exoRating.current)}
        onClose={endSession}
      />
    )

  const isNew = card!.s === 'new'
  const shiny = shinyBefore(state.ach, cardKey!, dayKey(today), isNew)
  const stageLabel = s.practice ? 'Entraînement' : isNew ? 'Nouvelle' : card!.s === 'review' ? 'Révision' : 'En cours'
  const posName = item.kind === 'word' ? POS_LABEL[item.pos] ?? item.pos : 'Phrase'
  const eyebrow = sayOn ? 'Dis-la de mémoire'
    : sb ? (s.revealed ? `Phrase · ${item.lvl}` : 'Phrase à trous')
    : s.revealed ? `${posName} · ${item.lvl}`
    : parsed!.dir === 'p' ? `Dis-le en japonais${item.kind === 'word' ? ' · ' + posName : ''}`
    : `${item.kind === 'sentence' ? 'Phrase' : 'Mot'} · ${stageLabel}`
  const typingOn = false // v1.19 : cartes à retourner, rien à écrire
  const trOn = s.typeTr && parsed!.dir === 'r' && !sb
  const remaining = s.queue.length + s.learn.length
  // note suggérée par la vérification d'une réponse écrite
  const suggested: Rating | null =
    blockRes ? blockRes.rating : typed && typed.script !== 'vide' ? (typed.ok ? 4 : 1) : tr && tr.verdict !== 'vide' ? (tr.verdict === 'ok' ? 4 : tr.verdict === 'close' ? 3 : 1) : null

  return (
    <motion.div className="study neon on-bay" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
      <BayBackdrop />
      <div className="study-top">
        <button className="icon-btn" onClick={endSession} aria-label="Fermer">{Icon.close()}</button>
        <div className="study-progress"><motion.i animate={{ width: `${pct * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} /></div>
        <span className="study-count tnum">{remaining + 1}</span>
        <button className="icon-btn" onClick={undo} disabled={!s.undo} aria-label="Annuler">{Icon.undo()}</button>
      </div>
      <div className="study-meta">
        {s.warm.includes(cardKey!) && <span className="chip accent">📝 Échauffement</span>}
        {s.rounds > 1 && <span className="chip accent tnum">Manche {s.round}/{s.rounds}</span>}
        {lapses > 0 && <span className={'chip tnum ' + (lapses >= 3 ? 'warn' : 'miss-chip')}>🔥 raté {lapses} fois</span>}
        <ComboBadge combo={s.combo ?? 0} extra={cardComboBonus((s.combo ?? 0) + 1) ? `+${cardComboBonus((s.combo ?? 0) + 1)} XP` : undefined} />
        {isNew && !s.practice && parsed!.dir === 'r' && !s.revealed && (
          <button className="known-btn" onClick={markKnown}>Je connais déjà</button>
        )}
      </div>

      <div className="eyebrow">{eyebrow}</div>

      <div
        className={'stage' + (swipeOn ? ' swipeable' : '')}
        onClick={() => !s.revealed && (!sb || sayOn) && reveal()}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {swipeOn && (
          <>
            <div className="swipe-tag left" style={{ opacity: Math.min(1, Math.max(0, -dx - 20) / 85) }}>😣 Oublié</div>
            <div className="swipe-tag right" style={{ opacity: Math.min(1, Math.max(0, dx - 20) / 85) }}>Bien 🙂</div>
          </>
        )}
        <div className={'swipe-wrap' + (shiny ? ' shiny' : '')} style={dx ? { transform: `translateX(${dx * 0.6}px) rotate(${dx / 40}deg)`, transition: 'none' } : undefined}>
        {shiny && <span className="shiny-tag">Shiny · ×{shiny === 'lucky' ? SHINY_MULT : COLLECTION_MULT} XP</span>}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={cardKey}
            className="flip"
            initial={{ x: 60, opacity: 0, rotateY: 0 }}
            animate={{ x: 0, opacity: 1, rotateY: s.revealed ? 180 : 0 }}
            exit={{ x: -70, opacity: 0, transition: { duration: 0.18 } }}
            transition={{ rotateY: { type: 'spring', stiffness: 220, damping: 24 }, x: { type: 'spring', stiffness: 300, damping: 30 }, opacity: { duration: 0.2 } }}
          >
            {cloze ? (
              <>
                <ClozeFront it={item} cz={cloze} />
                <ClozeBack it={item} cz={cloze} typed={typed} extras={<Extras it={item} cardKey={`${item.id}:r`} ctx={[]} lapses={lapses} />} />
              </>
            ) : formC ? (
              <>
                <FormFront it={item} c={formC} aid={wordAid} />
                <FormBack it={item} c={formC} typed={typed} noRo={touched !== undefined && !wordAid.ro} extras={<Extras it={item} cardKey={`${item.id}:r`} ctx={[]} lapses={lapses} />} />
              </>
            ) : sb && sayOn ? (
              <>
                <SayFront it={item} />
                <SayBack it={item} sb={sb} noRo={noRo} />
              </>
            ) : sb ? (
              <>
                {s.revealed ? <div className="face front" />
                  : <GapCard key={cardKey} it={item} sb={sb} seed={(state.cards[cardKey!]?.r ?? 0) + hashId(item.id)} onDone={(r) => { setBlockRes(r); reveal() }} />}
                <Back it={item} dir="r" typed={null} tr={null} banner={blockRes} noRo={noRo} extras={<Extras it={item} cardKey={`${item.id}:r`} ctx={ctx} lapses={lapses} />} />
              </>
            ) : (
              <>
                <Front it={item} dir={parsed!.dir === 'r' ? 'r' : 'p'} reading={state.settings.reading} typing={typingOn} aid={aid} noRo={noRo} wordAid={wordAid} memo={item.kind !== 'sentence' ? state.cards[`${item.id}:r`]?.m : undefined} />
                <Back it={item} dir={parsed!.dir === 'r' ? 'r' : 'p'} typed={typed} tr={tr} noRo={noRo} chips={item.kind !== 'sentence' && parsed!.dir === 'p' ? <WordChips it={item} aid={wordAid} only={['ro']} /> : null} extras={<Extras it={item} cardKey={`${item.id}:r`} ctx={ctx} lapses={lapses} />} />
              </>
            )}
          </motion.div>
        </AnimatePresence>
        </div>
      </div>

      <div className="study-bottom">
        {!s.revealed && sb && !sayOn ? null : !s.revealed && cloze ? (
          <form
            className="typing-form"
            onSubmit={(e) => {
              e.preventDefault()
              setTyped(checkCloze(item, cloze, draft))
              reveal()
            }}
          >
            <input
              key={cardKey}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Le mot caché, en kana ou en rōmaji"
              autoFocus
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-label="Le mot caché"
            />
            <button className="btn" type="submit">Vérifier</button>
            <button className="known-btn" type="button" onClick={() => { setTyped(null); reveal() }}>Je ne sais pas — voir la réponse</button>
          </form>
        ) : !s.revealed && formC ? (
          <form
            className="typing-form"
            onSubmit={(e) => {
              e.preventDefault()
              setTyped(checkForm(formC, draft))
              reveal()
            }}
          >
            <input
              key={cardKey}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="La forme, en kana ou en rōmaji"
              autoFocus
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-label="La forme demandée"
            />
            <button className="btn" type="submit">Vérifier</button>
            <button className="known-btn" type="button" onClick={() => { setTyped(null); reveal() }}>Je ne sais pas — voir la réponse</button>
          </form>
        ) : !s.revealed && trOn ? (
          <form
            className="typing-form"
            onSubmit={(e) => {
              e.preventDefault()
              setTr(checkTranslation(item, draft))
              reveal()
            }}
          >
            <textarea
              key={cardKey}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  setTr(checkTranslation(item, draft))
                  reveal()
                }
              }}
              placeholder={item.kind === 'sentence' ? 'Écris la traduction en français…' : 'Écris le sens en français…'}
              rows={item.kind === 'sentence' ? 2 : 1}
              autoCapitalize="sentences"
              autoComplete="off"
              enterKeyHint="go"
              aria-label="Ta traduction"
            />
            <button className="btn" type="submit">Vérifier</button>
            <button className="known-btn" type="button" onClick={() => { setTr(null); reveal() }}>Je ne sais pas — voir la réponse</button>
          </form>
        ) : !s.revealed && typingOn ? (
          <form
            className="typing-form"
            onSubmit={(e) => {
              e.preventDefault()
              setTyped(checkTyped(item, draft))
              reveal()
            }}
          >
            <input
              key={cardKey}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="konnichiwa / こんにちは"
              autoFocus
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-label="Ta réponse"
            />
            <button className="btn" type="submit">Vérifier</button>
            <button className="known-btn" type="button" onClick={() => { setTyped(null); reveal() }}>Je ne sais pas — voir la réponse</button>
          </form>
        ) : !s.revealed ? (
          <button className="pill-btn show-btn" onClick={reveal}>Afficher la réponse</button>
        ) : (
          <>
          {swipeOn && s.answered < 2 && !s.practice && <div className="swipe-hint">↔ Glisse la carte : à droite « Bien », à gauche « Oublié »</div>}
          <div className="rate-dock">
            {([1, 2, 3, 4, 5] as Rating[]).map((r) => (
              <button key={r} className={`rate2 r${r}` + (suggested === r ? ' suggest' : '')} onClick={() => rate(r)} aria-label={RATING_LABELS[r]} title={s.practice ? RATING_LABELS[r] : `${RATING_LABELS[r]} · prochaine fois : ${labels?.[r]}`}>
                <span className="orb">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{RATE_ICON[r]}</svg>
                </span>
              </button>
            ))}
          </div>
          </>
        )}
      </div>
    </motion.div>
  )
}
