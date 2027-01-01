import { EXO_XP } from './exercise'
import { kwKey } from './recap'
import { create } from 'zustand'
import {
  type AppState,
  type DayStat,
  DEFAULT_SETTINGS,
  applyCatchUp,
  computeProgress,
  dayTotal,
  emptyState,
  levelFromXp,
  mergeStates,
  sanitize,
  streaks,
  totalReviews,
  totalXp,
  type Settings
} from './state'
import { type CardState, type Rating, answer, answerPractice, dayKey, dayNumber, isDue, isKnown, newCard } from './scheduler'
import { KEPT_PREFIX, NEW_PREFIX } from './firsts'
import { isNaturalId } from './natural'
import { type CustomCard, type Item, buildCatalog, parseCardId } from './deck'
import { knownSnap, type KnownSnap } from './roundmem'
import { TILL_XP, tillEntries, type TillAnswer } from './tillscore'
import { addImmersion, removeJapaneseTime, withJapaneseBase } from './jtime'
import { ALL, type Filter, buildPractice, buildQueue, interleave, pickWarmup, withUnlimitedReviews, withMoreNew, exerciseRound, NEW_ROUND } from './queue'
import { ACHIEVEMENTS, TIERS, buildStats, newlyUnlocked, type Achievement } from './achievements'
import { ALL_CHALLENGES_BONUS, cardComboBonus, challengeProgress, comboKey, comboStepsReached, listenKey, listenReward, rewardStats, type ListenMode, type ListenReward } from './rewards'
import { examKey, examStats, type ExamMode, type ExamLevel } from './exam'
import { oralKey, oralReward, type OralMode, type OralReward } from './oral'
import { conjKey, conjReward, conjugatedTotal, type ConjReward } from './conjdrill'
import { VILLAGER_PER_DAY, VILLAGER_XP, villageStats, villagerCount, villagerKey } from './village'
import { shinyBefore, shinyCount, shinyKey, shinyOutcome, type ShinyKind } from './shiny'
import { activeFestival, earnedDecorations, festivalKey, festivalProgress, festivalYear } from './festivals'
import { goldCount, scrollKanji } from './scroll'
import { traceKey, traceReward, tracedPerfect } from './trace'
import { roomPoints, withRoomBase } from './room'

const LS_KEY = 'kioku:v1' // ⚠️ ne jamais changer : c'est la clé de ta sauvegarde locale
const LS_DEVICE = 'kioku:device'
const LS_VER = 'kioku:appver'
const LS_BACKUP = 'kioku:backup:avant-v1.1'
const LS_BACKUP2 = 'kioku:backup:avant-v1.2'
const LS_BACKUP3 = 'kioku:backup:avant-v1.3'
export const APP_VERSION = '1.79.0'
/** v1.19 : l'échauffement en début de séance est retiré (séances plus courtes : mots + phrases à trous). */
const WARMUP = false as boolean
const LS_BACKUP4 = 'kioku:backup:avant-v1.4'
const LS_BACKUP5 = 'kioku:backup:avant-v1.5'
const LS_BACKUP6 = 'kioku:backup:avant-v1.6'
const LS_BACKUP7 = 'kioku:backup:avant-v1.7'
const LS_BACKUP9 = 'kioku:backup:avant-v1.9'
const LS_BACKUP91 = 'kioku:backup:avant-v1.9.1'
const LS_BACKUP10 = 'kioku:backup:avant-v1.10'
const LS_BACKUP11 = 'kioku:backup:avant-v1.11'
const LS_BACKUP12 = 'kioku:backup:avant-v1.12'
const LS_BACKUP13 = 'kioku:backup:avant-v1.13'
const LS_BACKUP14 = 'kioku:backup:avant-v1.14'
const LS_BACKUP15 = 'kioku:backup:avant-v1.15'
const LS_BACKUP16 = 'kioku:backup:avant-v1.16'
const LS_BACKUP17 = 'kioku:backup:avant-v1.17'
const LS_BACKUP18 = 'kioku:backup:avant-v1.18'
const LS_BACKUP19 = 'kioku:backup:avant-v1.19'
const LS_BACKUP20 = 'kioku:backup:avant-v1.20'
const LS_BACKUP21 = 'kioku:backup:avant-v1.21'
const LS_BACKUP22 = 'kioku:backup:avant-v1.22'
const LS_BACKUP23 = 'kioku:backup:avant-v1.23'
const LS_BACKUP24 = 'kioku:backup:avant-v1.24'
const LS_BACKUP25 = 'kioku:backup:avant-v1.25'
const LS_BACKUP26 = 'kioku:backup:avant-v1.26'
const LS_BACKUP27 = 'kioku:backup:avant-v1.27'
const LS_BACKUP28 = 'kioku:backup:avant-v1.28'
const LS_BACKUP29 = 'kioku:backup:avant-v1.29'
const LS_BACKUP30 = 'kioku:backup:avant-v1.30'
const LS_BACKUP31 = 'kioku:backup:avant-v1.31'
const LS_BACKUP32 = 'kioku:backup:avant-v1.32'
const LS_BACKUP33 = 'kioku:backup:avant-v1.33'
const LS_BACKUP34 = 'kioku:backup:avant-v1.34'
const LS_BACKUP341 = 'kioku:backup:avant-v1.34.1'
const LS_BACKUP35 = 'kioku:backup:avant-v1.35'
const LS_BACKUP36 = 'kioku:backup:avant-v1.36'
const LS_BACKUP361 = 'kioku:backup:avant-v1.36.1'
const LS_BACKUP37 = 'kioku:backup:avant-v1.37'
const LS_BACKUP38 = 'kioku:backup:avant-v1.38'
const LS_BACKUP40 = 'kioku:backup:avant-v1.40'
const LS_BACKUP401 = 'kioku:backup:avant-v1.40.1'
const LS_BACKUP41 = 'kioku:backup:avant-v1.41'
const LS_BACKUP411 = 'kioku:backup:avant-v1.41.1'
const LS_BACKUP42 = 'kioku:backup:avant-v1.42'
const LS_BACKUP43 = 'kioku:backup:avant-v1.43'
const LS_BACKUP44 = 'kioku:backup:avant-v1.44'
const LS_BACKUP441 = 'kioku:backup:avant-v1.44.1'
const LS_BACKUP45 = 'kioku:backup:avant-v1.45'
const LS_BACKUP451 = 'kioku:backup:avant-v1.45.1'
const LS_BACKUP452 = 'kioku:backup:avant-v1.45.2'
const LS_BACKUP453 = 'kioku:backup:avant-v1.45.3'
const LS_BACKUP454 = 'kioku:backup:avant-v1.45.4'
const LS_BACKUP455 = 'kioku:backup:avant-v1.45.5'
const LS_BACKUP456 = 'kioku:backup:avant-v1.45.6'
const LS_BACKUP457 = 'kioku:backup:avant-v1.45.7'
const LS_BACKUP46 = 'kioku:backup:avant-v1.46'
const LS_BACKUP461 = 'kioku:backup:avant-v1.46.1'
const LS_BACKUP47 = 'kioku:backup:avant-v1.47'
const LS_BACKUP471 = 'kioku:backup:avant-v1.47.1'
const LS_BACKUP472 = 'kioku:backup:avant-v1.47.2'
const LS_BACKUP48 = 'kioku:backup:avant-v1.48'
const LS_BACKUP481 = 'kioku:backup:avant-v1.48.1'
const LS_BACKUP49 = 'kioku:backup:avant-v1.49'
const LS_BACKUP491 = 'kioku:backup:avant-v1.49.1'
const LS_BACKUP50 = 'kioku:backup:avant-v1.50'
const LS_BACKUP501 = 'kioku:backup:avant-v1.50.1'
const LS_BACKUP502 = 'kioku:backup:avant-v1.50.2'
const LS_BACKUP51 = 'kioku:backup:avant-v1.51'
const LS_BACKUP52 = 'kioku:backup:avant-v1.52'
const LS_BACKUP521 = 'kioku:backup:avant-v1.52.1'
const LS_BACKUP522 = 'kioku:backup:avant-v1.52.2'
const LS_BACKUP53 = 'kioku:backup:avant-v1.53'
const LS_BACKUP531 = 'kioku:backup:avant-v1.53.1'
const LS_BACKUP54 = 'kioku:backup:avant-v1.54'
const LS_BACKUP55 = 'kioku:backup:avant-v1.55'
const LS_BACKUP56 = 'kioku:backup:avant-v1.56'
const LS_BACKUP57 = 'kioku:backup:avant-v1.57'
const LS_BACKUP571 = 'kioku:backup:avant-v1.57.1'
const LS_BACKUP58 = 'kioku:backup:avant-v1.58'
const LS_BACKUP59 = 'kioku:backup:avant-v1.59'
const LS_BACKUP591 = 'kioku:backup:avant-v1.59.1'
const LS_BACKUP60 = 'kioku:backup:avant-v1.60'
const LS_BACKUP61 = 'kioku:backup:avant-v1.61'
const LS_BACKUP611 = 'kioku:backup:avant-v1.61.1'
const LS_BACKUP62 = 'kioku:backup:avant-v1.62'
const LS_BACKUP63 = 'kioku:backup:avant-v1.63'
const LS_BACKUP64 = 'kioku:backup:avant-v1.64'
const LS_BACKUP641 = 'kioku:backup:avant-v1.64.1'
const LS_BACKUP65 = 'kioku:backup:avant-v1.65'
const LS_BACKUP66 = 'kioku:backup:avant-v1.66'
const LS_BACKUP661 = 'kioku:backup:avant-v1.66.1'
const LS_BACKUP67 = 'kioku:backup:avant-v1.67'
const LS_BACKUP68 = 'kioku:backup:avant-v1.68'
const LS_BACKUP69 = 'kioku:backup:avant-v1.69'
const LS_BACKUP691 = 'kioku:backup:avant-v1.69.1'
const LS_BACKUP70 = 'kioku:backup:avant-v1.70'
const LS_BACKUP701 = 'kioku:backup:avant-v1.70.1'
const LS_BACKUP71 = 'kioku:backup:avant-v1.71'
const LS_BACKUP72 = 'kioku:backup:avant-v1.72'
const LS_BACKUP73 = 'kioku:backup:avant-v1.73'
const LS_BACKUP731 = 'kioku:backup:avant-v1.73.1'
const LS_BACKUP74 = 'kioku:backup:avant-v1.74'
const LS_BACKUP75 = 'kioku:backup:avant-v1.75'
const LS_BACKUP76 = 'kioku:backup:avant-v1.76'
const LS_BACKUP77 = 'kioku:backup:avant-v1.77'
const LS_BACKUP78 = 'kioku:backup:avant-v1.78'
const LS_BACKUP79 = 'kioku:backup:avant-v1.79'

