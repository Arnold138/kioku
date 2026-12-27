// v1.50.2 — Kioku 会話 : chaque séance reste ce qu'elle est.
// Avant, tout ce qui n'était pas la discussion libre s'ouvrait par « joue ton rôle » : au jeu, sans rôle à jouer,
// Sora faisait le serveur et parlait de thé. Ici, chaque séance a sa propre ouverture, son déroulé concret
// (l'objet à deviner, le sujet du débat… sont tirés par l'app, pas par l'IA) et un rappel redonné pendant l'appel.
import type { Jlpt } from './level'
import type { ErrStat } from './memory'
import { castOf, placeOf } from './places'
import type { Rep, Scene } from './scenes'
import { topicHow, topicStart, topicStay } from './topics'

export interface Activity {
  /** consigne qui lance la séance */
  start: string
  /** ce qu'est la séance, en une ou deux phrases : à la fin du prompt, puis redit pendant l'appel */
  stay: string
  /** le déroulé (vide pour les scènes de voyage, qui ont le leur) */
  how: string
  /** exemples de répliques, à la place de ceux de la discussion (les modèles recopient les exemples) */
  good?: string
  /** v1.53 : le jeu tiré au sort, pour suivre la manche pendant l'appel */
  game?: Game
}

export interface Game { object: Riddle; spot: Riddle }

/** À deviner : le mot, puis 3 indices du plus large au plus précis, tous assez courts pour le N5. */
export type Riddle = [answer: string, clue1: string, clue2: string, clue3: string]

export const OBJECTS: Riddle[] = [
  ['りんご', 'たべものです。', 'あかいです。', 'くだものです。'],
  ['ねこ', 'どうぶつです。', 'ちいさいです。', '「にゃー」と いいます。'],
  ['かさ', 'たべものじゃないです。', 'そとで つかいます。', 'あめの ひに つかいます。'],
  ['でんしゃ', 'おおきいです。', 'えきに あります。', 'ひとが のります。'],
  ['とけい', 'いえに あります。', 'まいにち みます。', 'じかんが わかります。'],
  ['コーヒー', 'のみものです。', 'くろいです。', 'あさ、よく のみます。'],
  ['ゆき', 'そとに あります。', 'しろいです。', 'ふゆに ふります。'],
  ['さかな', 'いきものです。', 'みずの なかに います。', 'すしに なります。'],
  ['くつ', 'まいにち つかいます。', 'ふたつ あります。', 'あしに はきます。'],
  ['ほん', 'かみです。', 'としょかんに あります。', 'よみます。'],
  ['たまご', 'たべものです。', 'しろいです。', 'とりから うまれます。'],
  ['じてんしゃ', 'のりものです。', 'そとで のります。', 'あしを つかいます。'],
  ['バナナ', 'たべものです。', 'きいろいです。', 'さるが すきです。'],
  ['いぬ', 'どうぶつです。', 'さんぽが すきです。', '「わんわん」と いいます。'],
  ['でんわ', 'ちいさいです。', 'まいにち つかいます。', '「もしもし」と いいます。'],
  ['おにぎり', 'たべものです。', 'コンビニに あります。', 'ごはんと のりです。'],
]

export const SPOTS: Riddle[] = [
  ['きょうと', 'ふるい まちです。', 'おてらが おおいです。', 'きよみずでらが あります。'],
  ['ふじさん', 'おおきいです。', 'うえが しろいです。', 'にほんで いちばん たかいです。'],
  ['おおさか', 'おおきい まちです。', 'たべものが ゆうめいです。', 'たこやきが あります。'],
  ['なら', 'ふるい まちです。', 'きょうとに ちかいです。', 'しかが たくさん います。'],
  ['はこね', 'やまに あります。', 'とうきょうに ちかいです。', 'おんせんが ゆうめいです。'],
  ['ほっかいどう', 'きたに あります。', 'とても さむいです。', 'ゆきまつりが あります。'],
  ['おきなわ', 'みなみに あります。', 'あたたかいです。', 'うみが きれいです。'],
  ['しぶや', 'とうきょうに あります。', 'ひとが おおいです。', 'ハチこうが います。'],
]

