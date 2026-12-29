// v1.64.1 — Kioku 会話 : Sora ne pense plus tout haut.
// Vu dans le journal du 28/12 : au milieu d'une réplique, Google a envoyé la réflexion de Sora, en anglais. Arnold parle
// français et japonais avec elle : plusieurs mots-outils anglais à la suite ne sont donc jamais pour lui.
// Pas de mots qui existent aussi en français ou en rōmaji (to, no, so, on, a, me, as).
const ENGLISH = new Set(('the this that these should would could already need since because user they them their with previous respond ' +
  'responded response answered is are was and of my i now must let be have here maybe perhaps however asking asked saying said').split(' '))
/** mots anglais différents, parmi 14 mots en alphabet latin qui se suivent */
const MIN = 4
const SPAN = 14

/** Le texte sans la réflexion ('' s'il ne reste rien), ou null s'il n'y en a pas. */
export function cutAloud(text: string): string | null {
  const words = [...text.matchAll(/[A-Za-zÀ-ÿ]+/g)].map((m) => ({ w: m[0].toLowerCase(), at: m.index }))
  const hits = words.map((x, i) => ({ ...x, i })).filter((x) => ENGLISH.has(x.w))
  const first = hits.find((a) => new Set(hits.filter((b) => b.i >= a.i && b.i < a.i + SPAN).map((b) => b.w)).size >= MIN)
  if (!first) return null
  // on garde jusqu'à la dernière phrase finie, ou au dernier caractère japonais
  return /^[\s\S]*[\u3040-\u30ff\u4e00-\u9fff。！？!?.…]/.exec(text.slice(0, first.at))?.[0].replace(/["”»]?[)）]?\.?$/, '').trim() ?? ''
}

/** Rien de sa réplique n'était pour Arnold : elle doit la dire pour de vrai. */
export const aloudNote = (said: string) =>
  `[Kioku] Arnold n'a pas entendu ta réplique : c'était ta réflexion, en anglais.${said ? ` Il vient de dire : 「${said}」.` : ''} Dis-lui maintenant ta vraie réplique, en japonais (ou en français si tu étais en train de lui expliquer quelque chose), sans mentionner cette note ni ta réflexion.`
