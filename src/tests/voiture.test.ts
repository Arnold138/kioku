import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import pkg from '../../package.json'
import storeSrc from '../lib/store.ts?raw'
import { APP_VERSION } from '../lib/store'
import { ALL_SCENES } from '../lib/kaiwa/scenes'
import { drillCards } from '../lib/kaiwa/cardrill'
import { carState } from '../components/KaiwaCar'
const h = vi.hoisted(() => ({
  online: true, playing: false, tokens: [] as Array<Record<string, unknown>>, mic: null as null | ((pcm: ArrayBuffer, peak: number) => void), refuse: false,
}))
vi.mock('../lib/kaiwa/api', () => {
  class KaiwaError extends Error { constructor(m: string, public kind = 'other') { super(m) } }
  return {
    KaiwaError, reportUsage: async () => ({}),
    call: async (action: string, body: Record<string, unknown>) => {
      if (action !== 'token') return {}
      if (!h.online) throw new KaiwaError('Pas de réseau.', 'network')
      h.tokens.push(body)
      return { wsUrl: 'ws://x', setup: { setup: {} }, maxSec: 840 }
    },
  }
})
vi.mock('../lib/kaiwa/audio', async (orig) => ({
  ...(await orig<typeof import('../lib/kaiwa/audio')>()),
  newAudioContext: () => ({ state: 'running', resume: async () => {} }),
  openMic: async (cb: (pcm: ArrayBuffer, peak: number) => void) => { h.mic = cb; return { stop() {} } },
  Player: class { get playing() { return h.playing } unlock = async () => {}; push() { h.playing = true } flush() {} stop() { h.playing = false } close() {} level() { return 0 } },
}))

import { KaiwaSession, type Snapshot } from '../lib/kaiwa/session'
import { backNote, carCommand, offlineDrill, retryDelay, speakTime, STUCK_BYTES } from '../lib/kaiwa/car'

class FakeWs {
  static OPEN = 1
  static all: FakeWs[] = []
  readyState = 0
  bufferedAmount = 0
  sent: string[] = []
  onopen?: () => void
  onclose?: (e: { reason: string }) => void
  onerror?: () => void
  onmessage?: (e: { data: string }) => void
  constructor() {
    FakeWs.all.push(this)
    setTimeout(() => {
      this.readyState = 1
      this.onopen?.()
      if (h.refuse) { h.refuse = false; this.drop('bad handle') } else this.say({ setupComplete: {} })
    }, 5)
  }
  send(s: string) { this.sent.push(s) }
  close() { this.readyState = 3 }
  say(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }) }
  drop(reason = '') { this.readyState = 3; this.onclose?.({ reason }) }
}
const ws = () => FakeWs.all[FakeWs.all.length - 1]
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms)