export const XP_BY_RATING: Record<Rating, number> = { 1: 2, 2: 5, 3: 8, 4: 10, 5: 12 }
export const XP_NEW = 5
export const XP_SESSION = 20

/** v1.11 — combo après une réponse : Bien +1, Facile +2, Hésitant/Difficile = pause, Oublié = remis à zéro. */
export const comboAfter = (combo: number, r: Rating): number => (r === 5 ? combo + 2 : r === 4 ? combo + 1 : r === 1 ? 0 : combo)
export const XP_GOAL = 30
export const FESTIVAL_XP = 100

// ───────── Persistance locale ─────────
function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* stockage indisponible : l'app fonctionne quand même en mémoire */
  }
}

function deviceId(): string {
  let id = safeGet(LS_DEVICE)
  if (!id) {
    id = Math.random().toString(36).slice(2, 8)
    safeSet(LS_DEVICE, id)
  }
  return id
}

/** Filet de sécurité : à la première ouverture après une mise à jour, on garde une copie de la sauvegarde locale. */
function snapshotBeforeUpdate() {
  if (safeGet(LS_VER) === APP_VERSION) return
  const raw = safeGet(LS_KEY)
  if (raw && !safeGet(LS_BACKUP)) safeSet(LS_BACKUP, raw)
  // v1.2 : une 2e copie, prise au premier lancement de la 1.2 (la première reste intacte)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP2)) safeSet(LS_BACKUP2, raw)
  // v1.3 : une 3e copie, prise au premier lancement de la 1.3 (les deux premières restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP3)) safeSet(LS_BACKUP3, raw)
  // v1.4 : une 4e copie (les trois premières restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP4)) safeSet(LS_BACKUP4, raw)
  // v1.5 : une 5e copie (les quatre premières restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP5)) safeSet(LS_BACKUP5, raw)
  // v1.6 : une 6e copie (les cinq premières restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP6)) safeSet(LS_BACKUP6, raw)
  // v1.7 : une 7e copie (les six premières restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP7)) safeSet(LS_BACKUP7, raw)
  // v1.9 : une 8e copie, avant le rattrapage des cartes retenues (les précédentes restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP9)) safeSet(LS_BACKUP9, raw)
  // v1.9.1 : une 9e copie, avant le 2e rattrapage des cartes retenues
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP91)) safeSet(LS_BACKUP91, raw)
  // v1.10 : une 10e copie, avant le passage à FSRS (les précédentes restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP10)) safeSet(LS_BACKUP10, raw)
  // v1.11 : une 11e copie, avant le village et les nouveaux combos
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP11)) safeSet(LS_BACKUP11, raw)
  // v1.12 : une 12e copie, avant les fêtes de saison et le parchemin d'or
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP12)) safeSet(LS_BACKUP12, raw)
  // v1.13 : une 13e copie, avant les cartes à trous
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP13)) safeSet(LS_BACKUP13, raw)
  // v1.14 : copie avant les cartes de forme (verbes, adjectifs)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP14)) safeSet(LS_BACKUP14, raw)
  // v1.15 : copie avant la chambre d'étude (les précédentes restent intactes)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP15)) safeSet(LS_BACKUP15, raw)
  // v1.16 : copie avant la chambre vue de loin
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP16)) safeSet(LS_BACKUP16, raw)
  // v1.17 : copie avant les phrases par blocs
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP17)) safeSet(LS_BACKUP17, raw)
  // v1.18 : copie avant les révisions variées
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP18)) safeSet(LS_BACKUP18, raw)
  // v1.19 : copie avant la version simplifiée
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP19)) safeSet(LS_BACKUP19, raw)
  // v1.20 : copie avant « la manche jusqu'à Bien »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP20)) safeSet(LS_BACKUP20, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP21)) safeSet(LS_BACKUP21, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP22)) safeSet(LS_BACKUP22, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP23)) safeSet(LS_BACKUP23, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP24)) safeSet(LS_BACKUP24, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP25)) safeSet(LS_BACKUP25, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP26)) safeSet(LS_BACKUP26, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP27)) safeSet(LS_BACKUP27, raw)
  // v1.28 : copie avant la nouvelle voix (Kurono), le retrait du mode voiture et la nouvelle carte « Révisions »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP28)) safeSet(LS_BACKUP28, raw)
  // v1.29 : copie avant le choix Tout / Mots / Phrases
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP29)) safeSet(LS_BACKUP29, raw)
  // v1.30 : copie avant le temps total de japonais
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP30)) safeSet(LS_BACKUP30, raw)
  // v1.31 : copie avant le nouveau bilan de manche
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP31)) safeSet(LS_BACKUP31, raw)
  // v1.32 : copie avant les 300 nouvelles phrases
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP32)) safeSet(LS_BACKUP32, raw)
  // v1.33 : copie avant plus de nouvelles cartes et le vocabulaire N3 complet
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP33)) safeSet(LS_BACKUP33, raw)
  // v1.34 : copie avant le mode Exercice
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP34)) safeSet(LS_BACKUP34, raw)
  // v1.34.1 : copie avant la version plus rapide
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP341)) safeSet(LS_BACKUP341, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP35)) safeSet(LS_BACKUP35, raw)
  // v1.36 : copie avant le mode 会話
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP36)) safeSet(LS_BACKUP36, raw)
  // v1.36.1 : copie avant la correction du micro de 会話
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP361)) safeSet(LS_BACKUP361, raw)
  // v1.37 : copie avant 会話 plus vivant
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP37)) safeSet(LS_BACKUP37, raw)
  // v1.38 : copie avant 会話 façon Praktika
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP38)) safeSet(LS_BACKUP38, raw)
  // v1.40 : copie avant 会話 en direct
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP40)) safeSet(LS_BACKUP40, raw)
  // v1.40.1 : copie avant la correction du relancement de 会話
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP401)) safeSet(LS_BACKUP401, raw)
  // v1.41 : copie avant l'accueil épuré
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP41)) safeSet(LS_BACKUP41, raw)
  // v1.41.1 : copie prise au premier lancement de la 1.41.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP411)) safeSet(LS_BACKUP411, raw)
  // v1.42 : copie avant l'accueil façon Apple
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP42)) safeSet(LS_BACKUP42, raw)
  // copie avant la v1.43 (500 phrases de voyage, exercices en boucle)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP43)) safeSet(LS_BACKUP43, raw)
  // copie avant la v1.44 (nouvel écran de lancement)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP44)) safeSet(LS_BACKUP44, raw)
  // v1.44.1 : copie prise au premier lancement de la 1.44.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP441)) safeSet(LS_BACKUP441, raw)
  // v1.45 : copie avant la barre du bas en icônes seules
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP45)) safeSet(LS_BACKUP45, raw)
  // v1.45.1 : copie prise au premier lancement de la 1.45.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP451)) safeSet(LS_BACKUP451, raw)
  // v1.45.2 : copie prise au premier lancement de la 1.45.2
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP452)) safeSet(LS_BACKUP452, raw)
  // v1.45.3 : copie prise au premier lancement de la 1.45.3
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP453)) safeSet(LS_BACKUP453, raw)
  // v1.45.4 : copie prise au premier lancement de la 1.45.4
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP454)) safeSet(LS_BACKUP454, raw)
  // v1.45.5 : copie avant le journal des conversations
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP455)) safeSet(LS_BACKUP455, raw)
  // v1.45.6 : copie avant les fautes précises de Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP456)) safeSet(LS_BACKUP456, raw)
  // v1.45.7 : copie avant les nouvelles missions de Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP457)) safeSet(LS_BACKUP457, raw)
  // v1.46 : copie avant le mode voiture
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP46)) safeSet(LS_BACKUP46, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP461)) safeSet(LS_BACKUP461, raw)
  // v1.47 : Sora par niveau (N5, N4, N3), vitesse et niveau oral estimé
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP47)) safeSet(LS_BACKUP47, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP471)) safeSet(LS_BACKUP471, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP472)) safeSet(LS_BACKUP472, raw)
  // v1.48 : copie avant le nouvel accueil
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP48)) safeSet(LS_BACKUP48, raw)
  // v1.48.1 : copie avant les corrections de Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP481)) safeSet(LS_BACKUP481, raw)
  // v1.49 : aides de lecture à cocher sur les phrases à trous
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP49)) safeSet(LS_BACKUP49, raw)
  // v1.49.1 : discussion libre remise en avant
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP491)) safeSet(LS_BACKUP491, raw)
  // v1.50 : copie avant les nouveaux thèmes de Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP50)) safeSet(LS_BACKUP50, raw)
  // v1.50.1 : copie prise au premier lancement
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP501)) safeSet(LS_BACKUP501, raw)
  // v1.50.2 : copie avant la séparation des thèmes de Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP502)) safeSet(LS_BACKUP502, raw)
  // v1.51 : copie avant la vraie discussion avec Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP51)) safeSet(LS_BACKUP51, raw)
  // v1.52 : copie avant le bilan du jour
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP52)) safeSet(LS_BACKUP52, raw)
  // v1.52.1 : copie prise au premier lancement
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP521)) safeSet(LS_BACKUP521, raw)
  // v1.52.2 : copie prise au premier lancement
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP522)) safeSet(LS_BACKUP522, raw)
  // v1.53 : copie prise au premier lancement
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP53)) safeSet(LS_BACKUP53, raw)
  // v1.53.1 : copie prise au premier lancement
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP531)) safeSet(LS_BACKUP531, raw)
  // v1.54 : copie avant les discussions sur un sujet et les 15 nouveaux thèmes
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP54)) safeSet(LS_BACKUP54, raw)
  // v1.55 : copie avant le carnet de Sora
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP55)) safeSet(LS_BACKUP55, raw)
  // v1.56 : copie juste avant la baie derrière les cartes
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP56)) safeSet(LS_BACKUP56, raw)
  // v1.57 : copie juste avant le décor par saison et le jeu du mensonge
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP57)) safeSet(LS_BACKUP57, raw)
  // v1.57.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP571)) safeSet(LS_BACKUP571, raw)
  // v1.58
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP58)) safeSet(LS_BACKUP58, raw)
  // v1.59
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP59)) safeSet(LS_BACKUP59, raw)
  // v1.59.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP591)) safeSet(LS_BACKUP591, raw)
  // v1.60
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP60)) safeSet(LS_BACKUP60, raw)
  // v1.61
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP61)) safeSet(LS_BACKUP61, raw)
  // v1.61.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP611)) safeSet(LS_BACKUP611, raw)
  // v1.62
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP62)) safeSet(LS_BACKUP62, raw)
  // v1.63
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP63)) safeSet(LS_BACKUP63, raw)
  // v1.64 : copie de sécurité avant « Le vrai parlé »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP64)) safeSet(LS_BACKUP64, raw)
  // v1.64.1
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP641)) safeSet(LS_BACKUP641, raw)
  // v1.65 : copie de sécurité avant « La commande »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP65)) safeSet(LS_BACKUP65, raw)
  // v1.66 : copie de sécurité avant « Les annonces »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP66)) safeSet(LS_BACKUP66, raw)
  // v1.66.1 : copie de sécurité avant « Sora explique en français »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP661)) safeSet(LS_BACKUP661, raw)
  // v1.67 : copie de sécurité avant « Sora au comptoir »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP67)) safeSet(LS_BACKUP67, raw)
  // v1.68 : copie avant « Les panneaux »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP68)) safeSet(LS_BACKUP68, raw)
  // v1.69 : copie avant les cases sur les cartes de mots
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP69)) safeSet(LS_BACKUP69, raw)
  // v1.69.1 : copie avant « des corrections plus sûres »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP691)) safeSet(LS_BACKUP691, raw)
  // v1.70 : copie avant les deux nouveaux jeux
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP70)) safeSet(LS_BACKUP70, raw)
  // v1.70.1 : copie avant Sora moins insistant
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP701)) safeSet(LS_BACKUP701, raw)
  // v1.71 : copie avant les verbes jumeaux
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP71)) safeSet(LS_BACKUP71, raw)
  // v1.72 : copie avant les traductions vérifiées
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP72)) safeSet(LS_BACKUP72, raw)
  // copie prise juste avant la première ouverture en v1.73
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP73)) safeSet(LS_BACKUP73, raw)
  // v1.73.1 : copie avant les fautes retirées du bilan
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP731)) safeSet(LS_BACKUP731, raw)
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP74)) safeSet(LS_BACKUP74, raw)
  // v1.75 : copie avant « Sora par messages »
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP75)) safeSet(LS_BACKUP75, raw)
  // v1.76 : copie avant les thèmes de Sora en dessins
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP76)) safeSet(LS_BACKUP76, raw)
  // v1.77 : copie avant les corrections de Sora plus légères
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP77)) safeSet(LS_BACKUP77, raw)
  // v1.78 : copie avant les corrections de Sora qui disent pourquoi
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP78)) safeSet(LS_BACKUP78, raw)
  // v1.79 : copie avant les corrections des messages refaites
  if (raw && safeGet(LS_VER) && !safeGet(LS_BACKUP79)) safeSet(LS_BACKUP79, raw)
  safeSet(LS_VER, APP_VERSION)
}
export const getBackup = (): string | null => safeGet(LS_BACKUP79) ?? safeGet(LS_BACKUP78) ?? safeGet(LS_BACKUP77) ?? safeGet(LS_BACKUP76) ?? safeGet(LS_BACKUP75) ?? safeGet(LS_BACKUP74) ?? safeGet(LS_BACKUP731) ?? safeGet(LS_BACKUP73) ?? safeGet(LS_BACKUP72) ?? safeGet(LS_BACKUP71) ?? safeGet(LS_BACKUP701) ?? safeGet(LS_BACKUP70) ?? safeGet(LS_BACKUP691) ?? safeGet(LS_BACKUP69) ?? safeGet(LS_BACKUP68) ?? safeGet(LS_BACKUP67) ?? safeGet(LS_BACKUP661) ?? safeGet(LS_BACKUP66) ?? safeGet(LS_BACKUP65) ?? safeGet(LS_BACKUP641) ?? safeGet(LS_BACKUP64) ?? safeGet(LS_BACKUP63) ?? safeGet(LS_BACKUP62) ?? safeGet(LS_BACKUP611) ?? safeGet(LS_BACKUP61) ?? safeGet(LS_BACKUP60) ?? safeGet(LS_BACKUP591) ?? safeGet(LS_BACKUP59) ?? safeGet(LS_BACKUP58) ?? safeGet(LS_BACKUP571) ?? safeGet(LS_BACKUP57) ?? safeGet(LS_BACKUP56) ?? safeGet(LS_BACKUP55) ?? safeGet(LS_BACKUP54) ?? safeGet(LS_BACKUP531) ?? safeGet(LS_BACKUP53) ?? safeGet(LS_BACKUP522) ?? safeGet(LS_BACKUP521) ?? safeGet(LS_BACKUP52) ?? safeGet(LS_BACKUP51) ?? safeGet(LS_BACKUP502) ?? safeGet(LS_BACKUP501) ?? safeGet(LS_BACKUP50) ?? safeGet(LS_BACKUP491) ?? safeGet(LS_BACKUP49) ?? safeGet(LS_BACKUP481) ?? safeGet(LS_BACKUP48) ?? safeGet(LS_BACKUP472) ?? safeGet(LS_BACKUP471) ?? safeGet(LS_BACKUP47) ?? safeGet(LS_BACKUP461) ?? safeGet(LS_BACKUP46) ?? safeGet(LS_BACKUP457) ?? safeGet(LS_BACKUP456) ?? safeGet(LS_BACKUP455) ?? safeGet(LS_BACKUP454) ?? safeGet(LS_BACKUP453) ?? safeGet(LS_BACKUP452) ?? safeGet(LS_BACKUP451) ?? safeGet(LS_BACKUP45) ?? safeGet(LS_BACKUP441) ?? safeGet(LS_BACKUP44) ?? safeGet(LS_BACKUP43) ?? safeGet(LS_BACKUP42) ?? safeGet(LS_BACKUP411) ?? safeGet(LS_BACKUP41) ?? safeGet(LS_BACKUP401) ?? safeGet(LS_BACKUP40) ?? safeGet(LS_BACKUP38) ?? safeGet(LS_BACKUP37) ?? safeGet(LS_BACKUP361) ?? safeGet(LS_BACKUP36) ?? safeGet(LS_BACKUP35) ?? safeGet(LS_BACKUP341) ?? safeGet(LS_BACKUP34) ?? safeGet(LS_BACKUP33) ?? safeGet(LS_BACKUP32) ?? safeGet(LS_BACKUP31) ?? safeGet(LS_BACKUP30) ?? safeGet(LS_BACKUP29) ?? safeGet(LS_BACKUP28) ?? safeGet(LS_BACKUP27) ?? safeGet(LS_BACKUP26) ?? safeGet(LS_BACKUP25) ?? safeGet(LS_BACKUP24) ?? safeGet(LS_BACKUP23) ?? safeGet(LS_BACKUP22) ?? safeGet(LS_BACKUP21) ?? safeGet(LS_BACKUP20) ?? safeGet(LS_BACKUP19) ?? safeGet(LS_BACKUP18) ?? safeGet(LS_BACKUP17) ?? safeGet(LS_BACKUP16) ?? safeGet(LS_BACKUP15) ?? safeGet(LS_BACKUP14) ?? safeGet(LS_BACKUP13) ?? safeGet(LS_BACKUP12) ?? safeGet(LS_BACKUP11) ?? safeGet(LS_BACKUP10) ?? safeGet(LS_BACKUP91) ?? safeGet(LS_BACKUP9) ?? safeGet(LS_BACKUP7) ?? safeGet(LS_BACKUP6) ?? safeGet(LS_BACKUP5) ?? safeGet(LS_BACKUP4) ?? safeGet(LS_BACKUP3) ?? safeGet(LS_BACKUP2) ?? safeGet(LS_BACKUP)