/** Sujets de débat : les deux camps, et 3 arguments simples pour chacun. */
export const DEBATES: Array<{ a: string; b: string; proA: string; proB: string }> = [
  { a: 'なつ', b: 'ふゆ', proA: 'うみが きれい / まつりが ある / よるが ながくない', proB: 'ゆきが きれい / おんせんが いい / なべが おいしい' },
  { a: 'いぬ', b: 'ねこ', proA: 'さんぽが たのしい / げんき / いっしょに あそぶ', proB: 'しずか / さんぽが いらない / かわいい' },
  { a: 'とうきょう', b: 'きょうと', proA: 'おもしろい みせが おおい / よるも にぎやか / でんしゃが べんり', proB: 'おてらが きれい / しずか / あるいて たのしい' },
  { a: 'ラーメン', b: 'すし', proA: 'やすい / あたたかい / はやい', proB: 'ヘルシー / きれい / さかなが おいしい' },
  { a: 'まち', b: 'いなか', proA: 'べんり / しごとが おおい / レストランが おおい', proB: 'しずか / そらが きれい / いえが ひろい' },
  { a: 'あさ', b: 'よる', proA: 'しずか / そらが きれい / げんき', proB: 'ゆっくり できる / えいがを みる / ともだちと あう' },
  { a: 'うみ', b: 'やま', proA: 'およぐ / さかなが おいしい / ひろい', proB: 'すずしい / けしきが いい / おんせんが ある' },
  { a: 'でんしゃ', b: 'くるま', proA: 'はやい / ねる ことが できる / やすい', proB: 'おんがくを きく / すきな じかんに いく / にもつが らく' },
]

/** Débuts d'histoire, avec 2 rebondissements prêts. */
export const STORIES: Array<{ genre: string; open: string; twists: [string, string] }> = [
  { genre: 'mystère', open: 'よる、えきに ねこが います。', twists: ['ねこが でんしゃに のります。', 'ねこは かぎを もって います。'] },
  { genre: 'comédie', open: 'さむらいが コンビニに います。', twists: ['さむらいは おかねが ありません。', 'てんいんも さむらいです！'] },
  { genre: 'aventure', open: 'おとこのこが やまに います。', twists: ['おおきい ドアが あります。', 'ドアの なかは うみです。'] },
  { genre: 'fantastique', open: 'きょうとに ちいさい おばけが います。', twists: ['おばけは さびしいです。', 'おばけは ラーメンが すきです。'] },
  { genre: 'comédie', open: 'いぬが レストランで はたらきます。', twists: ['おきゃくさんは ねこです。', 'いぬが りょうりを たべました！'] },
  { genre: 'mystère', open: 'ホテルに ふるい かばんが あります。', twists: ['かばんの なかで おとが します。', 'なかに てがみが あります。'] },
]

/** Pour chaque particule ou point fréquent : des questions qui obligent à l'employer. */
const ASK: Record<string, string> = {
  'に': '「なんじに おきますか？」「どこに いきますか？」「だれに あいますか？」',
  'で': '「どこで しごとを しますか？」「なにで いきますか？」「どこで たべますか？」',
  'を': '「なにを のみますか？」「やすみに なにを しますか？」「なにを みましたか？」',
  'が': '「なにが すきですか？」「へやに なにが ありますか？」「なにが いちばん おいしいですか？」',
  'は': '「しごとは どうですか？」「きょうは いそがしいですか？」「あさごはんは？」',
  'へ': '「しゅうまつ、どこへ いきますか？」「にほんの どこへ いきたいですか？」',
  'と': '「だれと いきますか？」「だれと たべましたか？」',
  'の': '「それは だれの ですか？」「なんの えいがですか？」「どこの ラーメンですか？」',
  'も': '「コーヒーも のみますか？」「あしたも しごとですか？」',
  'より': '「いぬと ねこ、どちらが すきですか？」「ひこうきと でんしゃ、どちらが はやいですか？」',
}
const askFor = (errs: ErrStat[]): string => {
  const hit = errs.flatMap((e) => e.point.split('/').filter((p) => ASK[p]).map((p) => `${p} → ${ASK[p]}`))
  return (hit.length ? [...new Set(hit)] : ['に', 'で', 'を'].map((p) => `${p} → ${ASK[p]}`)).join(' ; ')
}

