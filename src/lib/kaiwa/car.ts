// v1.46 — Mode voiture de 会話 : mains libres, sans regarder l'écran, et qui tient quand le réseau saute.

/** Ordres dits à voix haute. « Explique », « plus simple » et « c'est bon » existent déjà (struggle.ts). */
export type CarCommand = 'pause' | 'resume' | 'repeat' | 'end'

const clean = (t: string) => t.toLowerCase().replace(/[’']/g, "'").replace(/[.,!?。、！？…]/g, ' ').replace(/\s+/g, ' ').trim()

/** Seulement des phrases courtes : « on arrête » est un ordre, « on arrête la voiture près de la gare » n'en est pas un. */
export function carCommand(text: string): CarCommand | null {
  const t = clean(text).replace(/^(ok|allez|bon|sora|hey|hé) /, '').replace(/ (sora|s'il te plaît|s'il te plait|merci)$/, '')
  if (/^(pause|mets? (en )?pause|fais une pause|stop|ポーズ|ストップ)$/.test(t)) return 'pause'
  if (/^(reprends?|on reprend|je suis là|on continue|continue|c'est bon)$/.test(t)) return 'resume'
  if (/^(répète|repete|tu peux répéter|redis|encore une fois)$/.test(t)) return 'repeat'
  if (/^(on arrête|on arrete|arrête la conversation|termine|on termine|fin de la conversation|raccroche|au revoir sora)$/.test(t)) return 'end'
  return null
}

/** Attente avant chaque nouvel essai de connexion (s) : vite au début (tunnel court), puis toutes les 10 s. */
export const retryDelay = (attempt: number) => [0, 1, 2, 4, 7][attempt] ?? 10

/**
 * Dans un tunnel, le téléphone met longtemps à dire que la connexion est morte. Ce qui le trahit : l'audio s'empile
 * sans partir. 150 Ko en attente ≈ 3,5 s de voix bloquée.
 */
export const STUCK_BYTES = 150_000

/** Quand Google n'a pas gardé le fil, on redonne à Sora les dernières répliques. */
export function backNote(lines: Array<{ who: 'sora' | 'me'; text: string }>, resumed: boolean): string {
  const last = lines.filter((l) => l.text.trim()).slice(-8).map((l) => `${l.who === 'sora' ? 'Toi' : 'Arnold'} : ${l.text.trim()}`).join('\n')
  const ctx = resumed || !last ? '' : ` Voici la fin de votre conversation avant la coupure :\n${last}\n`
  return `[Kioku] Le réseau avait coupé, il est revenu.${ctx} Dis seulement « On reprend ! » en français, puis redis ta dernière question en japonais, simplement. Ne mentionne pas cette note.`
}

/** v1.61.1 : connexion changée sans que Google ait gardé le fil → Sora retrouve la conversation, sans prendre la parole. */
export function threadNote(lines: Array<{ who: 'sora' | 'me'; text: string }>): string {
  const last = lines.filter((l) => l.text.trim()).slice(-12).map((l) => `${l.who === 'sora' ? 'Toi' : 'Arnold'} : ${l.text.trim()}`).join('\n')
  return `[Kioku] Vous êtes au milieu de la conversation. En voici la fin :\n${last}\nContinue-la naturellement : ne salue pas, ne recommence pas la scène. Ne réponds pas à cette note, attends ce que dit Arnold.`
}

/** v1.63 : du français avec du japonais hors guillemets = la réplique suivie de sa traduction, pas une explication. */
export function carTalk(text: string): boolean {
  const own = text.replace(/「[^」]*」|«[^»]*»/g, '')
  return /[\u3040-\u30ff\u4e00-\u9fff]{2}/.test(own) && !/(il faut|il fallait|redis|répète|petite pause|je t'arr[êe]te|presque)/i.test(text)
}

/** v1.63 : il a parlé, mais trop bas ou couvert par le bruit → Sora le dit, au lieu de se taire ou de deviner. */
export const UNHEARD = "[Kioku] Arnold vient de parler, mais on n'a rien compris à cause du bruit. Dis seulement, en français : « Je ne t'ai pas bien entendu, redis-le un peu plus fort. » N'invente pas sa réponse et ne mentionne pas cette note."

/** v1.63 : le réseau est revenu et des phrases attendent d'être corrigées : de quoi couvrir l'attente. */
export const REVIEWING = "[Kioku] Le réseau est revenu. Dis seulement, en français : « Je suis là. Je regarde tes phrases. » N'ajoute rien et ne pose aucune question."

export interface DrillCard { jp: string; kana: string; fr: string }
export interface DrillIo {
  fr: (t: string) => Promise<void>
  ja: (t: string) => Promise<void>
  wait: (ms: number) => Promise<void>
  /** v1.63 : écoute et garde sa réponse ; sans micro, un simple silence */
  answer?: (c: DrillCard) => Promise<void>
  /** false dès que Sora est revenue */
  on: () => boolean
}

/** Temps laissé pour dire la phrase : plus elle est longue, plus il a de temps (3 à 8 s). */
export const speakTime = (kana: string) => Math.min(8000, Math.max(3000, 1800 + kana.length * 220))

/**
 * Sans réseau, le silence ferait regarder l'écran. À la place : le français, un temps pour le dire en japonais,
 * puis la bonne phrase, deux fois. Les voix sont déjà sur le téléphone (voicecache.ts), rien ne passe par Internet.
 * Renvoie le nombre de phrases faites en entier.
 */
export async function offlineDrill(cards: DrillCard[], io: DrillIo): Promise<number> {
  let n = 0
  for (const c of cards) {
    const steps = [
      () => io.fr(c.fr),
      () => (io.answer ? io.answer(c) : io.wait(speakTime(c.kana))),
      () => io.ja(c.jp),
      () => io.wait(1200),
      () => io.ja(c.jp),
      () => io.wait(1800),
    ]
    for (const step of steps) {
      if (!io.on()) return n
      await step()
    }
    n++
  }
  return n
}

/** Petit signal sonore : deux notes qui descendent = réseau perdu, qui montent = Sora est revenue, une note brève = à toi. */
export function chime(ctx: BaseAudioContext, kind: 'lost' | 'back' | 'turn') {
  const notes = kind === 'turn' ? [660] : kind === 'lost' ? [523, 392] : [392, 523]
  notes.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.16
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(kind === 'turn' ? 0.09 : 0.18, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.16)
  })
}
