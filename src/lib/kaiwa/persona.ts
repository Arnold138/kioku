// v1.67 — Sora au comptoir : quels thèmes ont un personnage, et quand il se retourne.
// Rien ici ne parle à Google : tout se lit dans ce que l'app sait déjà (la réplique et le volume de la voix).
import type { Place } from '../../components/personaArt'

/** Les thèmes où un garçon derrière un comptoir va bien. Les autres gardent la bulle. `tag` : l'enseigne du restaurant. */
export const PERSONAS: Record<string, { place: Place; tag?: string }> = {
  'resto-kyoto': { place: 'resto', tag: 'おまかせ' },
  ramen: { place: 'resto' },
  izakaya: { place: 'resto', tag: 'やきとり' },
  konbini: { place: 'konbini' },
  'ryokan-hakone': { place: 'ryokan' },
}
export const personaOf = (sceneId: string) => (Object.prototype.hasOwnProperty.call(PERSONAS, sceneId) ? PERSONAS[sceneId] : null)

export type Errand = 'pay' | 'bring'
const PAY = /円(です|になります|でございます|、?お預かり)|お会計(は|を|で|いた)|お預かり(します|いたします)|(お釣り|おつり|レシート|領収書)(です|でございます|をお|は)/
const BRING = /少々お待ち|少しお待ち|ちょっと待って|(お|)持ち(します|いたします)|持って(き|まい)|お待たせ|(お|)温めします|温めますね|ご用意(します|いたします)|鍵(です|でございます|をお渡し)/

/**
 * Après cette réplique, va-t-il se retourner ? Pour encaisser, ou pour apporter quelque chose.
 * Une question n'y suffit pas (« お会計は別々ですか » : il attend la réponse).
 */
export function errandOf(text: string): Errand | null {
  const said = text.replace(/\s/g, '').match(/[^。．！!？?\n]+[。．！!？?]?/g) ?? []
  let found: Errand | null = null
  for (const s of said) {
    if (/[？?]$/.test(s) || /か[。．]?$/.test(s)) continue
    if (PAY.test(s)) found = 'pay'
    else if (BRING.test(s)) found = 'bring'
  }
  return found
}

/** Pas plus d'un aller-retour toutes les 12 secondes : il sert, il ne danse pas. */
export const ERRAND_GAP = 12_000
/** le temps passé de dos */
export const ERRAND_MS = 1700

/** Les dessins de bouche : 0 fermée, 1 à peine, 2 moyenne, 3 à 5 grande ouverte (trois formes). */
export function mouthOf(level: number, wide: number): number {
  return level < 0.07 ? 0 : level < 0.2 ? 1 : level < 0.36 ? 2 : 3 + (wide % 3)
}