let snap: Snapshot
async function open(car: boolean) {
  const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 1, runs: new Set<string>(), known: [], onUpdate: (x: Snapshot) => { snap = x }, car } as unknown as ConstructorParameters<typeof KaiwaSession>[0])
  void s.start()
  await go(20)
  return s
}
/** 100 ms de son au volume donné (0 → 1). v1.63 : une note à 1 kHz (dans la voix) ; une valeur fixe n'est pas un son. */
const pcm = (v: number) => Int16Array.from({ length: 1600 }, (_, i) => Math.round(Math.max(-1, Math.min(1, v * Math.SQRT2 * Math.sin((i * Math.PI) / 8))) * 32767)).buffer
/** `s` secondes de micro, avec un volume qui bouge un peu comme un vrai bruit */
async function mic(s: number, v: number) {
  for (let i = 0; i < Math.round(s * 10); i++) { h.mic!(pcm(v * (0.85 + (i % 4) * 0.1)), v); await go(100) }
}
const ROAD = 0.03
const VOICE = 0.14
const sentRt = (k: string) => FakeWs.all.flatMap((w) => w.sent).filter((x) => x.includes(`"${k}"`)).length
const audio = () => ws().say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'AAAA', mimeType: 'audio/pcm;rate=24000' } }] } } })
const turn = () => ws().say({ serverContent: { outputTranscription: { text: 'お茶とコーヒー、どちらがいいですか。' }, turnComplete: true } })

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeWs)
  FakeWs.all = []
  Object.assign(h, { online: true, playing: false, tokens: [], mic: null, refuse: false })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Voiture : le réseau saute', () => {
  it('v1.61.1 : hors voiture aussi, une coupure ne termine plus la séance', async () => {
    const s = await open(false)
    turn()
    ws().drop()
    await go(50)
    expect(snap.status).toBe('listening')
    expect(FakeWs.all).toHaveLength(2)
    await s.stop()
  })

  it('tunnel de 40 s : Sora revient toute seule, sur le même fil', async () => {
    const s = await open(true)
    turn()
    ws().say({ sessionResumptionUpdate: { resumable: true, newHandle: 'H1' } })
    h.online = false
    ws().drop()
    await go(40_000)
    expect(snap.offline).toBe(true)
    expect(snap.status).toBe('connecting')
    h.online = true
    await go(11_000)
    expect(snap.offline).toBe(false)
    expect(h.tokens[h.tokens.length - 1]).toMatchObject({ resume: true, handle: 'H1' })
    expect(ws().sent.join()).toContain('On reprend')
    expect(snap.lines).toHaveLength(1)
    await s.stop()
  })

  it('le retour du réseau relance tout de suite, sans attendre le prochain essai', async () => {
    const s = await open(true)
    vi.stubGlobal('navigator', { onLine: false })
    h.online = false
    s.network(false)
    await go(30_000)
    expect(snap.offline).toBe(true)
    h.online = true
    s.network(true)
    await go(50)
    expect(snap.offline).toBe(false)
    await s.stop()
  })

  it('connexion morte sans prévenir : l’audio qui s’empile suffit à le voir', async () => {
    const s = await open(true)
    turn()
    await go(8000)
    await mic(1.5, ROAD)
    ws().bufferedAmount = STUCK_BYTES + 1
    h.online = false
    await mic(3, VOICE)
    expect(snap.offline).toBeFalsy()
    await mic(3, VOICE)
    expect(snap.offline).toBe(true)
    expect(snap.cuts![0]).toContain('audio bloqué')
    await s.stop()
  })

  it('fil refusé par Google : on repart avec les dernières répliques', async () => {
    const s = await open(true)
    turn()
    ws().say({ sessionResumptionUpdate: { resumable: true, newHandle: 'VIEUX' } })
    h.refuse = true
    ws().drop()
    await go(3000)
    expect(snap.offline).toBe(false)
    expect(h.tokens[h.tokens.length - 1].handle).toBeUndefined()
    expect(ws().sent.join()).toContain('お茶とコーヒー')
    await s.stop()
  })

  it('fermeture prévue par Google : on attend la fin de la réplique, sans signal ni redite', async () => {
    const s = await open(true)
    ws().say({ sessionResumptionUpdate: { resumable: true, newHandle: 'H2' } })
    ws().say({ goAway: { timeLeft: '50s' } })
    await go(2000)
    expect(FakeWs.all).toHaveLength(1)
    turn()
    await go(2)
    for (let i = 0; i < 5; i++) h.mic!(pcm(ROAD), 0)
    for (let i = 0; i < 10; i++) h.mic!(pcm(VOICE), 0)
    await go(50)
    expect(FakeWs.all).toHaveLength(2)
    expect(snap.status).toBe('listening')
    expect(snap.offline).toBeFalsy()
    expect(ws().sent.join()).not.toContain('On reprend')
    expect(ws().sent.join()).toContain('realtimeInput') // ce qu'il a dit pendant le changement n'est pas perdu
    await s.stop()
  })

  it('arrêter pendant la coupure ferme bien tout', async () => {
    const s = await open(true)
    h.online = false
    ws().drop()
    await go(5000)
    await s.stop()
    h.online = true
    const n = h.tokens.length
    await go(60_000)
    expect(snap.status).toBe('ended')
    expect(h.tokens).toHaveLength(n)
  })
})