export function loadState(): AppState {
  const raw = safeGet(LS_KEY)
  if (!raw) return emptyState()
  try {
    return sanitize(JSON.parse(raw))
  } catch {
    return emptyState()
  }
}

// ───────── Types de session ─────────
export interface Toast {
  id: number
  kind: 'ach' | 'goal' | 'level' | 'info'
  title: string
  text: string
  emoji: string
}

interface UndoInfo {
  cardKey: string
  prevCard: CardState | undefined
  prevDay: DayStat | undefined
  xp: number
  wasNew: boolean
  forgot: boolean
  hard?: boolean // réponse « Difficile » (v1.7)
  shownAt: number
  practice?: boolean // séance d'entraînement (les cartes non dues ne bougent pas, sauf si on les rate)
  requeued?: boolean // la carte a été remise en fin de file
  newMissed?: boolean // ce raté a ajouté la carte à la liste des ratés de la séance
  newSeen?: boolean // ce mot a été ajouté à la liste des mots vus
  prevCombo?: number // combo avant cette réponse (v1.6)
  prevBestCombo?: number
  shinyJoined?: boolean // la carte est entrée dans la collection shiny à cette réponse (v1.11)
  noted?: string[] // v1.52 : dates posées pour le bilan du jour à cette réponse (clés de `ach`)
}

