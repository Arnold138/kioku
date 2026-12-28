import { describe, expect, it } from 'vitest'
import { dayNumber, newCard } from '../lib/scheduler'
import { emptyState, mergeStates, sanitize, type AppState } from '../lib/state'
import { baseItems, type CustomCard } from '../lib/deck'
import { APP_VERSION } from '../lib/store'
import pkg from '../../package.json'
import { buildVocab, unknownWords, checkReply, jpLength } from '../lib/kaiwa/vocab'
import { nextLevel, startLevel, isLost, clampLevel } from '../lib/kaiwa/level'
import { buildPrompt, tooHardNote } from '../lib/kaiwa/prompt'
import { VOYAGE, ALL_SCENES, repOf, sceneOfDay, goalsFor, twistFor, sceneById } from '../lib/kaiwa/scenes'
import { addError, addFact, addSuccess, emptyMemory, endSession, frequentErrors, sanitizeMemory } from '../lib/kaiwa/memory'
import { accuracy, applyToMemory, countsAsRep, errorsToCards, MAX_CARDS } from '../lib/kaiwa/result'
import { toWav } from '../lib/kaiwa/audio'
import type { ErrorRec, Snapshot } from '../lib/kaiwa/session'

const NOW = Date.UTC(2026, 11, 20, 9)
const TODAY = dayNumber(NOW)

function withKnown(jps: string[], s: AppState = emptyState()): AppState {
  const t = NOW - 5 * 86_400_000
  for (const jp of jps) {
    const it = baseItems.find((i) => i.kind === 'word' && i.jp === jp)
    if (it) s.cards[`${it.id}:r`] = { ...newCard(t), s: 'review', i: 10, d: TODAY + 3, r: 4, t }
  }
  return s
}

const err = (p: Partial<ErrorRec> = {}): ErrorRec => ({ type: 'particule', point: 'に/で', said: '窓のそばで座りたいです', correct: '窓のそばに座りたいです', correct_kana: 'まどのそばにすわりたいです', fr: 'Je voudrais m\'asseoir près de la fenêtre', explain: 'S\'asseoir quelque part → に', ...p })

const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ status: 'ended', lines: [], level: 3, goals: [], errors: [], successes: [], facts: [], newWord: null, elapsed: 300, maxSec: 840, hearing: false, peak: 0, sceneEnded: false, jlpt: 'N5', speed: 'lent', ...p })

describe('v1.36 — version et sécurité', () => {
  it('version identique partout', () => {
    expect(pkg.version).toMatch(/^1\.(3[6-9]|[4-9]\d)\./)
    expect(APP_VERSION).toBe(pkg.version)
  })

  it('la conversation ne touche jamais au format de la sauvegarde', () => {
    const s = withKnown(['水', '駅'])
    const back = sanitize(JSON.parse(JSON.stringify(s)))
    expect(back.v).toBe(1)
    expect(Object.keys(back).sort()).toEqual(['ach', 'cards', 'custom', 'daily', 'settings', 'v'])
  })

  it('une carte créée par 会話 est une carte perso normale, fusionnée comme les autres', () => {
    const c: CustomCard = { id: 'ckw1', jp: '窓のそばに座りたいです', kana: 'まどのそばにすわりたいです', fr: 'Je voudrais m\'asseoir près de la fenêtre', note: '会話 · に/で', t: NOW }
    const a = { ...emptyState(), custom: { ckw1: c } }
    const b = { ...emptyState(), custom: { ckw1: { ...c, note: 'modifiée sur le PC', t: NOW + 1000 } } }
    const m = mergeStates(a, b)
    expect(m.custom.ckw1.note).toBe('modifiée sur le PC')
    expect(mergeStates(b, a).custom.ckw1.note).toBe('modifiée sur le PC')
  })
})