describe('v1.46.1 — voiture : chacun son tour', () => {
  it('20 tours de suite avec le bruit de la route : micro fermé, rouvert, jamais coincé', async () => {
    const s = await open(true)
    expect(h.tokens[0].ptt).toBe(true) // Google ne décide plus tout seul de couper Sora
    await mic(1, ROAD)
    for (let n = 1; n <= 20; n++) {
      audio()
      turn()
      expect(snap.status).toBe('listening')
      // la fin de sa phrase sort encore des haut-parleurs : son écho, même fort, ne part pas
      await mic(3, 0.3)
      expect(snap.hearing).toBe(false)
      expect(sentRt('activityStart')).toBe(n - 1)
      h.playing = false
      await mic(1, ROAD)
      expect(snap.hearing).toBe(true)
      await mic(1.5, ROAD)
      expect(sentRt('activityStart')).toBe(n - 1)
      await mic(2, VOICE)
      expect(sentRt('activityStart')).toBe(n)
      await mic(0.8, ROAD) // il cherche ses mots
      expect(sentRt('activityEnd')).toBe(n - 1)
      await mic(1, VOICE)
      await mic(1.6, ROAD)
      expect(sentRt('activityEnd')).toBe(n)
      expect(snap.hearing).toBe(false)
      expect(snap.status).toBe('thinking')
    }
    expect(FakeWs.all).toHaveLength(1)
    expect(snap.cuts).toBeUndefined()
    await s.stop()
  })

  it('un choc ne part pas, un petit « はい » part', async () => {
    const s = await open(true)
    turn()
    h.playing = false
    await go(9000)
    turn()
    await mic(2, ROAD)
    await mic(0.2, 0.5)
    await mic(2, ROAD)
    expect(sentRt('activityStart')).toBe(0)
    await mic(0.4, VOICE)
    await mic(2, ROAD)
    expect(sentRt('activityStart')).toBe(1)
    expect(sentRt('activityEnd')).toBe(1)
    await s.stop()
  })

  it('la fenêtre s’ouvre pendant sa phrase : la fin est repérée quand même', async () => {
    const s = await open(true)
    await mic(1, 0.01)
    turn()
    await go(8000)
    await mic(1.5, 0.01)
    await mic(2, VOICE)
    await mic(8, 0.04)
    expect(sentRt('activityStart')).toBe(1)
    expect(sentRt('activityEnd')).toBe(1)
    await s.stop()
  })

  it('Sora ne répond pas : phrase renvoyée, puis connexion refaite, micro rendu', async () => {
    const s = await open(true)
    turn()
    await go(8000)
    turn()
    await mic(1.5, ROAD)
    await mic(2, VOICE)
    await mic(1.6, ROAD)
    await go(9000)
    expect(ws().sent.join()).toContain('inlineData')
    expect(FakeWs.all).toHaveLength(1)
    await go(9000)
    expect(FakeWs.all).toHaveLength(2)
    expect(snap.cuts![0]).toContain('ne répond plus')
    turn()
    await go(8000)
    await mic(1.5, ROAD)
    expect(snap.hearing).toBe(true)
    await s.stop()
  })

  it('coupure d’une seconde annoncée par le téléphone : on ne se reconnecte pas', async () => {
    const s = await open(true)
    turn()
    vi.stubGlobal('navigator', { onLine: false })
    s.network(false)
    await go(1000)
    s.network(true)
    await go(10_000)
    expect(FakeWs.all).toHaveLength(1)
    expect(snap.cuts).toBeUndefined()
    await s.stop()
  })

  it('hors voiture : le micro reste ouvert et on peut toujours couper Sora', async () => {
    const s = await open(false)
    expect(h.tokens[0].ptt).toBe(false)
    audio()
    h.mic!(pcm(VOICE), VOICE)
    expect(sentRt('audio')).toBe(1)
    expect(sentRt('activityStart')).toBe(0)
    await s.stop()
  })
})

describe('Voiture : ordres à la voix', () => {
  it('reconnaît les ordres courts, pas les phrases', () => {
    expect(carCommand('Pause.')).toBe('pause')
    expect(carCommand('Ok, on arrête !')).toBe('end')
    expect(carCommand('On reprend')).toBe('resume')
    expect(carCommand('On arrête la voiture ici')).toBeNull()
    expect(carCommand('ここで止まってください')).toBeNull()
  })

  it('« on arrête » dit en plusieurs morceaux : attend la fin de la phrase', async () => {
    const s = await open(true)
    turn()
    const hear = (text: string) => ws().say({ serverContent: { inputTranscription: { text } } })
    hear('on arrête')
    await go(500)
    hear(' la voiture ici')
    await go(3000)
    expect(snap.status).not.toBe('ended')
    turn()
    hear('on arrête')
    await go(1300)
    expect(snap.status).toBe('ended')
    await s.stop()
  })

  it('« répète » : Sora redit sa phrase, sans passer en explication', async () => {
    const s = await open(true)
    turn()
    ws().say({ serverContent: { inputTranscription: { text: 'répète' } } })
    await go(1300)
    expect(ws().sent.join()).toContain('Répète exactement ta dernière réplique')
    expect(snap.explaining).toBeFalsy()
    await s.stop()
  })

  it('« pause » puis « on reprend »', async () => {
    const s = await open(true)
    turn()
    ws().say({ serverContent: { inputTranscription: { text: 'pause' } } })
    await go(1300)
    expect(snap.paused).toBe(true)
    turn()
    await go(60_000)
    expect(ws().sent.join()).not.toContain('silence')
    ws().say({ serverContent: { inputTranscription: { text: 'on reprend' } } })
    await go(1300)
    expect(snap.paused).toBe(false)
    expect(ws().sent.join()).toContain('de retour après une pause')
    await s.stop()
  })
})

