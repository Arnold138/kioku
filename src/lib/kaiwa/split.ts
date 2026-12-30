// Kioku 会話 : une phrase longue à redire est donnée en deux parties (demande d'Arnold, 30/12).
import { bare } from './struggle'

/** au-delà, une phrase est trop longue pour être redite d'un coup (「それが彼の好きなところ全部です」 : « ah, c'est trop long ») */
export const LONG = 13
const MIN = 3

/**
 * Les deux parties d'une phrase longue, coupée à un endroit naturel : entre deux phrases, à une virgule, sinon après une
 * particule. null : phrase assez courte, ou aucun endroit sûr (Sora coupe alors elle-même).
 */
export function splitPhrase(text: string): [string, string] | null {
  const t = text.replace(/\s+/g, '').replace(/[「」]/g, '')
  const len = bare(t).length
  if (len < LONG) return null
  let best: { i: number; cost: number } | null = null
  for (let i = 1; i < t.length; i++) {
    const a = t.slice(0, i), next = t[i]
    if (bare(a).length < MIN || len - bare(a).length < MIN || /[。、！？!?]/.test(next)) continue
    const bonus = /[。！？!?]$/.test(a) ? 6 : /、$/.test(a) ? 4
      // une particule, suivie d'un nouveau mot en kanji ou katakana : on ne coupe jamais au milieu d'un mot
      : /[\u4e00-\u9fffァ-ヺー々](を|に|で|は|が|へ|と|も|から|まで|より|とか|とかが|には|では)$/.test(a) && /[\u4e00-\u9fffァ-ヺ]/.test(next) ? 1
      : /(とかが|とか|ので|けど|たら|ながら|れが|れは)$/.test(a) && /[\u4e00-\u9fffァ-ヺた]/.test(next) ? 2
      // を, ou は après un kanji ou un katakana : toujours une particule
      : /(を|[\u4e00-\u9fffァ-ヺー々]は)$/.test(a) ? 0 : -1
    if (bonus < 0) continue
    const cost = Math.abs(bare(a).length - len / 2) - bonus
    if (!best || cost < best.cost) best = { i, cost }
  }
  return best ? [t.slice(0, best.i), t.slice(best.i)] : null
}
