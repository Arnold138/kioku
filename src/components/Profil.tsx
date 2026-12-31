// v1.73 — « Mon vrai niveau » dans Progrès, et le petit « i » d'une journée. Calculs : lib/profile.ts.
import { useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { Sheet } from './ui'
import { fmtHours } from '../lib/jtime'
import type { DayBilan, Talk } from '../lib/bilan'
import type { TalkDigest } from '../lib/talks'
import type { KaiwaMemory } from '../lib/kaiwa/memory'
import type { Jlpt } from '../lib/kaiwa/level'
import { oralLevel, type OralLevel } from '../lib/kaiwa/oralLevel'
import { CRITERIA } from '../lib/kaiwa/estimate'
import { sceneById } from '../lib/kaiwa/scenes'
import * as P from '../lib/profile'

const pct = (x: number) => `${Math.round(x * 100)} %`
/** Largeur d'une barre : sans l'espace de « 79 % », que le navigateur refuserait. */
const wide = (x: number) => ({ width: `${Math.max(0, Math.min(1, x)) * 100}%` })
/** Une particule n'est jamais sûre à 100 % : Sora laisse passer des fautes. */
const about = (x: number) => Math.min(95, Math.round(x * 20) * 5)
const num = (n: number) => n.toLocaleString('fr-FR')
const dec = (n: number) => (Math.round(n * 10) / 10).toLocaleString('fr-FR')
const time = (min: number) => fmtHours(Math.round(min)).replace(/ /g, '\u00a0')
const s = (n: number) => (n > 1 ? 's' : '')
const day = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const Jp = ({ children }: { children: ReactNode }) => <b className="jp" lang="ja">{children}</b>

/** Le petit « i » d'une partie : comment le chiffre est calculé, et ce qu'il ne dit pas. */
function Part({ title, info, children }: { title: string; info: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="pf-part">
      <div className="pf-top">
        <h3>{title}</h3>
        <button className="pf-i" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Comment c'est calculé : ${title}`}><i>i</i></button>
      </div>
      {open && <p className="pf-how">{info}</p>}
      {children}
    </section>
  )
}

/** Une ligne par compétence, sur le chemin N5 → N4 → N3. */
function Ladder({ rs, find }: { rs: P.Rung[]; find?: boolean }) {
  const rows: Array<[string, (r: P.Rung) => number]> = [['Mots reconnus', (r) => r.see], ...(find ? [['Mots retrouvés seul', (r: P.Rung) => r.find] as [string, (r: P.Rung) => number]] : []), ['Parler', (r) => r.talk]]
  return (
    <div className="pf-ladder">
      {rows.map(([name, of]) => (
        <div key={name} role="img" aria-label={`${name} : ${rs.map((r) => `${r.j} ${pct(of(r))}`).join(', ')}`}>
          <span>{name}</span>
          <div className="pf-track">{rs.map((r) => <i key={r.j}><em style={wide(of(r))} /><small className="tnum">{r.j} · {pct(of(r))}</small></i>)}</div>
        </div>
      ))}
    </div>
  )
}

function Meter({ label, value, right, sub }: { label: ReactNode; value: number; right: string; sub?: ReactNode }) {
  return (
    <div className="pf-meter">
      <div><span>{label}</span><b className="tnum">{right}</b></div>
      <div className="bar thin" aria-hidden="true"><i style={wide(value)} /></div>
      {sub && <small>{sub}</small>}
    </div>
  )
}

const TREND: Record<P.Habit['trend'], string> = { more: 'plus souvent', same: 'toujours là', less: 'moins souvent', gone: 'plus entendue', new: 'nouvelle' }

function HabitRow({ h }: { h: P.Habit }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="pf-habit">
      <button onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="grow">{h.title}<small>{h.n} fois, dans {h.talks} conversation{s(h.talks)} · {TREND[h.trend]}</small></span>
        <span className={'chev' + (open ? ' open' : '')} aria-hidden="true">›</span>
      </button>
      {open && (
        <div className="pf-fix">
          {h.tip && <><p>{h.tip.rule}</p><p><s className="jp" lang="ja">{h.tip.bad}</s> <Jp>{h.tip.good}</Jp></p></>}
          <p><small>Chez toi, le {day(h.last)}</small><s className="jp" lang="ja">{h.ex.said}</s> <Jp>{h.ex.ok}</Jp></p>
        </div>
      )}
    </div>
  )
}