describe('v1.36 — tes mots (verrou de niveau)', () => {
  it('ne garde que les mots retenus, et les mots en cours comme cibles', () => {
    const s = withKnown(['水', '駅', '電車'])
    const learning = baseItems.find((i) => i.kind === 'word' && i.jp === '予約')
    if (learning) s.cards[`${learning.id}:r`] = { ...newCard(NOW), s: 'learning', t: NOW }
    const v = buildVocab(s, baseItems)
    expect(v.known.length).toBeGreaterThanOrEqual(2)
    expect(v.known).toContain('駅')
    if (learning) expect(v.targets).toContain('予約')
    expect(v.runs.has('駅')).toBe(true)
  })

  it('repère les mots en kanji inconnus, accepte les composés de mots connus', () => {
    const runs = new Set(['日本', '料理', '駅', '席', '座', '好'])
    expect(unknownWords('日本料理が好きです', runs)).toEqual([])
    expect(unknownWords('駅の近くに座りましょう', runs)).toEqual(['近'])
    expect(unknownWords('禁煙席はありますか', runs)).toEqual(['禁煙席'])
    expect(unknownWords('すみません、これください', runs)).toEqual([])
    expect(unknownWords('コーヒーをください', runs)).toEqual([])
  })

  it('un kanji isolé d\'un mot connu ne suffit pas à valider un autre mot', () => {
    const runs = new Set(['日本'])
    expect(unknownWords('本当ですか', runs)).toEqual(['本当'])
  })

  it('contrôle d\'une réplique selon le palier', () => {
    const runs = new Set(['駅', '電車', '何', '時'])
    expect(checkReply('駅はどこですか？', 2, runs).ok).toBe(true)
    expect(checkReply('乗換案内はどこですか？', 3, runs).ok).toBe(false)
    expect(checkReply('乗換はどこですか？', 5, runs).ok).toBe(true) // palier 5 : un mot nouveau permis
    expect(checkReply('駅？電車？', 3, runs).questions).toBe(2)
    expect(checkReply('駅？電車？', 3, runs).ok).toBe(false)
    const long = 'えーと、駅はですね、ここからまっすぐ行って、二つ目の角を右に曲がって、そのあと少し歩いたらありますよ。'
    expect(checkReply(long, 1, runs).tooLong).toBe(true)
    expect(jpLength('駅、どこ？')).toBe(3)
  })

  it('le mot nouveau de la séance est permis', () => {
    const runs = new Set(['席'])
    expect(checkReply('禁煙席がいいですか？', 3, runs).ok).toBe(false)
    expect(checkReply('禁煙席がいいですか？', 3, runs, ['禁煙席']).ok).toBe(true)
  })
})

describe('v1.36 — le palier s\'adapte à chaque réplique', () => {
  it('départ : la dernière fois moins un, jamais sous 2', () => {
    expect(startLevel(undefined).level).toBe(3)
    expect(startLevel(5).level).toBe(4)
    expect(startLevel(1).level).toBe(2)
  })

  it('perdu → descend de 2 ; silence → descend de 1', () => {
    const s = { level: clampLevel(4), streak: 1, misses: 0 }
    expect(nextLevel(s, { heard: 'わからない', errors: 0, soraLen: 20 }).level).toBe(2)
    expect(nextLevel(s, { heard: 'え？', errors: 0, soraLen: 20 }).level).toBe(2)
    expect(nextLevel(s, { heard: '', errors: 0, soraLen: 20, silent: true }).level).toBe(3)
    expect(nextLevel(s, { heard: "je n'ai pas compris la question", errors: 0, soraLen: 20 }).level).toBe(2)
  })

  it('2 erreurs de suite → descend de 1', () => {
    let s = { level: clampLevel(3), streak: 0, misses: 0 }
    s = nextLevel(s, { heard: '駅で行きます', errors: 1, soraLen: 10 })
    expect(s.level).toBe(3)
    s = nextLevel(s, { heard: '電車を乗ります', errors: 1, soraLen: 10 })
    expect(s.level).toBe(2)
  })

  it('3 bonnes réponses d\'affilée → monte de 1, jamais au-dessus de 5', () => {
    let s = { level: clampLevel(4), streak: 0, misses: 0 }
    for (let i = 0; i < 3; i++) s = nextLevel(s, { heard: '二人です、お願いします', errors: 0, soraLen: 14 })
    expect(s.level).toBe(5)
    for (let i = 0; i < 6; i++) s = nextLevel(s, { heard: '二人です、お願いします', errors: 0, soraLen: 14 })
    expect(s.level).toBe(5)
  })

  it('reconnaît les signes « je suis perdu »', () => {
    expect(isLost('もう一回お願いします')).toBe(true)
    expect(isLost('ゆっくりお願いします')).toBe(true)
    expect(isLost('窓のそばがいいです')).toBe(false)
  })
})