export interface Session {
  filter: Filter
  extra: number
  queue: string[]
  learn: Array<{ id: string; due: number }>
  current: string | null
  revealed: boolean
  total: number
  done: number
  answered: number
  forgot: number
  /** réponses « Difficile » (demi-raté, comptent pour 35 % dans le pourcentage). Ajouté en v1.7. */
  hard?: number
  xp: number
  start: number
  shownAt: number
  undo: UndoInfo | null
  finished: boolean
  newSeen: number
  /** entraînement : une réussite ne repousse pas la date de révision ; un raté, lui, compte comme une vraie révision. L'XP compte toujours. */
  practice: boolean
  /** cartes ratées pendant cette séance (elles rejoignent tes points faibles) */
  missed: string[]
  /** v1.20 : cartes déjà répondues dans cette séance (pour ne pas re-planifier une carte revue plusieurs fois) */
  answeredKeys?: string[]
  /** mots (ids) vus pendant la séance — servent à choisir les phrases naturelles de fin de séance */
  seen: string[]
  /** cartes « échauffement » (phrases à traduire en début de séance) */
  warm: string[]
  /** réponses écrites : on tape la traduction française avant de retourner la carte */
  typeTr: boolean
  /** Manches : cartes des manches suivantes (la manche en cours est dans `queue`). Ajouté en v1.5. */
  later: string[]
  /** numéro de la manche en cours (à partir de 1) et nombre total de manches */
  round: number
  rounds: number
  /** v1.43 — mode Exercice : les tours s'enchaînent sans fin, jusqu'à « Arrêter ». Phrases du tour en cours. */
  loop?: string[]
  /** pause entre deux manches : bilan, puis « Continuer » ou « Arrêter » */
  pause: boolean
  /** compteurs au début de la manche en cours (pour le bilan de manche) */
  /** v1.31 : + `keys` (nombre de cartes déjà répondues dans `answeredKeys`) et `known` (mots, niveaux JLPT et kanji connus au début de la manche) */
  roundFrom: { answered: number; forgot: number; missed: number; hard?: number; keys?: number; known?: KnownSnap }
  /** Combo : bonnes réponses d'affilée (un « Oublié » le remet à zéro, « Difficile » le fige) et meilleur combo de la séance. Ajouté en v1.6. */
  combo: number
  bestCombo: number
}

/**
 * Découpe une séance en manches d'environ `chunk` cartes, de tailles égales.
 * Une séance courte (jusqu'à une manche et demie) reste en un seul morceau.
 */
export function splitRounds(queue: string[], chunk: number): { first: string[]; later: string[]; rounds: number } {
  if (!chunk || chunk <= 0 || queue.length <= chunk + Math.floor(chunk / 2)) return { first: queue, later: [], rounds: 1 }
  const rounds = Math.max(2, Math.round(queue.length / chunk))
  const size = Math.ceil(queue.length / rounds)
  return { first: queue.slice(0, size), later: queue.slice(size), rounds }
}

interface Store {
  ready: boolean
  state: AppState
  items: Item[]
  byId: Map<string, Item>
  device: string
  session: Session | null
  /** v1.21 : l'écoute en boucle est ouverte */
  loop: boolean
  setLoop: (on: boolean) => void
  /** v1.36 : l'écran 会話 (conversation avec Sora) est ouvert */
  kaiwa: boolean
  setKaiwa: (on: boolean) => void
  /** v1.47 : trophées gagnés avec Sora (une seule fois chacun) */
  awardSora: (ids: string[]) => void
  /** v1.23 : le temps passé dans l'écoute en boucle compte dans le temps de pratique (sans XP). */
  addListenTime: (sec: number) => void
  /** v1.60 : une partie « À la caisse » finie */
  recordTill: (answers: TillAnswer[], sec: number) => void
  /** v1.64 : une partie d'un jeu d'écoute, avec ses lignes d'historique déjà prêtes (« Le vrai parlé ») */
  recordGame: (entries: Record<string, number>, xp: number, sec: number) => void
  /** v1.26 : relevé du nombre de mots retenus, une fois par jour (courbe du résumé de fin de séance). */
  noteKnown: (known: number) => void
  toasts: Toast[]
  confettiTick: number
  sync: { status: 'off' | 'idle' | 'syncing' | 'ok' | 'error'; email?: string; last?: number; message?: string }

  init: () => void
  setSync: (s: Store['sync']) => void
  applyRemote: (remote: AppState) => void
  updateSettings: (patch: Partial<Settings>) => void
  setMemo: (cardKey: string, text: string) => void
  addCustom: (c: { jp: string; kana: string; fr: string; note?: string }) => string
  editCustom: (id: string, c: { jp: string; kana: string; fr: string; note?: string }) => void
  deleteCustom: (id: string) => void
  startSession: (f?: Filter, extra?: number, opts?: { warm?: number; typeTr?: boolean }) => void
  /** v1.58 : ajoute de l'immersion hors de Kioku (minutes, moment) ; et retire un ajout */
  addImmersion: (min: number, at?: number) => void
  removeJpTime: (t: number) => void
  /** Pause entre deux manches : passe à la manche suivante. */
  continueRound: () => void
  /** Pause entre deux manches : arrête la séance (les cartes restantes attendent la prochaine séance). */
  stopRounds: () => void
  reveal: () => void
  rate: (r: Rating) => void
  markKnown: () => void
  undo: () => void
  endSession: () => void
  recordExam: (r: { lvl: ExamLevel; mode: ExamMode; ok: number; total: number }) => number
  /** Écoute terminée : `results` = juste/faux pour chaque question. Renvoie le détail de l'XP gagné. */
  recordListen: (r: { mode: ListenMode; results: boolean[] }) => ListenReward
  /** Exercice oral terminé (shadowing ou production orale) : XP, sans effet sur le planning. Ajouté en v1.10. */
  recordOral: (r: { mode: OralMode; results: boolean[]; sec?: number }) => OralReward
  /** Note une phrase naturelle de fin de séance : « Compris » ou « À revoir » (entre dans le planning comme une vraie carte, + XP). */
  rateSentence: (itemId: string, ok: boolean) => void
  /** Phrase d'un habitant du village comprise : +10 XP (3 par jour au plus). Renvoie l'XP gagné. Ajouté en v1.11. */
  understandVillager: (lineId: string) => number
  /** Tracé de kanji terminé : `mistakes` = erreurs par kanji. Renvoie l'XP gagné. Ajouté en v1.13. */
  recordTrace: (r: { mistakes: number[]; sec?: number }) => number
  /** Entraînement « Conjugaison » terminé : XP, sans effet sur le planning. Ajouté en v1.14. */
  recordConj: (r: { results: boolean[]; sec?: number }) => ConjReward
  /** Revient à l'état d'un point de restauration (les cartes de la copie deviennent les plus récentes, donc elles gagnent à la synchro). */
  restoreSnapshot: (json: string) => boolean
  exportJson: () => string
  importJson: (json: string) => boolean
  resetAll: () => void
  dismissToast: (id: number) => void
  /** Vérifie défis du jour et trophées sans action (à l'ouverture, une fois la synchro faite). Ajouté en v1.6. */
  refreshRewards: () => void
}