const WAYS: Array<[P.Way, string]> = [['up', 'Ça progresse'], ['same', 'Ça ne bouge pas'], ['down', 'Ça recule']]

interface Data { rs: P.Rung[]; steps: P.WordSteps[]; oral: Record<Jlpt, OralLevel>; mem: P.MemoryPart; dr: P.Drive; all: P.TalkStats | null; now: P.TalkStats | null; habits: P.Habit[]; moves: P.Move[] }

/** Ce que ses jours montrent, dans les deux sens. */
function driveFacts(d: P.Drive): { plus: string[]; minus: string[] } {
  const plus: string[] = [], minus: string[] = []
  ;(d.days >= 18 ? plus : minus).push(`${d.days} jours sur 28 avec Kioku (${d.daysBefore} les 28 jours d'avant).`)
  if (d.minBefore >= 1) (d.min >= d.minBefore ? plus : minus).push(`${time(d.min)} par jour en moyenne, contre ${time(d.minBefore)} avant.`)
  if (d.run >= 3) plus.push(`${d.run} jours d'affilée en ce moment.`)
  if (d.gap >= 3) minus.push(`Une pause de ${d.gap} jours ce mois-ci.`)
  else if (d.gap > 0) plus.push(`Tu reviens vite : jamais plus de ${d.gap} jour${s(d.gap)} sans pratiquer.`)
  if (d.talks >= 8) plus.push(`${d.talks} conversations avec Sora en 28 jours : tu vas vers ce qui est le plus dur.`)
  if (d.fresh || d.freshBefore) (d.fresh >= d.freshBefore ? plus : minus).push(`${Math.round(d.fresh)} cartes nouvelles par semaine, contre ${Math.round(d.freshBefore)} avant.`)
  if (d.free !== null && d.free >= 0.5) minus.push(`${pct(d.free)} de tes dernières conversations sont en discussion libre : c'est ton terrain connu.`)
  if (!d.exams) minus.push("Aucun examen blanc passé dans Kioku : tu n'es pas encore allé te tester.")
  return { plus, minus }
}

