// Kioku 会話 : de quoi on parle, et ce que Sora a déjà demandé là-dessus.
// Vu dans les journaux des 29 et 30/12 : 「どうしてそう思いますか」 trois fois de suite, et « pourquoi tu aimes Eren ? » posé de
// cinq façons. L'ancien contrôle ne voyait que les questions identiques mot pour mot.
import { bare } from './struggle'

/** Les questions qu'on reconnaît même dites autrement. */
export type Ask = 'raison' | 'prefere' | 'avis' | 'ressenti'
export function askKind(q: string): Ask | null {
  const t = q.replace(/\s/g, '')
  // « どうでしたか ? » tout seul est une petite relance, elle a le droit de revenir
  if (/^(それは|で、?)?どう(でした|です)か[？?]?$/.test(t)) return null
  if (/どうして|なんで|なぜ/.test(t)) return 'raison'
  if (/いちばん|一番|どんなところ|どこが(す|好)き/.test(t)) return 'prefere'
  if (/どう(思|おも)/.test(t)) return 'avis'
  if (/気持ち|きもち|どうでした|どうですか/.test(t)) return 'ressenti'
  return null
}

/** Mots trop courants pour dire de quoi on parle. */
const COMMON = new Set(['一番', '好', '大好', '思', '何', '気持', '本当', '私', '僕', '時', '今日', '昨日', '明日', '毎日', '最近', '今', '素敵', '素晴', '最高', '完璧', '上手', '楽', '人', '話', '言', '行', '見', '他', '方', '一緒', '全部', '色々', '少', '同感', '大丈夫', '続', '次', '中', '私達', 'アーノルド', 'バッチリ'])
/** Les mots qui disent de quoi on parle : kanji et katakana. */
export const topicWords = (t: string): string[] =>
  [...new Set(t.replace(/\s/g, '').match(/[\u4e00-\u9fff々]+|[ァ-ヺー]{2,}/g) ?? [])].filter((w) => !COMMON.has(w) && w !== '彼')
/** « 彼 », « その » : on parle toujours de la même chose. */
const REFERS = /彼(?!女)|その|それ|そう思|あんな|そんな/

export const questionsOf = (t: string): string[] =>
  (t.match(/[^。！？!?\n]+[？?]?/g) ?? []).map((q) => q.trim()).filter((q) => (/[？?]$/.test(q) || /か$/.test(q)) && bare(q).length >= 5 && !/^(そう|ほんとう|ほんと|本当)(なん)?ですか/.test(bare(q)))

/** La même question sur la même chose, même avec d'autres mots. `near` : les deux répliques se suivent de près. */
export function sameAsk(a: string, b: string, near: boolean): boolean {
  const kinds = questionsOf(b).map(askKind).filter(Boolean)
  if (!questionsOf(a).some((q) => { const k = askKind(q); return k && kinds.includes(k) })) return false
  const x = topicWords(a), y = topicWords(b)
  if (x.some((w) => y.includes(w))) return true
  return near && (REFERS.test(a) || REFERS.test(b) || !x.length || !y.length)
}

/** Il demande à parler d'autre chose, en japonais ou en français. */
export const asksOther = (t: string) =>
  /((ほか|他|別|べつ)の(こと|話|はなし|テーマ|話題))|(話|話題|テーマ)を(変|か)え|(parl\S*|pass\S*) (d'|à )autre chose|(chang\S*) de sujet/i.test(t) && !/(comment (on |je |tu )?di[ts])/i.test(t)

/** Le fil du sujet en cours : combien de questions Sora a déjà posées dessus, et lesquelles. */
export class TopicRun {
  asked: string[] = []
  private words = new Map<string, number>()
  /** on vient de dire à Sora de passer à autre chose : sa prochaine réplique ouvre un nouveau sujet, sauf si elle y revient */
  left = false

  /** Après une réplique japonaise de Sora. `said` : la phrase d'Arnold juste avant. */
  add(reply: string, said: string) {
    const own = topicWords(reply)
    const now = [...own, ...topicWords(said)]
    const back = REFERS.test(reply) || (this.left ? own : now).some((w) => this.words.has(w))
    if (this.words.size && !back && (now.length || this.left)) this.reset()
    for (const w of now) this.words.set(w, (this.words.get(w) ?? 0) + 1)
    this.asked.push(...questionsOf(reply))
  }
  /** Le mot qui revient le plus : le nom du sujet. */
  name(): string | null { return [...this.words].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }
  reset() { this.asked = []; this.words.clear(); this.left = false }
}