describe('Voiture : sans réseau', () => {
  const card = { jp: '二人です。', kana: 'ふたり です', fr: 'On est deux.' }
  it('français, temps pour parler, puis deux fois le japonais', async () => {
    const log: string[] = []
    const n = await offlineDrill([card], { fr: async (t) => void log.push(t), ja: async (t) => void log.push(t), wait: async (ms) => void log.push(`${ms}`), on: () => true })
    expect(n).toBe(1)
    expect(log).toEqual(['On est deux.', `${speakTime(card.kana)}`, '二人です。', '1200', '二人です。', '1800'])
  })
  it('s’arrête dès que Sora est revenue', async () => {
    let steps = 0
    const n = await offlineDrill([card, card], { fr: async () => {}, ja: async () => {}, wait: async () => {}, on: () => ++steps < 4 })
    expect(n).toBe(0)
  })
  it('essais rapprochés puis toutes les 10 s, et note sans redite si le fil est gardé', () => {
    expect([0, 1, 2, 3, 4, 5, 50].map(retryDelay)).toEqual([0, 1, 2, 4, 7, 10, 10])
    expect(backNote([{ who: 'sora', text: 'はい' }], true)).not.toContain('はい')
    expect(backNote([{ who: 'sora', text: 'はい' }], false)).toContain('Toi : はい')
  })
})

describe('v1.46 — écran et phrases', () => {
  it('version identique partout, copie de sécurité en tête', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(storeSrc).toContain('safeGet(LS_BACKUP46) ?? safeGet(LS_BACKUP457)')
  })
  it('chaque scène a de quoi réviser, en phrases faciles', () => {
    for (const s of ALL_SCENES) {
      const cards = drillCards(s.id)
      expect(cards.length, s.id).toBeGreaterThan(20)
      expect(cards.every((c) => c.jp && c.kana && c.fr)).toBe(true)
    }
    expect(drillCards('konbini', () => 0)).not.toEqual(drillCards('konbini', () => 0.99))
  })
  it('un seul mot à l’écran, le réseau d’abord', () => {
    expect(carState({ status: 'listening' }).title).toBe('À toi')
    expect(carState({ status: 'connecting', offline: true, paused: true }).title).toBe('Pas de réseau')
    expect(carState({ status: 'listening', paused: true }).sub).toContain('on reprend')
  })
})

describe('v1.47 — niveau et vitesse pendant la séance', () => {
  beforeEach(() => { vi.useFakeTimers(); h.online = true; h.playing = false; FakeWs.all = []; vi.stubGlobal('WebSocket', FakeWs); vi.stubGlobal('navigator', { onLine: true }) })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const hear = (t: string) => ws().say({ serverContent: { inputTranscription: { text: t } } })
  const tool = (level: number) => ws().say({ toolCall: { functionCalls: [{ id: '1', name: 'set_level', args: { level } }] } })
  const start = async () => {
    const s = new KaiwaSession({ mode: 'fluide', ptt: false, system: 's', level: 2, jlpt: 'N5', speed: 'normal', runs: new Set<string>(), onUpdate: (x: Snapshot) => { snap = x } })
    void s.start(); await go(20)
    return s
  }
  it('Sora descend, remonte jusqu\'au niveau choisi, jamais au-dessus sans qu\'il le demande', async () => {
    const s = await start()
    tool(1); expect(snap.level).toBe(1)
    tool(5); expect(snap.level).toBe(2)
    s.harder(); expect(snap.level).toBe(3)
    tool(2); tool(3); expect(snap.level).toBe(3)
    await s.stop()
  })
  it('« moins vite » ralentit d\'un seul cran par phrase, et le bouton remonte sans rien envoyer à Sora', async () => {
    const s = await start()
    hear('moins vi'); hear('te s\'il'); hear(' te plaît')
    expect(snap.speed).toBe('lent')
    const n = ws().sent.length
    s.setSpeed('normal')
    expect(snap.speed).toBe('normal')
    expect(ws().sent.length).toBe(n)
    await s.stop()
  })
  it('compte les répliques trop longues', async () => {
    const s = await start()
    const say = (t: string) => { ws().say({ serverContent: { outputTranscription: { text: t } } }); ws().say({ serverContent: { turnComplete: true } }) }
    say('げんきですか？'); hear('はい'); say('はい！では第一のヒントです。そこは、とても有名なお寺があります。紅葉がとても綺麗な場所ですよ。')
    expect(s.snapshot.said).toEqual({ n: 2, long: 1 })
    await s.stop()
  })
})