const at = <T,>(list: T[], n: number): T => list[Math.abs(Math.floor(n) || 0) % list.length]

export interface ActivityCtx { rep: Rep; jlpt?: Jlpt; errors: ErrStat[]; seed: number }

export function activityOf(s: Scene, c: ActivityCtx): Activity | null {
  const n5 = (c.jlpt ?? 'N5') === 'N5'
  if (s.kind === 'voyage') {
    const p = placeOf(s.id)
    return {
      start: `(Début de la séance : « ${s.title} ». Ouvre la scène en jouant ton rôle${p ? ` : ${castOf(p, c.rep)}. Commence par le début du vrai déroulé` : ''}.)`,
      stay: `C'est la scène « ${s.title} », et seulement elle. Tu es ce personnage, dans ce lieu, jusqu'à la fin : chaque réplique fait avancer cette scène.`,
      how: '',
      good: n5 && p ? p.hear.map(([jp]) => `「${jp}」`).join('') : undefined,
    }
  }
  if (s.kind === 'sujet') return { start: topicStart(s, c.seed), stay: topicStay(s), how: topicHow(s) }
  const noRole = 'Tu es Sora, son ami : tu ne joues aucun personnage, il n\'y a ni client, ni restaurant, ni commande.'
  if (s.kind === 'jeux') {
    const game: Game = { object: at(OBJECTS, c.seed), spot: at(SPOTS, c.seed) }
    const [w, a1, a2, a3] = game.object
    const [l, b1, b2, b3] = game.spot
    return {
      game,
      start: `(Début de la séance de jeu. Annonce le jeu et donne tout de suite le premier indice : 「ゲームです！これは なんですか？」 puis 「${a1}」. Rien d'autre.)`,
      stay: `C'est un JEU de devinettes, pas une conversation. ${noRole} Chaque réplique est un indice, une réponse はい／いいえ, une question pour deviner, ou une réaction au jeu. Jamais de question sur sa journée, ses goûts, ses sorties ou la météo.`,
      good: `「ゲームです！${a1}」「はい、そうです！」「いいえ、ちがいます。」「ヒントです。${a2}」「せいかい！」「それは たべものですか？」`,
      how: `**Un vrai jeu en 3 manches.** ${noRole}

**Manche 1 · Qu'est-ce que c'est ?** L'objet secret est 「${w}」. Ne le dis jamais avant qu'il l'ait trouvé. Tu ouvres avec 「ゲームです！」 et le premier indice. Indices, un seul par réplique, dans cet ordre : 1) 「${a1}」 2) 「${a2}」 3) 「${a3}」
- Il pose une question (「たべものですか？」「おおきいですか？」) → tu réponds vrai, はい ou いいえ, avec un tout petit détail au plus, et tu le laisses continuer.
- Pendant qu'il devine, tu ne poses jamais de question à sa place en japonais : c'est lui qui doit parler.
- Il ne sait pas quoi demander → 「しつもん、どうぞ！」, puis l'indice suivant. Au besoin, souffle-lui une question possible en français (« Tu peux demander : 「おおきいですか？」 »).
- Il propose un mot faux → 「ちがいます！」 et l'indice suivant. Il dit 「${w}」 → 「せいかい！」, tu fêtes, et manche 2.
- Après les 3 indices et 2 essais ratés, donne la réponse en souriant, et passe à la suite.

**Manche 2 · Où est-ce ?** Un lieu du Japon : 「${l}」. Tu annonces 「つぎは、ばしょです！」. Indices : 1) 「${b1}」 2) 「${b2}」 3) 「${b3}」. Mêmes règles.

**Manche 3 · À lui.** 「つぎは アーノルドさん！」 Il pense à un objet, et **c'est toi qui devines** : une petite question à la fois (「たべものですか？」「おおきいですか？」), puis tu proposes un mot. Trompe-toi une ou deux fois pour le faire parler.

Compte les points à voix haute de temps en temps (「1たい0！」). ${n5 ? 'Tout tient en une phrase très courte.' : 'Tes indices peuvent être un peu plus riches, à son niveau, mais toujours un seul à la fois.'}`,
    }
  }
  if (s.kind === 'debat') {
    const d = at(DEBATES, c.seed)
    return {
      start: `(Début du débat. Pose tout de suite la question du débat : 「${d.a}と ${d.b}、どちらが すきですか？」. Rien d'autre.)`,
      stay: `C'est un DÉBAT amical sur un seul sujet : ${d.a} ou ${d.b}. ${noRole} Tu défends le camp opposé au sien, et chaque réplique est un argument, une objection ou une question sur ce sujet. Ne change jamais de sujet.`,
      good: n5 ? `「${d.a}と ${d.b}、どちらが すきですか？」「えー！わたしは ${d.b}が すきです。」「どうしてですか？」` : undefined,
      how: `**Un seul sujet : 「${d.a}」 contre 「${d.b}」.** ${noRole}
1. Tu poses la question, il choisit son camp. **Tu prends l'autre**, avec un étonnement joueur, et tu le gardes jusqu'à la fin.
2. Vous échangez des arguments, un seul par réplique. Les tiens si tu défends ${d.a} : ${d.proA}. Si tu défends ${d.b} : ${d.proB}. Réponds à ce qu'il vient de dire avant de donner le tien.
3. Fais-le ${n5 ? 'comparer avec より (« 「${A}は ${B}より…」 ») et te demander ce que tu préfères'.replace('${A}', d.a).replace('${B}', d.b) : 'justifier avec から ou ので, comparer avec より ou のほうが, et donner son avis avec と思う'}. S'il ne trouve pas d'argument, propose-lui un choix de deux mots.
4. À la fin, tu désignes le gagnant avec humour (「まけました！」 s'il a bien parlé).`,
    }
  }
  if (s.kind === 'histoire') {
    const h = at(STORIES, c.seed)
    return {
      start: `(Début de l'histoire à deux. Dis la première phrase : 「${h.open}」, puis passe-lui la main : 「つぎ、どうぞ！」. Rien d'autre.)`,
      stay: `Vous INVENTEZ UNE HISTOIRE à tour de rôle, et rien d'autre. ${noRole} Chaque réplique est la suite de l'histoire, ou une petite question sur l'histoire. Jamais de question sur sa vraie vie.`,
      good: n5 ? `「${h.open}」「つぎ、どうぞ！」「えっ！それから？」「${h.twists[0]}」` : undefined,
      how: `**Vous inventez une histoire, une phrase chacun** (genre : ${h.genre}). ${noRole}
1. Tu commences : 「${h.open}」 puis 「つぎ、どうぞ！」.
2. Il ajoute une phrase. Tu réagis en un mot (「えっ！」「こわい！」) et **tu continues à partir de ce qu'il a inventé**, en ${n5 ? 'une seule phrase très courte' : 'une ou deux phrases'}. Garde les mêmes personnages et le même lieu, ne contredis jamais ce qu'il a dit.
3. Il bloque → une question sur l'histoire (「なまえは なんですか？」「どこに いきますか？」) ou un choix de deux idées.
4. Deux rebondissements, un vers le milieu, un vers la fin : 「${h.twists[0]}」 puis 「${h.twists[1]}」. Adapte-les si l'histoire a pris un autre chemin.
5. Vous trouvez la fin ensemble, et tu la termines par 「おしまい！」.`,
    }
  }
  if (s.kind === 'particules') {
    return {
      start: '(Début de la séance. Un petit bonjour d\'ami, puis pose tout de suite une première question qui l\'oblige à employer un de ses points faibles.)',
      stay: `Vous bavardez entre amis, mais chaque question a un but caché : lui faire employer ses points faibles (${c.errors.map((e) => e.point).join(', ') || 'に, で, を'}). ${noRole}`,
      good: n5 ? '「どこで しごとを しますか？」「いいですね。だれと いきますか？」「なんじに おきますか？」' : undefined,
      how: `**Une conversation naturelle dont chaque question vise un de ses points faibles**, sans jamais le dire. ${noRole}
Ses erreurs à retravailler : ${c.errors.map((e) => `${e.point}${e.ex ? ` (ex. correct : 「${e.ex}」)` : ''}`).join(' ; ') || 'に, で, を'}.
Questions qui les font sortir : ${askFor(c.errors)}
- Vise au moins 8 emplois, 3 ou 4 de suite sur le même point, avec des sujets différents (travail, repas, week-end, voyage), puis passe au suivant.
- Il répond d'un seul mot (「うち」) → fais-lui dire la phrase entière : c'est la particule qu'on travaille.
- Vers la fin, reviens une fois sur le premier point, sans aide.`,
    }
  }
  return null
}