function ProfilSheet({ open, onClose, d, talks, today }: { open: boolean; onClose: () => void; d: Data; talks: Talk[]; today: number }) {
  const { state, items } = useStore()
  const [more, setMore] = useState(false)
  const v = P.verdict(d.rs)
  const all = d.steps[0]
  const n5 = d.oral[v.j]
  const parts = P.particles(talks)
  const strong = parts.filter((p) => p.pct >= 0.85)
  const weak = parts.filter((p) => p.pct < 0.85)
  const forms = P.ownForms(talks)
  const never = n5.forms.filter((f) => f.n === 0).slice(0, 5)
  const unsaid = P.unsaidWords(state, items, talks, today)
  const gone = d.habits.filter((h) => h.trend === 'gone')
  const live = d.habits.filter((h) => h.trend !== 'gone' && h.n >= 2)
  const top = live.find((h) => h.tip)
  const { plus, minus } = driveFacts(d.dr)
  const next = d.rs.find((r) => r.j === v.next)
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="bl pf">
        <div>
          <span className="caps-label">Mon vrai niveau</span>
          <h2 className="pf-title">{v.title}.</h2>
        </div>
        <Part title="Où tu en es" info="Ton niveau est celui de ton point le plus faible, pas la moyenne. Mots reconnus : ceux dont tu te souviens sans doute aujourd'hui, comptés d'après tes vraies réponses du mois. Parler : mots connus et dits, tournures sorties seul, bonnes conversations. Le JLPT teste aussi la grammaire écrite, la lecture et l'écoute, mais jamais la parole : ce n'est donc pas une note au JLPT.">
          <Ladder rs={d.rs} find />
        </Part>

        {d.moves.length > 0 && (
          <Part title="Tes progrès" info="Pour Sora : tes 10 dernières conversations contre les 10 d'avant. Pour les cartes et le temps : les 28 derniers jours contre les 28 d'avant. Un petit écart compte comme « ne bouge pas ». Une scène de voyage appelle des phrases plus courtes qu'une discussion libre.">
            {WAYS.map(([w, name]) => {
              const list = d.moves.filter((m) => m.way === w)
              return list.length > 0 && (
                <div key={w} className={'pf-moves ' + w}>
                  <b>{name}</b>
                  {list.map((m) => <div key={m.k}><span className="grow">{m.label}</span><span className="tnum"><small>{m.before} →</small> <b>{m.now}</b></span></div>)}
                </div>
              )
            })}
          </Part>
        )}

        <Part title="Du mot vu au mot dit" info="Compte strict, oublis probables retirés, donc plus bas que « mots retenus ». Les mots dits sont ceux de tes propres phrases avec Sora depuis le 24 décembre : ni les idées lues, ni les phrases répétées. Un mot court en kana peut ne pas être repéré.">
          <Meter label="Tu le reconnais" value={1} right={num(all.see)} />
          <Meter label="Tu le retrouves depuis le français" value={all.find / Math.max(1, all.see)} right={num(all.find)} />
          <Meter label="Tu l'as déjà dit à Sora" value={all.say / Math.max(1, all.see)} right={num(all.say)} />
          {all.say < all.find * 0.6 && <p className="bl-sub">C'est ton plus gros écart : beaucoup de mots sont dans ta tête, mais ne sortent pas encore quand tu parles.</p>}
        </Part>

        {d.now && (
          <Part title="À l'oral" info={`Mesuré sur tes ${d.now.talks} dernières conversations (${d.now.jp} phrases). « Sans correction » est un peu flatteur : Sora laisse passer des fautes, et en invente parfois. Les 5 notes viennent de Sora, qui parle lentement et s'adapte à toi : un Japonais dans la rue sera plus dur à comprendre.`}>
            <div className="pf-nums">
              <div><b className="tnum">{pct(d.now.right)}</b><small>de phrases sans correction</small></div>
              <div><b className="tnum">{dec(d.now.len)}</b><small>signes par phrase, plutôt {d.now.len < 12 ? 'court' : 'long'}</small></div>
              <div><b className="tnum">{pct(d.now.fr)}</b><small>de passages en français</small></div>
              <div><b className="tnum">{d.now.note === null ? '—' : dec(d.now.note)}</b><small>sur 20, note de Sora</small></div>
            </div>
            {d.now.marks && CRITERIA.map((c, i) => <Meter key={c} label={c} value={d.now!.marks![i] / 4} right={`${dec(d.now!.marks![i])}/4`} />)}
          </Part>
        )}

        {live.length > 0 && (
          <Part title="Les fautes que tu fais" info="Les corrections de tes conversations, rangées par habitude. « Plus souvent » ou « moins souvent » compare tes 10 dernières conversations aux 10 d'avant, pour le même nombre de phrases. Touche une ligne pour la règle et ton exemple.">
            <div>{(more ? live : live.slice(0, 5)).map((h) => <HabitRow key={h.k} h={h} />)}</div>
            {live.length > 5 && <button className="bl-more" onClick={() => setMore(!more)}>{more ? 'Réduire' : `Voir les ${live.length - 5} autres`}</button>}
            {weak.length > 0 && <p className="bl-sub">Tes particules les moins sûres : {weak.slice().reverse().map((p, i) => <span key={p.p}>{i > 0 && ', '}<Jp>{p.p}</Jp> (juste environ {about(p.pct)} fois sur 100)</span>)}.</p>}
          </Part>
        )}

        {(strong.length > 0 || forms.length > 0 || gone.length > 0) && (
          <Part title="Ce que tu réussis" info="Tournures sorties toutes seules et justes dans au moins 3 conversations. Particules : au moins 10 emplois, avec environ 85 % ou plus de justes. « Plus entendue » : une faute d'avant, absente de tes 10 dernières conversations. Elle peut revenir.">
            {strong.length > 0 && <p className="bl-sub">Particules sûres : {strong.map((p, i) => <span key={p.p}>{i > 0 && ', '}<Jp>{p.p}</Jp> ({about(p.pct)} %)</span>)}.</p>}
            {forms.length > 0 && <div className="bl-chips">{forms.slice(0, 10).map(({ form }) => <span key={form.id}><b className="jp" lang="ja">{form.jp}</b><small>{form.fr}</small></span>)}</div>}
            {gone.length > 0 && <p className="bl-sub">Fautes plus entendues récemment : {gone.map((h) => h.title.split(',')[0]).join(' · ')}.</p>}
          </Part>
        )}

        <Part title="Ta mémoire" info={`Sur tes ${num(d.mem.answers)} réponses des 28 derniers jours ; « Difficile » compte pour 35 %. Une carte est solide quand elle tient 3 semaines ou plus. Fragile : moins de 80 % de chances de t'en souvenir aujourd'hui.`}>
          <div className="pf-nums">
            <div><b className="tnum">{d.mem.now === null ? '—' : pct(d.mem.now)}</b><small>de réponses justes</small></div>
            <div><b className="tnum">{num(d.mem.stable)}</b><small>cartes solides</small></div>
            <div><b className="tnum">{num(d.mem.fragile)}</b><small>cartes fragiles</small></div>
          </div>
          {d.mem.now !== null && <p className="bl-sub">{d.mem.now >= 0.88 ? 'Ta mémoire tient très bien le rythme.' : d.mem.now >= 0.75 ? "Correct, mais sous les 90 % visés : tu oublies un peu plus que prévu. Revoir les fragiles compte plus que d'ajouter beaucoup de cartes." : 'Tu oublies trop pour le rythme actuel : moins de nouvelles cartes pendant une semaine aiderait.'}</p>}
        </Part>

        <Part title={`Ta motivation : ${d.dr.word.toLowerCase()}`} info="L'app ne lit pas dans ta tête : elle regarde ce que tu fais. Régularité, temps, retour après une pause, envie de nouveau. L'immersion que tu ajoutes à la main n'est pas comptée ici.">
          {plus.length > 0 && <div className="pf-facts"><b>Ce qui la montre</b>{plus.map((x) => <p key={x}>{x}</p>)}</div>}
          {minus.length > 0 && <div className="pf-facts"><b>Là où elle manque</b>{minus.map((x) => <p key={x}>{x}</p>)}</div>}
        </Part>

        <Part title="Ce qui te ferait le plus monter" info="Choisi d'après tes plus gros manques. Les mots sont bien sus dans tes cartes mais jamais sortis avec Sora ; la liste change chaque jour.">
          {unsaid.length > 0 && <div className="pf-do"><b>1. Fais sortir des mots que tu sais déjà</b><div className="bl-chips">{unsaid.map((w) => <span key={w.id}><b className="jp" lang="ja">{w.jp}</b><small>{w.kana !== w.jp ? `${w.kana} · ` : ''}{w.fr.split(/[,;(]/)[0].trim()}</small></span>)}</div></div>}
          {never.length > 0 && <div className="pf-do"><b>2. Essaie des tournures {v.j} jamais sorties</b><div className="bl-chips">{never.map(({ form }) => <span key={form.id}><b className="jp" lang="ja">{form.jp}</b><small>{form.fr}</small></span>)}</div></div>}
          {top?.tip && <div className="pf-do"><b>3. Une seule faute à la fois</b><p>{top.tip.title}. {top.tip.rule}</p></div>}
          {next && v.next && <p className="bl-sub">Pour le {v.next}, il te reste environ {num(d.steps.find((x) => x.j === v.next)!.total - d.steps.find((x) => x.j === v.next)!.see)} mots à apprendre sur {num(d.steps.find((x) => x.j === v.next)!.total)}.</p>}
        </Part>

        <p className="bl-foot">Pas mesuré, donc pas noté : lire des kanji sans aide, écouter de vrais Japonais à vitesse normale, écrire. Une vraie conversation ou un examen blanc te le dira mieux que l'app.</p>
      </div>
    </Sheet>
  )
}

/** La carte dans Progrès. */
export function ProfilCard({ talks, digests, mem, today }: { talks: Talk[]; digests: TalkDigest[] | null; mem: KaiwaMemory; today: number }) {
  const { state, items } = useStore()
  const [open, setOpen] = useState(false)
  const d = useMemo((): Data | null => {
    const o = (j: Jlpt) => oralLevel(state, items, mem.sessions, digests, j)
    const N5 = o('N5'), N4 = o('N4'), N3 = o('N3')
    // les conversations lues par une version plus ancienne sont relues d'abord : pas de faux chiffres en attendant
    if (!N5 || !N4 || !N3 || digests!.some((g) => !g.x)) return null
    const oral = { N5, N4, N3 }
    const steps = P.wordSteps(state, items, talks, today)
    const mp = P.memoryPart(state, today)
    const dr = P.drive(state, talks, today)
    return { rs: P.rungs(steps, oral), steps, oral, mem: mp, dr, all: P.talkStats(talks), now: P.talkStats(P.spans(talks)[0]), habits: P.habits(talks), moves: P.moves(state, talks, mp, dr, today) }
  }, [state.cards, state.daily, state.ach, items, mem, digests, talks, today]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return (
    <section className="glass-card bl" aria-label="Mon vrai niveau">
      <span className="caps-label">Mon vrai niveau</span>
      <p className="bl-sub" style={{ margin: 0 }}>Tes conversations avec Sora ne sont pas encore lues sur cet appareil. Il faut du réseau et la synchronisation, une seule fois.</p>
    </section>
  )
  return (
    <section className="glass-card bl" aria-label="Mon vrai niveau">
      <span className="caps-label">Mon vrai niveau</span>
      <div className="bl-big" style={{ margin: 0 }}>{P.verdict(d.rs).title}.</div>
      <Ladder rs={d.rs} />
      <div className="pf-lines">
        {d.now && <div><span>À l'oral</span><b>{pct(d.now.right)} sans correction</b></div>}
        {d.mem.now !== null && <div><span>Mémoire</span><b>{pct(d.mem.now)} de réponses justes</b></div>}
        <div><span>Motivation</span><b>{d.dr.word}</b></div>
      </div>
      <button className="btn" onClick={() => setOpen(true)}>Voir tout mon profil</button>
      {open && <ProfilSheet open onClose={() => setOpen(false)} d={d} talks={talks} today={today} />}
    </section>
  )
}

/** Le petit « i » d'une journée : ce qui s'est vraiment passé. */
export function DayInfo({ open, onClose, name, dn, b, usual, talks, read }: { open: boolean; onClose: () => void; name: string; dn: number; b: DayBilan; usual: number | null; talks: Talk[]; read: boolean }) {
  return open ? <DaySheet onClose={onClose} name={name} dn={dn} b={b} usual={usual} talks={talks} read={read} /> : null
}

function DaySheet({ onClose, name, dn, b, usual, talks, read }: { onClose: () => void; name: string; dn: number; b: DayBilan; usual: number | null; talks: Talk[]; read: boolean }) {
  const { state, byId } = useStore()
  const d = useMemo(() => P.dayDetail(state, talks, dn), [state, talks, dn])
  const word = (ids: string[]) => ids.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => !!x)
  const first = word(d.firstSaid), missed = word(d.missed)
  const { stats: st, usual: us } = d
  const vs = (now: number, old: number | null | undefined, step: number, low = false) => (old === null || old === undefined ? '' : Math.abs(now - old) < step ? 'comme d\'habitude' : (now > old) !== low ? 'mieux que d\'habitude' : 'moins bien que d\'habitude')
  const [allErrs, setAllErrs] = useState(false)
  const counts = [...new Set(d.errs.map((x) => x.k))].map((k) => ({ k, n: d.errs.filter((x) => x.k === k).length })).sort((x, y) => y.n - x.n)
  return (
    <Sheet open onClose={onClose}>
      <div className="bl pf">
        <div>
          <span className="caps-label">{name}, en détail</span>
          <h2 className="pf-title">{b.total ? <>{time(b.total)} de japonais{usual !== null && Math.abs(b.total - usual) >= 5 ? (b.total > usual ? ', plus que ta moyenne.' : ', moins que ta moyenne.') : '.'}</> : 'Rien de mesuré ce jour-là.'}</h2>
        </div>

        {st && (
          <Part title="À l'oral" info="Comparé à tes 10 conversations d'avant ce jour. « Sans correction » : phrases que Sora n'a pas reprises. Les conversations de moins de 5 phrases ne comptent pas.">
            <div className="pf-nums">
              <div><b className="tnum">{pct(st.right)}</b><small>de phrases sans correction{us && `, ${vs(st.right, us.right, 0.04)}`}</small></div>
              <div><b className="tnum">{dec(st.len)}</b><small>signes par phrase{us && ` (d'habitude ${dec(us.len)})`}</small></div>
              <div><b className="tnum">{pct(st.fr)}</b><small>de passages en français{us && ` (d'habitude ${pct(us.fr)})`}</small></div>
              <div><b className="tnum">{st.jp}</b><small>phrases en japonais</small></div>
            </div>
          </Part>
        )}
        {d.talks.length > 0 && (
          <div className="pf-talks">
            {d.talks.map((t) => (
              <div key={t.at}>
                <span className="grow">{sceneById(t.scene)?.title ?? 'Conversation'}<small>{new Date(t.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {time(Math.max(1, t.sec / 60))}{t.x ? ` · ${t.x.jp} phrase${s(t.x.jp)} · ${t.x.errs.length} faute${s(t.x.errs.length)}` : ''}</small></span>
                <b className="tnum">{t.ev ? <>{t.ev.n}<small>/20</small></> : <small>pas notée</small>}</b>
              </div>
            ))}
          </div>
        )}
        {!read && <p className="bl-sub">Lecture de tes conversations…</p>}

        {(d.good.length > 0 || first.length > 0 || d.firstForms.length > 0 || d.forms.length > 0) && (
          <Part title="Ce qui a marché" info="Mots et tournures sortis de toi-même, sans lire une idée ni répéter Sora. « Première fois » : depuis le 24 décembre, quand Kioku a commencé à garder tes conversations.">
            {d.firstForms.length > 0 && <p>Tournures sorties pour la première fois : {d.firstForms.map((f, i) => <span key={f.id}>{i > 0 && ', '}<Jp>{f.jp}</Jp></span>)}</p>}
            {d.forms.length > 0 && <p className="bl-sub">{d.forms.length} tournure{s(d.forms.length)} sortie{s(d.forms.length)} seul : {d.forms.map((f, i) => <span key={f.id}>{i > 0 && ', '}<Jp>{f.jp}</Jp></span>)}</p>}
            {first.length > 0 && <><b>{first.length} mot{s(first.length)} dit{s(first.length)} pour la première fois</b><div className="bl-said">{first.slice(0, 24).map((w) => <span key={w.id}><b className="jp" lang="ja">{w.jp}</b></span>)}</div></>}
            {d.good.slice(-3).map((g) => <p key={g} className="bl-sub">{g}</p>)}
          </Part>
        )}

        {d.errs.length > 0 && (
          <Part title={`${d.errs.length} faute${s(d.errs.length)} corrigée${s(d.errs.length)}`} info="Ce que tu as dit, puis la bonne phrase. Sora peut mal entendre : si une correction te paraît absurde, ignore-la.">
            <p className="bl-sub">{counts.slice(0, 4).map((c) => `${P.habitName(c.k).split(',')[0]} : ${c.n}`).join(' · ')}</p>
            <div className="pf-errs">{(allErrs ? d.errs : d.errs.slice(0, 6)).map(({ e }, i) => <details key={i}><summary><s className="jp" lang="ja">{e.said}</s><Jp>{e.ok}</Jp></summary>{e.why && <p>{e.why}</p>}</details>)}</div>
            {d.errs.length > 6 && <button className="bl-more" onClick={() => setAllErrs(!allErrs)}>{allErrs ? 'Réduire' : `Voir les ${d.errs.length - 6} autres`}</button>}
          </Part>
        )}

        {d.cards.n > 0 && (
          <Part title="Tes cartes" info="« Difficile » compte pour 35 %. Comparé à tes 28 jours d'avant. Les cartes ratées listées sont celles dont le dernier raté date de ce jour-là.">
            <div className="pf-nums">
              <div><b className="tnum">{d.cards.pct === null ? '—' : pct(d.cards.pct)}</b><small>de réponses justes{d.cards.pct !== null && d.cards.usual !== null && `, ${vs(d.cards.pct, d.cards.usual, 0.04)}`}</small></div>
              <div><b className="tnum">{num(d.cards.n)}</b><small>réponse{s(d.cards.n)}, dont {d.cards.hard} difficile{s(d.cards.hard)} et {d.cards.forgot} oubliée{s(d.cards.forgot)}</small></div>
              <div><b className="tnum">{d.cards.fresh}</b><small>carte{s(d.cards.fresh)} nouvelle{s(d.cards.fresh)}</small></div>
            </div>
            {missed.length > 0 && <><b>À revoir</b><div className="bl-chips">{missed.slice(0, 8).map((w) => <span key={w.id}><b className="jp" lang="ja">{w.jp}</b><small>{w.kind === 'word' ? w.fr.split(/[,;(]/)[0].trim() : w.fr}</small></span>)}</div></>}
          </Part>
        )}
        {b.work && <p className="bl-lever"><b>Pour la prochaine fois.</b> {b.work}</p>}
      </div>
    </Sheet>
  )
}