describe('v1.36 — le prompt de Sora', () => {
  const base = { rep: 1 as const, level: clampLevel(3), nbWords: 780, known: ['駅', '電車', '水'], targets: ['予約'], errors: [], facts: ['Il court des semi-marathons'], now: NOW }

  it('contient tes mots, ta scène, tes objectifs et le palier', () => {
    const scene = VOYAGE[0]
    const p = buildPrompt({ ...base, scene, mode: 'fluide' })
    expect(p).toContain('駅、電車、水')
    expect(p).toContain('予約')
    expect(p).toContain(scene.title)
    for (const g of goalsFor(scene, 1)) expect(p).toContain(g)
    expect(p).toContain('Tu commences au palier 3')
    expect(p).toContain('semi-marathons')
    expect(p).toContain('objectifs atteints ou pas, tu ne mets jamais fin à la conversation') // v1.61.1 : avant, Sora concluait
    expect(p).toContain('Les explications en français')
    expect(p).toContain('set_level')
    expect(p).toMatch(/dans \d+ jours/)
  })

  it('mode Strict : demande le JSON vérifiable, sans outils', () => {
    const p = buildPrompt({ ...base, scene: VOYAGE[1], mode: 'strict' })
    expect(p).toContain('Format de ta réponse')
    expect(p).toContain('[Kioku]')
    expect(p).not.toContain('appelle set_level')
  })

  it('la répétition change l\'imprévu et les objectifs', () => {
    const s = VOYAGE[2]
    expect(goalsFor(s, 1)).not.toEqual(goalsFor(s, 2))
    expect(twistFor(s, 1)).not.toBe(twistFor(s, 2))
    const p3 = buildPrompt({ ...base, rep: 3, scene: s, mode: 'fluide' })
    expect(p3).toContain('répétition 3')
  })

  it('séance Particules : les erreurs fréquentes sont dans la consigne', () => {
    const scene = sceneById('particules')!
    const e = frequentErrors(addError(emptyMemory(), { type: 'particule', point: 'に/で', correct: '東京に住んでいます' }, NOW), NOW)
    const p = buildPrompt({ ...base, errors: e, scene, mode: 'strict' })
    expect(p).toContain('に/で (particule, 1 fois')
  })

  it('après le voyage, le prompt le sait', () => {
    expect(buildPrompt({ ...base, scene: VOYAGE[0], mode: 'fluide', now: Date.UTC(2027, 2, 1) })).toContain('en ce moment en voyage')
    expect(buildPrompt({ ...base, scene: VOYAGE[0], mode: 'fluide', now: Date.UTC(2027, 5, 1) })).toContain('rentré')
  })

  it('la note « trop difficile » cite les mots', () => {
    expect(tooHardNote(['禁煙席'], false, 1, 2)).toContain('禁煙席')
    expect(tooHardNote([], true, 2, 2)).toContain('plusieurs questions')
  })

  it('toutes les séances ont 3 objectifs par répétition', () => {
    for (const s of ALL_SCENES) for (const r of [1, 2, 3] as const) expect(goalsFor(s, r)).toHaveLength(3)
    expect(new Set(ALL_SCENES.map((s) => s.id)).size).toBe(ALL_SCENES.length)
  })
})

describe('v1.36 — scènes rejouées', () => {
  it('répétition 1 → 2 → 3, puis de nouvelles missions (v1.45.7)', () => {
    expect([0, 1, 2, 3, 7].map(repOf)).toEqual([1, 2, 3, 4, 5])
  })
  it('scène du jour : celle commencée et pas finie, sinon une nouvelle', () => {
    expect(sceneOfDay({}).id).toBe(VOYAGE[0].id)
    expect(sceneOfDay({ [VOYAGE[0].id]: 3, [VOYAGE[3].id]: 1 }).id).toBe(VOYAGE[3].id)
    expect(sceneOfDay({ [VOYAGE[0].id]: 3 }).id).toBe(VOYAGE[1].id)
  })
})