let toastId = 1

export const useStore = create<Store>((set, get) => {
  const initial = { ...buildCatalog({}) }
  const today = () => dayKey(dayNumber(Date.now()))

  /** Écrit un nouvel état (et reconstruit le catalogue si les cartes perso ont changé). */
  const commit = (patch: Partial<AppState>) => {
    const prev = get().state
    const next: AppState = { ...prev, ...patch }
    const cat = patch.custom && patch.custom !== prev.custom ? buildCatalog(next.custom) : null
    set({ state: next, ...(cat ? { items: cat.items, byId: cat.byId } : {}) })
  }

  const addToDay = (state: AppState, dev: string, day: string, delta: Partial<DayStat>): AppState['daily'] => {
    const cur = state.daily[day]?.[dev] ?? { n: 0, nw: 0, np: 0, ok: 0, xp: 0, sec: 0, rv: 0, nv: 0 }
    const upd: DayStat = {
      n: cur.n + (delta.n ?? 0),
      nw: cur.nw + (delta.nw ?? 0),
      np: cur.np + (delta.np ?? 0),
      ok: cur.ok + (delta.ok ?? 0),
      xp: cur.xp + (delta.xp ?? 0),
      sec: cur.sec + (delta.sec ?? 0),
      rv: (cur.rv ?? 0) + (delta.rv ?? 0),
      nv: (cur.nv ?? 0) + (delta.nv ?? 0),
      ...(cur.hd !== undefined || delta.hd ? { hd: (cur.hd ?? 0) + (delta.hd ?? 0) } : {}),
      ...(cur.nc !== undefined || delta.nc ? { nc: (cur.nc ?? 0) + (delta.nc ?? 0) } : {}),
      ...(cur.nf !== undefined || delta.nf ? { nf: (cur.nf ?? 0) + (delta.nf ?? 0) } : {}),
      ...(cur.nx !== undefined || delta.nx ? { nx: (cur.nx ?? 0) + (delta.nx ?? 0) } : {})
    }
    return { ...state.daily, [day]: { ...(state.daily[day] ?? {}), [dev]: upd } }
  }

  const pushToast = (t: Omit<Toast, 'id'>) => set((s) => ({ toasts: [...s.toasts, { ...t, id: toastId++ }].slice(-4) }))

  /** Vérifie et débloque les trophées ; renvoie l'XP bonus éventuel. */
  const checkAchievements = (perfect = false): void => {
    const { state, items } = get()
    const now = Date.now()
    const level = levelFromXp(totalXp(state)).level
    const st = streaks(state, now)
    const prog = computeProgress(state, items)
    const stats = buildStats(
      {
        reviews: totalReviews(state),
        level,
        xp: totalXp(state),
        streak: st.current,
        bestStreak: st.best,
        perfectSessions: perfect ? 1 : 0,
        hour: new Date(now).getHours(),
        now,
        ...examStats(state.ach),
        village: villageStats(state, items, now),
        shiny: shinyCount(state.ach),
        decorations: earnedDecorations(state.ach).length,
        goldKanji: goldCount(scrollKanji(state, items)),
        traced: tracedPerfect(state.ach),
        conjugated: conjugatedTotal(state.ach)
      },
      prog,
      rewardStats(state, now)
    )
    grant(newlyUnlocked(state, stats))
  }

  /** Donne des trophées : date, XP, toasts et confettis. */
  const grant = (unlocked: Achievement[]) => {
    if (!unlocked.length) return
    const { state, device } = get()
    const now = Date.now()
    const before = levelFromXp(totalXp(state)).level
    const ach = { ...state.ach }
    unlocked.forEach((a) => (ach[a.id] = now))
    // XP selon le rang du trophée (bronze 20 · argent 40 · or 80 · platine 150)
    const bonus = unlocked.reduce((n, a) => n + TIERS[a.tier].xp, 0)
    const daily = addToDay({ ...state, ach }, device, today(), { xp: bonus })
    commit({ ach, daily })
    // les plus prestigieux d'abord (seuls les 4 derniers toasts restent affichés)
    const order: Achievement['tier'][] = ['bronze', 'silver', 'gold', 'platinum']
    const shown = [...unlocked].sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier))
    if (shown.length > 4) pushToast({ kind: 'ach', title: `${shown.length} trophées débloqués !`, text: `+${bonus} XP · retrouve-les dans Progrès`, emoji: '🏆' })
    shown.slice(-3).forEach((a) =>
      pushToast({ kind: 'ach', title: `${a.secret ? 'Trophée secret' : 'Trophée'} ${TIERS[a.tier].label.toLowerCase()} ${TIERS[a.tier].medal}`, text: `${a.name} — ${a.desc} · +${TIERS[a.tier].xp} XP`, emoji: a.emoji })
    )
    set((s) => ({ confettiTick: s.confettiTick + 1 }))
    const after = levelFromXp(totalXp(get().state)).level
    if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
  }

  /** Défis du jour : crédite l'XP des défis tout juste réussis (une seule fois par défi et par jour). */
  const checkChallenges = (): void => {
    const { state, device } = get()
    const now = Date.now()
    const day = today()
    const list = challengeProgress(state, day)
    const fresh = list.filter((c) => c.done && !c.claimed)
    if (!fresh.length) return
    const before = levelFromXp(totalXp(state)).level
    const ach = { ...state.ach }
    let xp = 0
    fresh.forEach((c) => {
      ach[`q:${day}:${c.id}`] = now
      xp += c.xp
    })
    const allDone = list.every((c) => c.done) && !ach[`q:${day}:all`]
    if (allDone) {
      ach[`q:${day}:all`] = now
      xp += ALL_CHALLENGES_BONUS
    }
    commit({ ach, daily: addToDay({ ...state, ach }, device, day, { xp }) })
    fresh.forEach((c) => pushToast({ kind: 'goal', title: 'Défi du jour réussi !', text: `${c.label} · +${c.xp} XP`, emoji: c.emoji }))
    if (allDone) pushToast({ kind: 'goal', title: 'Les 3 défis du jour ✓', text: `Journée parfaite · +${ALL_CHALLENGES_BONUS} XP bonus`, emoji: '🌈' })
    set((s) => ({ confettiTick: s.confettiTick + 1 }))
    const after = levelFromXp(totalXp(get().state)).level
    if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
  }

  /** v1.12 — fête de saison : 12 mots sur 15 retenus pendant la fête → sa décoration dans le village (+100 XP). */
  const checkFestival = (): void => {
    const { state, device } = get()
    const now = Date.now()
    const f = activeFestival(new Date(now))
    if (!f) return
    const key = festivalKey(f.id, festivalYear(f, new Date(now)))
    if (state.ach[key] || !festivalProgress(state, f.id).done) return
    const ach = { ...state.ach, [key]: now }
    commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp: FESTIVAL_XP }) })
    pushToast({ kind: 'ach', title: `${f.jp} · fête réussie !`, text: `${f.reward} dans ton village · +${FESTIVAL_XP} XP`, emoji: '🎆' })
    set((s) => ({ confettiTick: s.confettiTick + 1 }))
  }

  /** Après chaque action qui rapporte : défis du jour, fête de saison, puis trophées. */
  const afterAction = (perfect = false) => {
    checkChallenges()
    checkFestival()
    checkAchievements(perfect)
  }

  /** Enregistre les paliers de combo franchis (clés « cb: », synchronisées). */
  const recordCombo = (before: number, after: number) => {
    const steps = comboStepsReached(before, after)
    if (!steps.length) return
    const { state } = get()
    const now = Date.now()
    const ach = { ...state.ach }
    let changed = false
    steps.forEach((n) => {
      const k = comboKey(today(), n)
      if (!ach[k]) {
        ach[k] = now
        changed = true
      }
    })
    if (changed) commit({ ach })
  }

  const pickNext = (s: Session, now: number): Session => {
    const dueIdx = s.learn.findIndex((l) => l.due <= now)
    let id: string | null = null
    let learn = s.learn
    let queue = s.queue
    if (dueIdx >= 0) {
      id = s.learn[dueIdx].id
      learn = s.learn.filter((_, i) => i !== dueIdx)
    } else if (s.queue.length) {
      id = s.queue[0]
      queue = s.queue.slice(1)
    } else if (s.learn.length) {
      // « learn ahead » : plus rien d'autre à montrer, on reprend la carte en attente
      const sorted = [...s.learn].sort((a, b) => a.due - b.due)
      id = sorted[0].id
      learn = sorted.slice(1)
    }
    // fin de manche : petite pause avant la suivante (les cartes ratées de la manche sont déjà revues, cf. « learn ahead »)
    if (!id && (s.later.length || s.loop)) return { ...s, queue, learn, current: null, revealed: false, pause: true }
    if (!id) return { ...s, current: null, finished: true }
    return { ...s, queue, learn, current: id, revealed: false, shownAt: now }
  }

  const finishSession = () => {
    const { session, state, device } = get()
    if (!session) return
    const perfect = session.answered >= 10 && session.forgot === 0 && !session.hard
    if (session.answered >= 5) {
      const before = levelFromXp(totalXp(state)).level
      const daily = addToDay(state, device, today(), { xp: XP_SESSION })
      commit({ daily })
      set({ session: { ...session, xp: session.xp + XP_SESSION, finished: true } })
      const after = levelFromXp(totalXp(get().state)).level
      if (after > before) {
        pushToast({ kind: 'level', title: `Niveau ${after} !`, text: 'Bravo, ta progression continue.', emoji: '🎉' })
      }
    }
    afterAction(perfect)
    if (session.answered >= 5) set((s) => ({ confettiTick: s.confettiTick + 1 }))
  }

  return {
    ready: false,
    state: emptyState(),
    items: initial.items,
    byId: initial.byId,
    device: 'dev',
    session: null,
    loop: false,
    setLoop: (on) => set({ loop: on }),
    kaiwa: false,
    setKaiwa: (on) => set({ kaiwa: on }),
    awardSora: (ids) => grant(ACHIEVEMENTS.filter((a) => a.family === 'sora' && ids.includes(a.id) && !get().state.ach[a.id])),
    toasts: [],
    confettiTick: 0,
    sync: { status: 'off' },

    init: () => {
      snapshotBeforeUpdate()
      const st0 = applyCatchUp(loadState(), Date.now()).state
      const cat = buildCatalog(st0.custom)
      // v1.16 : repère des livres de la chambre (points au premier lancement)
      const st = withJapaneseBase(withMoreNew(withUnlimitedReviews(withRoomBase(st0, roomPoints(computeProgress(st0, cat.items))), Date.now()), Date.now()))
      set({ state: st, items: cat.items, byId: cat.byId, device: deviceId(), ready: true })
    },

    setSync: (s) => set({ sync: s }),

    applyRemote: (remote) => {
      const merged0 = applyCatchUp(mergeStates(get().state, remote), Date.now()).state
      const cat = buildCatalog(merged0.custom)
      const merged = withJapaneseBase(withMoreNew(withUnlimitedReviews(withRoomBase(merged0, roomPoints(computeProgress(merged0, cat.items))), Date.now()), Date.now()))
      set({ state: merged, items: cat.items, byId: cat.byId })
    },

    updateSettings: (patch) => commit({ settings: { ...get().state.settings, ...patch, _t: Date.now() } }),

    addImmersion: (min, at = Date.now()) => commit({ ach: addImmersion(get().state.ach, min, at) }),
    removeJpTime: (t) => commit({ ach: removeJapaneseTime(get().state.ach, t) }),

    /** Astuce personnelle sur une carte déjà vue : voyage avec la carte (même format de sauvegarde). */
    setMemo: (cardKey, text) => {
      const st = get().state
      // carte encore jamais notée : on la crée (elle reste « nouvelle ») pour que l'astuce soit gardée
      const c = st.cards[cardKey] ?? newCard(Date.now())
      const m = text.trim().slice(0, 240)
      if ((c.m ?? '') === m) return
      const next: CardState = { ...c, t: Date.now() }
      if (m) next.m = m
      else delete next.m
      commit({ cards: { ...st.cards, [cardKey]: next } })
    },

    addCustom: (c) => {
      const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
      const card: CustomCard = { id, jp: c.jp.trim(), kana: c.kana.trim(), fr: c.fr.trim(), note: c.note?.trim(), t: Date.now() }
      commit({ custom: { ...get().state.custom, [id]: card } })
      checkAchievements()
      return id
    },

    editCustom: (id, c) => {
      const cur = get().state.custom[id]
      if (!cur) return
      commit({ custom: { ...get().state.custom, [id]: { ...cur, ...c, t: Date.now() } } })
    },

    deleteCustom: (id) => {
      const cur = get().state.custom[id]
      if (!cur) return
      commit({ custom: { ...get().state.custom, [id]: { ...cur, del: true, t: Date.now() } } })
    },

    startSession: (f = ALL, extra = 0, opts) => {
      const { state, items } = get()
      const now = Date.now()
      const practice = (f.scope ?? 'normal') === 'practice'
      let queue: string[]
      let warm: string[] = []
      if (practice) {
        queue = buildPractice(state, items, f, extra)
      } else if (f.exo) {
        // v1.43 : mode Exercice, un premier tour ; les suivants sont choisis au fur et à mesure (continueRound)
        queue = exerciseRound(state, items, now, f.exo, [], f.sit)
      } else {
        const q = buildQueue(state, items, f, now, extra)
        // phrases d'échauffement : en tête de séance, retirées du reste de la file pour ne pas les voir deux fois
        // v1.19 : plus d'échauffement en début de séance
        if (WARMUP && opts?.warm && !f.free) {
          warm = pickWarmup(state, items, opts.warm, now)
          const w = new Set(warm)
          q.learning = q.learning.filter((k) => !w.has(k))
          q.review = q.review.filter((k) => !w.has(k))
          q.fresh = q.fresh.filter((k) => !w.has(k))
          q.freshNat = q.freshNat.filter((k) => !w.has(k))
        }
        queue = [...warm, ...interleave(q, get().state.settings.newEvery ?? 3)]
        if (f.free && f.limit != null) queue = queue.slice(0, f.limit + extra)
        if (f.cap != null) queue = queue.slice(0, f.cap)
      }
      const total = queue.length
      // v1.35 : les nouveaux mots arrivent par lots de 5
      const split = f.exo ? { first: queue, later: [], rounds: 1 } : splitRounds(queue, f.scope === 'new' ? NEW_ROUND : state.settings.chunk ?? 10)
      const s: Session = {
        filter: f,
        extra,
        queue: split.first,
        later: split.later,
        round: 1,
        rounds: split.rounds,
        ...(f.exo && queue.length ? { loop: queue } : {}),
        pause: false,
        roundFrom: { answered: 0, forgot: 0, missed: 0, hard: 0, keys: 0, known: knownSnap(state, items) },
        learn: [],
        current: null,
        revealed: false,
        total,
        done: 0,
        answered: 0,
        forgot: 0,
        hard: 0,
        xp: 0,
        start: now,
        shownAt: now,
        undo: null,
        finished: false,
        newSeen: 0,
        practice,
        warm,
        typeTr: !!opts?.typeTr,
        missed: [],
        seen: [],
        combo: 0,
        bestCombo: 0
      }
      set({ session: pickNext(s, now) })
    },

    continueRound: () => {
      const s = get().session
      if (!s || !s.pause) return
      const now = Date.now()
      // v1.43 : tour suivant du mode Exercice (la barre repart de zéro à chaque tour)
      const next = s.loop ? exerciseRound(get().state, get().items, now, s.filter.exo, s.loop, s.filter.sit) : null
      const left = Math.max(1, s.rounds - s.round)
      const size = Math.ceil(s.later.length / left)
      const ns: Session = {
        ...s,
        queue: next ?? [...s.queue, ...s.later.slice(0, size)],
        later: s.later.slice(size),
        ...(next ? { loop: next, total: next.length, done: 0 } : {}),
        round: s.round + 1,
        pause: false,
        roundFrom: { answered: s.answered, forgot: s.forgot, missed: s.missed.length, hard: s.hard ?? 0, keys: (s.answeredKeys ?? []).length, known: knownSnap(get().state, get().items) },
        undo: null
      }
      set({ session: pickNext(ns, now) })
    },

    stopRounds: () => {
      const s = get().session
      if (!s || !s.pause) return
      set({ session: { ...s, pause: false, current: null, finished: true } })
      finishSession()
    },

    reveal: () => {
      const s = get().session
      if (s && !s.revealed) set({ session: { ...s, revealed: true } })
    },

    rate: (r) => {
      const { session: s, state, device } = get()
      if (!s || !s.current) return
      const now = Date.now()
      const dn = dayNumber(now)
      const day = dayKey(dn)
      const key = s.current

      const prevCard = state.cards[key]
      const card = prevCard ?? newCard(now)
      const wasNew = card.s === 'new' && !s.practice // en entraînement, une carte jamais vue n'est pas « découverte »
      const { dir, itemId } = parseCardId(key)
      const natural = isNaturalId(itemId)
      // entraînement : un raté compte comme une vraie révision, une réussite ne repousse pas la date de révision
      const ret = state.settings.retention ?? 0.9
      // v1.20 : une carte déjà répondue dans cette séance et déjà « retenue » (Hésitant) se révise sans toucher au planning ;
      // seul un raté le modifie. Le planning a été fixé à sa première réponse.
      // v1.43 : pareil pour une phrase revue en boucle avant sa date (mode Exercice)
      const early = !!s.filter.exo && card.s === 'review' && !isDue(card, now, dn)
      const repeat = early || (!s.practice && (s.answeredKeys ?? []).includes(key) && card.s === 'review')
      const out = s.practice || repeat ? answerPractice(card, r, now, dn, ret) : answer(card, r, now, dn, ret)

      const beforeLevel = levelFromXp(totalXp(state)).level
      const goalBefore = dayTotal(state, day).n >= state.settings.goal
      // v1.11 — combo : « Bien » +1, « Facile » +2, « Hésitant » et « Difficile » le mettent en pause, « Oublié » le remet à zéro
      const prevCombo = s.combo ?? 0
      const combo = comboAfter(prevCombo, r)
      // v1.11 — cartes shiny : ×5 (chanceuse ou mot récupéré), ×2 pour une carte déjà dans la collection
      const shinyKind: ShinyKind = shinyBefore(state.ach, key, day, card.s === 'new')
      const shiny = shinyOutcome(shinyKind, out.card, r, !!state.ach[shinyKey(key)])
      // v1.34 : points en plus en mode Exercice (blocs ×1,5, écrire ×2)
      const exoMult = s.filter.exo ? EXO_XP[s.filter.exo] : 1
      const xp = Math.round((XP_BY_RATING[r] * shiny.mult + (wasNew ? XP_NEW : 0)) * exoMult) + (r >= 4 ? cardComboBonus(combo) : 0)
      const sec = Math.min(60, Math.round((now - s.shownAt) / 1000))
      const prevDay = state.daily[day]?.[device]
      const daily = addToDay(state, device, day, {
        n: 1,
        ok: r >= 3 ? 1 : 0,
        hd: r === 2 ? 1 : 0, // « Difficile » : demi-raté, compté à part (35 %)
        nw: wasNew && dir === 'r' && !natural ? 1 : 0,
        np: wasNew && dir === 'p' ? 1 : 0,
        nc: wasNew && dir === 'c' ? 1 : 0, // v1.13 : cartes à trous (quota à part)
        nf: wasNew && dir === 'f' ? 1 : 0, // v1.14 : cartes de forme (quota à part)
        nv: wasNew && natural ? 1 : 0, // phrases naturelles : comptées à part (elles ne prennent pas la place des mots du jour)
        nx: wasNew && s.filter.exo ? 1 : 0,
        rv: card.s === 'review' && !s.practice && !early ? 1 : 0, // compte pour le quota de révisions du jour
        xp,
        sec
      })
      // v1.52 : pour le bilan, le jour où une carte est découverte, et celui où elle est retenue pour la première fois
      const noted = dir === 'r' && !(card.s === 'new' && s.practice)
        ? [...(wasNew ? [NEW_PREFIX + itemId] : []), ...(!isKnown(card) && isKnown(out.card) ? [KEPT_PREFIX + itemId] : [])].filter((k) => !state.ach[k])
        : []
      commit({
        cards: card.s === 'new' && s.practice ? state.cards : { ...state.cards, [key]: out.card },
        daily,
        ...(shiny.joins || noted.length ? { ach: { ...state.ach, ...(shiny.joins ? { [shinyKey(key)]: now } : {}), ...Object.fromEntries(noted.map((k) => [k, now])) } } : {})
      })
      if (shiny.joins)
        pushToast({
          kind: 'ach',
          title: shiny.recovered ? 'Mot récupéré : carte shiny !' : 'Carte shiny !',
          text: `${shiny.recovered ? 'Raté souvent, réussi 3 fois d\'affilée' : 'Une chance sur 80'} · ×${shiny.mult} XP · rangée dans ta collection`,
          emoji: '✨'
        })

      // file de la séance
      let learn = s.learn
      let queue = s.queue
      let doneInc = 0
      let requeued = false
      if (s.practice) {
        requeued = r <= 2 // Oublié / Difficile : la carte revient en fin de séance
        if (requeued) queue = [...s.queue, key]
        else doneInc = 1
      } else if (r <= 3) {
        // v1.20 : pas encore « Bien » → la carte revient dans cette manche, jusqu'à ce que tu la connaisses
        requeued = true
        queue = [...s.queue, key]
        learn = s.learn.filter((l) => l.id !== key)
      } else if (out.nextMinutes !== undefined) learn = [...s.learn, { id: key, due: now + out.nextMinutes * 60_000 }]
      else doneInc = 1
      const newMissed = r <= 2 && !s.missed.includes(key) // Difficile compte aussi comme un raté
      const newSeen = itemId.startsWith('w') && !s.seen.includes(itemId)
      let ns: Session = {
        ...s,
        learn,
        queue,
        done: s.done + doneInc,
        answered: s.answered + 1,
        forgot: s.forgot + (r === 1 ? 1 : 0),
        hard: (s.hard ?? 0) + (r === 2 ? 1 : 0),
        xp: s.xp + xp,
        newSeen: s.newSeen + (wasNew ? 1 : 0),
        missed: newMissed ? [...s.missed, key] : s.missed,
        answeredKeys: (s.answeredKeys ?? []).includes(key) ? s.answeredKeys : [...(s.answeredKeys ?? []), key],
        seen: newSeen ? [...s.seen, itemId] : s.seen,
        combo,
        bestCombo: Math.max(s.bestCombo ?? 0, combo),
        undo: { cardKey: key, prevCard, prevDay, xp, wasNew, forgot: r === 1, hard: r === 2, shownAt: s.shownAt, practice: s.practice, requeued, newMissed, newSeen, prevCombo, prevBestCombo: s.bestCombo ?? 0, shinyJoined: shiny.joins, noted }
      }
      ns = pickNext(ns, now)
      set({ session: ns })
      recordCombo(prevCombo, combo)

      // objectif quotidien atteint ?
      const after = get().state
      const goalNow = dayTotal(after, day).n >= after.settings.goal
      if (!goalBefore && goalNow && !after.ach[`g:${day}`]) {
        const daily2 = addToDay({ ...after }, device, day, { xp: XP_GOAL })
        commit({ daily: daily2, ach: { ...after.ach, [`g:${day}`]: now } })
        set((st) => (st.session ? { session: { ...st.session, xp: st.session.xp + XP_GOAL } } : {}))
        const st = streaks(get().state, now)
        pushToast({
          kind: 'goal',
          title: 'Objectif du jour atteint !',
          text: st.current > 1 ? `Série de ${st.current} jours 🔥` : 'Ta série démarre 🔥',
          emoji: '🎯'
        })
        set((x) => ({ confettiTick: x.confettiTick + 1 }))
      }
      const afterLevel = levelFromXp(totalXp(get().state)).level
      if (afterLevel > beforeLevel) {
        pushToast({ kind: 'level', title: `Niveau ${afterLevel} !`, text: levelLabel(afterLevel), emoji: '🎉' })
        set((x) => ({ confettiTick: x.confettiTick + 1 }))
      }
      if (get().session?.finished) finishSession()
      else afterAction()
    },

    markKnown: () => {
      const { session: s, state } = get()
      if (!s || !s.current || s.practice) return
      const now = Date.now()
      const dn = dayNumber(now)
      const c = { ...newCard(now), s: 'review' as const, i: 14, d: dn + 14, r: 1 }
      commit({ cards: { ...state.cards, [s.current]: c } })
      let ns: Session = { ...s, done: s.done + 1, undo: null }
      ns = pickNext(ns, now)
      set({ session: ns })
      if (ns.finished) finishSession()
    },

    undo: () => {
      const { session: s, state, device } = get()
      if (!s || !s.undo) return
      const u = s.undo
      const now = Date.now()
      const day = dayKey(dayNumber(now))
      const cards = { ...state.cards }
      if (u.prevCard) cards[u.cardKey] = u.prevCard
      else delete cards[u.cardKey]
      const daily = { ...state.daily }
      if (u.prevDay) daily[day] = { ...(daily[day] ?? {}), [device]: u.prevDay }
      else if (daily[day]) {
        const d = { ...daily[day] }
        delete d[device]
        daily[day] = d
      }
      let ach = state.ach
      if (u.shinyJoined || u.noted?.length) {
        ach = { ...state.ach }
        if (u.shinyJoined) delete ach[shinyKey(u.cardKey)]
        for (const k of u.noted ?? []) delete ach[k]
      }
      commit({ cards, daily, ach })
      const missed = u.newMissed ? s.missed.filter((k) => k !== u.cardKey) : s.missed
      const seen = u.newSeen ? s.seen.filter((k) => k !== parseCardId(u.cardKey).itemId) : s.seen
      if (u.practice) {
        // entraînement : on remet la carte à l'écran (et on retire sa copie de fin de file si elle y a été remise)
        let queue = s.current ? [s.current, ...s.queue] : s.queue
        if (u.requeued) {
          const idx = queue.lastIndexOf(u.cardKey)
          if (idx >= 0) queue = queue.filter((_, i) => i !== idx)
        }
        set({
          session: {
            ...s,
            queue,
            current: u.cardKey,
            revealed: false,
            finished: false,
            pause: false,
            answered: Math.max(0, s.answered - 1),
            forgot: Math.max(0, s.forgot - (u.forgot ? 1 : 0)),
            hard: Math.max(0, (s.hard ?? 0) - (u.hard ? 1 : 0)),
            xp: Math.max(0, s.xp - u.xp),
            newSeen: Math.max(0, s.newSeen - (u.wasNew ? 1 : 0)),
            done: Math.max(0, s.done - (u.requeued ? 0 : 1)),
            missed,
            seen,
            combo: u.prevCombo ?? 0,
            bestCombo: u.prevBestCombo ?? s.bestCombo,
            undo: null,
            shownAt: now
          }
        })
        return
      }
      // remet la carte actuelle en tête de file et la carte annulée à l'écran
      let queue = s.current ? [s.current, ...s.queue] : s.queue
      if (u.requeued) {
        // v1.20 : retire la copie remise en fin de manche
        const idx = queue.lastIndexOf(u.cardKey)
        if (idx >= 0) queue = queue.filter((_, i) => i !== idx)
      }
      const learn = s.learn.filter((l) => l.id !== u.cardKey)
      set({
        session: {
          ...s,
          queue,
          learn,
          current: u.cardKey,
          revealed: false,
          finished: false,
          pause: false,
          answered: Math.max(0, s.answered - 1),
          forgot: Math.max(0, s.forgot - (u.forgot ? 1 : 0)),
            hard: Math.max(0, (s.hard ?? 0) - (u.hard ? 1 : 0)),
          xp: Math.max(0, s.xp - u.xp),
          newSeen: Math.max(0, s.newSeen - (u.wasNew ? 1 : 0)),
          done: Math.max(0, s.done - (u.requeued || s.learn.some((l) => l.id === u.cardKey) ? 0 : 1)),
          missed,
          seen,
          combo: u.prevCombo ?? 0,
          bestCombo: u.prevBestCombo ?? s.bestCombo,
          undo: null,
          shownAt: now
        }
      })
    },

    endSession: () => set({ session: null }),

    /** Enregistre un examen terminé (clé « x:… » dans `ach`) + XP bonus + trophées. Renvoie l'XP gagné. */
    recordExam: (r) => {
      const { state, device } = get()
      const now = Date.now()
      const pct = r.total ? r.ok / r.total : 0
      const xp = Math.round(15 + 35 * pct)
      const before = levelFromXp(totalXp(state)).level
      const ach = { ...state.ach, [examKey({ ...r, t: now })]: now }
      commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp }) })
      const after = levelFromXp(totalXp(get().state)).level
      if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
      if (pct >= 0.7) set((x) => ({ confettiTick: x.confettiTick + 1 }))
      afterAction()
      return xp
    },

    /** Exercice d'écoute terminé : XP (réponses + combo + bonus 10/10), sans effet sur le planning des cartes. Historique dans `ach` (clé « l:… »). */
    recordListen: (r) => {
      const { state, device } = get()
      const now = Date.now()
      const reward = listenReward(r.mode, r.results)
      const before = levelFromXp(totalXp(state)).level
      const ach = { ...state.ach, [listenKey(r.mode, reward.ok, reward.total, now)]: now }
      commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp: reward.total_xp }) })
      recordCombo(0, reward.bestCombo)
      const after = levelFromXp(totalXp(get().state)).level
      if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
      if (reward.total && reward.ok / reward.total >= 0.8) set((x) => ({ confettiTick: x.confettiTick + 1 }))
      afterAction()
      return reward
    },

    recordOral: (r) => {
      const { state, device } = get()
      const now = Date.now()
      const reward = oralReward(r.mode, r.results)
      const before = levelFromXp(totalXp(state)).level
      const ach = { ...state.ach, [oralKey(r.mode, reward.ok, reward.total, now)]: now }
      // le temps passé à parler compte dans le temps de pratique (plafonné à 20 min par exercice)
      const sec = Math.max(0, Math.min(1200, Math.round(r.sec ?? 0)))
      commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp: reward.total_xp, sec }) })
      recordCombo(0, reward.bestCombo)
      const after = levelFromXp(totalXp(get().state)).level
      if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
      if (reward.total && reward.ok / reward.total >= 0.8) set((x) => ({ confettiTick: x.confettiTick + 1 }))
      afterAction()
      return reward
    },

    recordConj: (r) => {
      const { state, device } = get()
      const now = Date.now()
      const reward = conjReward(r.results)
      if (!reward.total) return reward
      const before = levelFromXp(totalXp(state)).level
      const ach = { ...state.ach, [conjKey(reward.ok, reward.total, now)]: now }
      const sec = Math.max(0, Math.min(1200, Math.round(r.sec ?? 0)))
      commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp: reward.total_xp, sec }) })
      recordCombo(0, reward.bestCombo)
      const after = levelFromXp(totalXp(get().state)).level
      if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
      if (reward.ok / reward.total >= 0.8) set((x) => ({ confettiTick: x.confettiTick + 1 }))
      afterAction()
      return reward
    },

    noteKnown: (known) => {
      const { state } = get()
      const k = kwKey(dayNumber(Date.now()))
      if (state.ach[k] !== undefined || !Number.isFinite(known)) return
      commit({ ach: { ...state.ach, [k]: Math.max(0, Math.round(known)) } })
      afterAction()
    },

    addListenTime: (sec0) => {
      const sec = Math.max(0, Math.min(600, Math.round(sec0)))
      if (!sec) return
      const { state, device } = get()
      commit({ daily: addToDay(state, device, today(), { sec }) })
      afterAction()
    },

    recordTill: (answers, sec0) => get().recordGame(tillEntries(answers, Date.now()), TILL_XP * answers.filter((a) => a.ok).length, sec0),

    recordGame: (entries, xp, sec0) => {
      if (!Object.keys(entries).length) return
      const { state, device } = get()
      const ach = { ...state.ach, ...entries }
      const sec = Math.max(0, Math.min(900, Math.round(sec0)))
      commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp, sec }) })
      afterAction()
    },

    recordTrace: (r) => {
      const { state, device } = get()
      if (!r.mistakes.length) return 0
      const now = Date.now()
      const rw = traceReward(r.mistakes)
      const ach = { ...state.ach, [traceKey(rw.perfect, rw.total, now)]: now }
      const sec = Math.max(0, Math.min(1200, Math.round(r.sec ?? 0)))
      commit({ ach, daily: addToDay({ ...state, ach }, device, today(), { xp: rw.xp, sec }) })
      afterAction()
      return rw.xp
    },

    understandVillager: (lineId) => {
      const { state, device } = get()
      const now = Date.now()
      const day = today()
      const key = villagerKey(day, lineId)
      if (state.ach[key]) return 0
      const xp = villagerCount(state.ach, day) < VILLAGER_PER_DAY ? VILLAGER_XP : 0
      const ach = { ...state.ach, [key]: now }
      commit({ ach, ...(xp ? { daily: addToDay({ ...state, ach }, device, day, { xp }) } : {}) })
      afterAction()
      return xp
    },

    rateSentence: (itemId, ok) => {
      const { state, device } = get()
      const now = Date.now()
      const dn = dayNumber(now)
      const key = `${itemId}:r`
      const card = state.cards[key] ?? newCard(now)
      const wasNew = card.s === 'new'
      const r: Rating = ok ? 4 : 1
      const out = answer(card, r, now, dn, state.settings.retention ?? 0.9)
      const xp = XP_BY_RATING[r] + (wasNew ? XP_NEW : 0)
      const before = levelFromXp(totalXp(state)).level
      const daily = addToDay(state, device, today(), { n: 1, ok: ok ? 1 : 0, nv: wasNew ? 1 : 0, xp })
      commit({ cards: { ...state.cards, [key]: out.card }, daily })
      const after = levelFromXp(totalXp(get().state)).level
      if (after > before) pushToast({ kind: 'level', title: `Niveau ${after} !`, text: levelLabel(after), emoji: '🎉' })
      afterAction()
    },

    restoreSnapshot: (json) => {
      try {
        const snap = sanitize(JSON.parse(json))
        const cur = get().state
        const now = Date.now()
        const cards: Record<string, CardState> = {}
        for (const key of new Set([...Object.keys(cur.cards), ...Object.keys(snap.cards)])) {
          const old = snap.cards[key]
          // une carte apprise après la copie redevient « nouvelle » ; les autres reprennent l'état de la copie
          cards[key] = old ? { ...old, t: now } : { ...newCard(now), t: now }
        }
        const custom: AppState['custom'] = {}
        for (const id of new Set([...Object.keys(cur.custom), ...Object.keys(snap.custom)])) {
          const old = snap.custom[id]
          custom[id] = old ? { ...old, t: now } : { ...cur.custom[id], del: true, t: now }
        }
        const ach = { ...cur.ach, ...snap.ach }
        commit({ cards, custom, ach })
        return true
      } catch {
        return false
      }
    },

    exportJson: () => JSON.stringify(get().state),

    importJson: (json) => {
      try {
        const incoming = sanitize(JSON.parse(json))
        const merged = mergeStates(get().state, incoming)
        const cat = buildCatalog(merged.custom)
        set({ state: merged, items: cat.items, byId: cat.byId })
        return true
      } catch {
        return false
      }
    },

    resetAll: () => {
      const fresh = { ...emptyState(), settings: { ...DEFAULT_SETTINGS, _t: Date.now() } }
      const cat = buildCatalog({})
      set({ state: fresh, items: cat.items, byId: cat.byId, session: null })
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    refreshRewards: () => {
      if (get().ready) afterAction()
    }
  }
})

export function levelLabel(level: number): string {
  return level >= 30 ? 'Maître des mots' : level >= 12 ? 'Voyageur confirmé' : 'Tu avances bien'
}

// Sauvegarde locale automatique (anti-rebond)
let saveTimer: ReturnType<typeof setTimeout> | undefined
useStore.subscribe((s, prev) => {
  if (!s.ready || s.state === prev.state) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => safeSet(LS_KEY, JSON.stringify(useStore.getState().state)), 300)
})

// Sécurité : sauvegarde immédiate quand l'app passe en arrière-plan
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const s = useStore.getState()
      if (s.ready) safeSet(LS_KEY, JSON.stringify(s.state))
    }
  })
}

export { ACHIEVEMENTS }