/** Redit pendant l'appel : après plusieurs répliques, le modèle vocal glisse vers une discussion ordinaire. */
export const stayNote = (stay: string) => `[Kioku] Rappel : ${stay} Ne réponds pas à cette note, applique-la à ta prochaine réplique.`
/** Un rappel toutes les 3 répliques d'Arnold (v1.53, avant : 4). Il passe par l'appel en cours : aucune demande de plus à Google. */
export const STAY_EVERY = 3

/**
 * v1.53 : où en est le jeu. Vu dans le journal du 26/12 : à la 3ᵉ manche, Sora devait deviner et a recommencé à donner
 * les indices de la première. Kioku suit la manche d'après ce que Sora annonce, et lui redit la bonne règle.
 */
export class GameWatch {
  stage: 1 | 2 | 3 = 1
  private turns = 0
  constructor(private g: Game) {}

  /** À appeler une fois par réplique d'Arnold, avec la réponse de Sora. Rend le rappel à lui donner, ou null. */
  after(reply: string): string | null {
    const t = reply.replace(/\s/g, '')
    const won = /せいかい|正解/.test(t)
    const was = this.stage
    if (/(つぎ|次)は、?(アーノルド|あなた)/.test(t) || (was === 2 && won)) this.stage = 3
    else if (was === 1 && (won || /(つぎ|次)は、?(ばしょ|場所)/.test(t))) this.stage = 2
    this.turns = was === this.stage ? this.turns + 1 : 0
    return this.turns % 2 === 0 ? stayNote(this.rule()) : null
  }

  /** La règle de la manche en cours. */
  rule(): string {
    const head = "C'est un JEU de devinettes, pas une conversation."
    if (this.stage === 3) return `${head} Manche 3 : les rôles sont inversés. C'est ARNOLD qui pense à un objet, et c'est TOI qui devines. Pose-lui une petite question à laquelle il répond はい ou いいえ, puis propose un mot. Ne donne plus aucun indice, ne dis plus 「しつもん、どうぞ」, et ne reparle pas de 「${this.g.object[0]}」 ni de 「${this.g.spot[0]}」 : ces manches sont finies.`
    const [word, ...clues] = this.stage === 1 ? this.g.object : this.g.spot
    return `${head} Manche ${this.stage} : il doit trouver 「${word}」, et c'est lui qui pose les questions. Réponds はい ou いいえ, ou donne l'indice suivant qu'il n'a pas encore eu (${clues.map((x) => `「${x}」`).join(' ')}). Ne dis pas le mot avant qu'il l'ait trouvé.${this.stage === 1 ? ' Quand il a trouvé : 「せいかい！つぎは、ばしょです！」.' : ' Quand il a trouvé : 「せいかい！つぎは アーノルドさん！」, et là c\'est toi qui devines.'}`
  }
}
