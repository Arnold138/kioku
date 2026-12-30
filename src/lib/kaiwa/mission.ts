// v1.48.1 — Kioku 会話 : la mission en direct. Le correcteur dit, phrase par phrase, quels objectifs Arnold vient de servir,
// et Kioku compte. Il repère aussi quand Sora repose une question à laquelle Arnold a déjà répondu.
import { needFor } from './scenes'
import type { Line } from './session'
import { bare } from './struggle'
import { lastTold } from './chat'
import { sameAsk } from './subject'

const JP = /[\u3040-\u30ff\u4e00-\u9fff]/
const sentences = (t: string) => (t.match(/[^。！？!?\n]+/g) ?? []).filter((s) => JP.test(s) && bare(s).length >= 4).length

/** Les objectifs atteints pendant l'appel, d'après le correcteur. */
export class GoalTracker {
  private turns = new Map<number, { said: string; hits: number[] }>()
  constructor(private goals: string[]) {}

  /** `served` : réponse du serveur, une entrée { n: objectif, k: nombre de phrases }. Rend les objectifs atteints. */
  add(turn: number, said: string, served: unknown): number[] {
    const text = bare(said)
    if (Array.isArray(served) && text) {
      const max = Math.max(1, sentences(said))
      const hits = this.goals.map((g, i) => {
        const k = Math.max(0, ...served.filter((x) => Number(x?.n) === i + 1).map((x) => Math.floor(Number(x.k ?? 1)) || 0))
        // raconter demande de vraies phrases : « はい » ne compte pas
        return needFor(g) > 1 && text.length < 4 ? 0 : Math.min(k, max)
      })
      // il reprend la même phrase plus longue : le même tour est remplacé, pas ajouté
      this.turns.set(turn, { said: text, hits })
    }
    return this.done()
  }

  private done(): number[] {
    const seen = new Set<string>()
    const n = this.goals.map(() => 0)
    for (const t of this.turns.values()) {
      if (seen.has(t.said)) continue // la même phrase redite compte une fois
      seen.add(t.said)
      t.hits.forEach((k, i) => { n[i] += k })
    }
    return this.goals.flatMap((g, i) => (n[i] >= needFor(g) ? [i + 1] : []))
  }
}

/** Petites relances qu'on peut redire sans tourner en rond. */
const SMALL = /^(それから|それで|(だれ|誰)と|どうでしたか|どうですか|どうして(ですか)?|そうですか|(ほんとう|ほんと|本当)ですか|いいですか|大丈夫ですか|(なん|何)ですか|あなたは(どうですか)?|(ほか|他)には?)$/

const questions = (t: string) =>
  (t.match(/[^。！？!?\n]+[？?]?/g) ?? []).filter((q) => /[？?]$/.test(q) || /か$/.test(q.trim())).map(bare).filter((q) => q.length >= 5 && !SMALL.test(q))

/** Sora vient-elle de reposer une question à laquelle il a déjà répondu ? `before` : la conversation avant cette réplique. */
export function askedAgain(before: Pick<Line, 'who' | 'text'>[], reply: string, loose = false): { q: string; answer: string } | null {
  const now = questions(reply)
  // `loose` (discussions) : la même question dite autrement (« pourquoi lui ? », « pourquoi tu l'aimes ? »)
  let turns = 0
  for (let i = before.length - 1; loose && i >= 0; i--) {
    if (before[i].who !== 'sora' || !JP.test(before[i].text)) continue
    if (!sameAsk(before[i].text, reply, ++turns <= 3)) continue
    const answer = lastTold(before.slice(i + 1))
    if (answer) return { q: before[i].text.trim(), answer }
  }
  if (!now.length) return null
  for (let i = before.length - 1; i >= 0; i--) {
    if (before[i].who !== 'sora') continue
    const q = questions(before[i].text).find((x) => now.includes(x))
    if (!q) continue
    const next = before[i + 1]
    if (next?.who === 'me' && JP.test(next.text)) return { q, answer: next.text.trim() }
  }
  return null
}

/**
 * v1.61.1 : il prend congé. Seulement quand sa phrase finit par un vrai au revoir : « また明日行きます » ou
 * « comment on dit au revoir ? » n'en sont pas. « ありがとう » seul non plus : on le dit tout le temps.
 */
export function isBye(text: string): boolean {
  if (/[？?]\s*$/.test(text.trim()) || /(comment|dit|dire|veut|signifie|って(何|なん|どう|言)|という|と言)/i.test(text)) return false
  let t = text.toLowerCase().replace(/[\s、。！!？?…・,.~〜ー-]/g, '')
  // ce qu'on ajoute souvent après : « またね、ソラ、ありがとう »
  for (let i = 0; i < 3; i++) t = t.replace(/(ありがとう(ございま(す|した))?|そら(さん)?|ソラ(さん)?|空(さん)?|sora|merci(beaucoup)?)$/, '')
  // « また今度 » seul prend congé, « 映画はまた今度 » non
  if (/^(はい|うん|ok)?(じゃあ?|では)?また(明日|あした|今度|こんど|後で|あとで|来週)ね?$/.test(t)) return true
  return /(さようなら|さよなら|バイバイ|ばいばい|またね|(じゃ|では)あ?(ね|また)|また((会|あ)(いましょう|おう)|(話|はな)(しましょう|そう))|おやすみ(なさい)?|お休みなさい|aurevoir|àbient[ôo]t|abient[ôo]t|àplus(tard)?|àdemain|byebye|bye)$/.test(t)
}

/** Il demande lui-même de répéter : redire la question est normal. */
export const asksRepeat = (t: string) => /(もう一回|もう一度|もういちど|もういっかい|ゆっくり|わからない|わかりません|分から|え[？?]|何ですか|r[ée]p[èe]te|redis)/i.test(t)