describe('v1.36 — mémoire du tuteur', () => {
  it('erreurs fréquentes : les plus nombreuses, pas encore réussies 3 fois, récentes', () => {
    let m = emptyMemory()
    m = addError(m, { type: 'particule', point: 'に/で' }, NOW)
    m = addError(m, { type: 'particule', point: 'に/で' }, NOW)
    m = addError(m, { type: 'comparatif', point: 'より' }, NOW)
    m = addError(m, { type: 'citation', point: 'って' }, NOW - 40 * 86_400_000)
    const f = frequentErrors(m, NOW)
    expect(f.map((e) => e.point)).toEqual(['に/で', 'より'])
    for (let i = 0; i < 3; i++) m = addSuccess(m, 'に/で', NOW)
    expect(frequentErrors(m, NOW).map((e) => e.point)).toEqual(['より'])
    m = addError(m, { type: 'particule', point: 'に/で' }, NOW)
    expect(frequentErrors(m, NOW)[0].point).toBe('に/で')
  })

  it('faits : pas de doublons, 40 au plus', () => {
    let m = emptyMemory()
    m = addFact(m, 'Il a un chat')
    m = addFact(m, 'il a un chat')
    expect(m.facts).toHaveLength(1)
    for (let i = 0; i < 50; i++) m = addFact(m, `fait ${i}`)
    expect(m.facts).toHaveLength(40)
  })

  it('une mémoire abîmée est réparée sans planter', () => {
    expect(sanitizeMemory(null)).toEqual(emptyMemory())
    const m = sanitizeMemory({ t: 5, reps: { a: 2, b: 'x' }, errs: { k: { n: 1 }, z: 3 }, facts: ['ok', 4], sessions: 'non' })
    expect(m.reps).toEqual({ a: 2 })
    expect(Object.keys(m.errs)).toEqual(['k'])
    expect(m.facts).toEqual(['ok'])
    expect(m.sessions).toEqual([])
  })

  it('fin de séance : la répétition compte après 3 min ou une scène finie', () => {
    expect(countsAsRep({ elapsed: 120, sceneEnded: false })).toBe(false)
    expect(countsAsRep({ elapsed: 200, sceneEnded: false })).toBe(true)
    expect(countsAsRep({ elapsed: 60, sceneEnded: true })).toBe(true)
    const m = endSession(emptyMemory(), { d: NOW, scene: 'x', sec: 300, turns: 20, errors: 2, goals: 3, level: 4, mode: 'strict' }, true)
    expect(m.reps.x).toBe(1)
    expect(m.level).toBe(4)
  })

  it('applyToMemory : erreurs, réussites, faits, palier et répétition', () => {
    const s = snap({ errors: [err(), err({ type: 'naturel', point: '', natural: 'メニュー、もらえますか？' })], successes: ['より'], facts: ['Il court'], level: 4, lines: [{ id: 1, who: 'me', text: 'a' }] })
    const m = applyToMemory(emptyMemory(), s, VOYAGE[0].id, 'fluide', NOW)
    expect(Object.keys(m.errs)).toEqual(['particule:に/で'])
    expect(m.facts).toEqual(['Il court'])
    expect(m.reps[VOYAGE[0].id]).toBe(1)
    expect(m.sessions[0].errors).toBe(1)
    expect(m.level).toBe(4)
  })
})

describe('v1.36 — bilan et cartes', () => {
  it('erreurs → cartes : vraies erreurs d\'abord, sans doublon, 5 au plus', () => {
    const errors: ErrorRec[] = [
      err({ type: 'naturel', said: 'メニューをください', correct: 'メニューをください', natural: 'メニュー、もらえますか？', fr: 'Je peux avoir le menu ?' }),
      err(),
      err(), // doublon
      ...Array.from({ length: 6 }, (_, i) => err({ correct: `駅${i}に行きます`, fr: `phrase ${i}` })),
    ]
    const cards = errorsToCards(errors, {})
    expect(cards).toHaveLength(MAX_CARDS)
    expect(cards[0].jp).toBe('窓のそばに座りたいです')
    expect(cards[0].kana).toBe('まどのそばにすわりたいです')
    expect(cards[0].note).toContain('会話')
    expect(cards[0].note).toContain('Tu avais dit')
    expect(cards.filter((c) => c.jp === '窓のそばに座りたいです')).toHaveLength(1)
  })

  it('une phrase déjà dans tes cartes n\'est pas recréée ; la version naturelle devient une carte', () => {
    const have: Record<string, CustomCard> = { c1: { id: 'c1', jp: '窓のそばに座りたいです。', kana: '', fr: 'x', t: 1 } }
    const cards = errorsToCards([err(), err({ type: 'naturel', said: 'メニューをください', correct: 'メニューをください', natural: 'メニュー、もらえますか？', fr: 'Je peux avoir le menu ?' })], have)
    expect(cards.map((c) => c.jp)).toEqual(['メニュー、もらえますか？'])
  })

  it('une erreur sans traduction n\'est pas transformée en carte', () => {
    expect(errorsToCards([err({ fr: '' })], {})).toEqual([])
  })

  it('% de phrases justes', () => {
    const lines = Array.from({ length: 10 }, (_, i) => ({ id: i, who: 'me' as const, text: 'x' }))
    expect(accuracy(lines, [err(), err({ type: 'naturel' })])).toBe(90)
    expect(accuracy([], [])).toBe(null)
  })
})

describe('v1.36 — audio', () => {
  it('fabrique un WAV 16 kHz mono valide', () => {
    const pcm = new Int16Array([0, 1000, -1000, 32767]).buffer
    const wav = toWav([pcm, pcm])
    const v = new DataView(wav)
    expect(String.fromCharCode(...new Uint8Array(wav, 0, 4))).toBe('RIFF')
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(22, true)).toBe(1)
    expect(v.getUint32(40, true)).toBe(16)
    expect(wav.byteLength).toBe(44 + 16)
  })
})
