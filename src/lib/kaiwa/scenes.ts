// v1.36 — Kioku 会話 : les séances. Chaque scène de voyage se rejoue 3 fois, avec des objectifs qui changent un peu.

import type { Jlpt } from './level'
import { JAPON } from './scenes-japon'
import { RENCONTRES } from './scenes-rencontres'
import { SUJETS } from './topics'

/** `sujet` (v1.54) : une discussion entre amis, comme `libre`, mais sur un sujet choisi. */
export type SceneKind = 'voyage' | 'libre' | 'sujet' | 'particules' | 'debat' | 'histoire' | 'jeux'

/** Sora est un ami au téléphone (pas de rôle, il creuse) : discussion libre et discussions sur un sujet. */
export const isChat = (kind: SceneKind): boolean => kind === 'libre' || kind === 'sujet'

export interface Scene {
  id: string
  kind: SceneKind
  title: string
  sub: string
  /** ce que joue Sora, et le décor, pour le prompt */
  setup: string
  /** 3 objectifs par mission (index 0 = 1re fois, 1 = 2e, 2 = 3e ; v1.45.7 : les scènes de voyage en ont 3 de plus) */
  goals: string[][]
  /** v1.47 : objectifs à la portée du N5 (séances dont les objectifs habituels demandent le N4) */
  easy?: string[]
  /** imprévus possibles, un par mission */
  twists: string[]
}

const V = (id: string, title: string, sub: string, setup: string, goals: Scene['goals'], twists: string[]): Scene => ({ id, kind: 'voyage', title, sub, setup, goals, twists })

/** Les 8 premières scènes, puis les 16 de la v1.50 (scenes-japon.ts) et les 15 de la v1.54 (scenes-rencontres.ts). L'ordre compte pour la scène du jour ; à l'écran, elles sont rangées par moment du voyage (places.ts). */
export const VOYAGE: Scene[] = [
  V('resto-kyoto', 'Restaurant à Kyoto', 'Une table pour 2, commander', "Tu es serveur dans un petit restaurant d'obanzai (cuisine familiale de Kyoto) à Gion, un soir. Arnold arrive avec sa compagne.",
    [['Dire combien vous êtes', 'Demander une table près de la fenêtre', 'Commander avec 〜をください'],
     ['Demander ce que tu recommandes', 'Comparer deux plats avec より', 'Demander si c\'est épicé'],
     ['Signaler un plat qu\'il ne peut pas manger', 'Commander une boisson pour deux', 'Payer séparément'],
     ['Dire qu\'il a réservé, et pour quelle heure', 'Demander ce qu\'il y a dans un plat', 'Demander une boisson sans alcool'],
     ['Demander un petit et un grand plat à partager', 'Dire que c\'est bon et pourquoi', 'Demander de l\'eau ou une assiette'],
     ['Demander si un plat est cuit ou cru', 'Demander comment on mange ce plat', 'Demander à quelle heure le restaurant ferme']],
    ['plus de place près de la fenêtre', 'le plat demandé est épuisé', 'erreur sur l\'addition',
     'la réservation est introuvable', 'le serveur apporte le mauvais plat', 'la cuisine prend bientôt les dernières commandes']),
  V('ryokan-hakone', 'Check-in au ryokan', 'Hakone · onsen, dîner, horaires', "Tu es à l'accueil d'un ryokan traditionnel à Hakone, en fin d'après-midi. Arnold arrive avec une réservation.",
    [['Dire qu\'il a une réservation et à quel nom', 'Demander l\'heure du dîner', 'Demander où est l\'onsen'],
     ['Demander jusqu\'à quelle heure l\'onsen est ouvert', 'Demander s\'il y a un onsen privé', 'Choisir l\'heure du petit-déjeuner'],
     ['Demander de garder les bagages demain', 'Demander comment aller à la gare', 'Remercier et dire ce qu\'il a aimé'],
     ['Demander comment utiliser l\'onsen', 'Demander où mettre ses chaussures', 'Demander le mot de passe du wifi'],
     ['Dire ce qu\'il ne peut pas manger au dîner', 'Demander un yukata plus grand', 'Demander un futon ou une couverture en plus'],
     ['Dire que quelque chose ne marche pas dans la chambre', 'Demander de changer de chambre', 'Demander ce qu\'on peut visiter à Hakone']],
    ['la chambre n\'est pas encore prête', 'l\'onsen privé est complet ce soir', 'le dîner est plus tôt que prévu',
     'il n\'y a plus de yukata à sa taille', 'la climatisation est en panne', 'il y a du brouillard, on ne voit pas le mont Fuji']),
  V('gare-shinkansen', 'Gare et shinkansen', 'Billet, quai, place côté fenêtre', 'Tu es au guichet de la gare de Tokyo. Arnold veut prendre le shinkansen : pour Kyoto, sauf s\'il te dit une autre ville.',
    [['Demander un billet pour Kyoto', 'Demander une place côté fenêtre', 'Demander de quel quai part le train'],
     ['Demander le prochain train', 'Comparer Nozomi et Hikari (le plus rapide)', 'Demander combien de temps dure le trajet'],
     ['Changer l\'heure de son billet', 'Demander une place côté mont Fuji', 'Demander où acheter un bentō'],
     ['Demander deux places côte à côte', 'Demander où mettre une grande valise', 'Demander où sont les toilettes'],
     ['Dire qu\'il a raté son train', 'Demander le train suivant', 'Demander s\'il faut payer en plus'],
     ['Demander où changer de train', 'Demander combien de minutes il a pour changer', 'Demander si le train s\'arrête à Shin-Osaka']],
    ['le train est complet', 'retard à cause de la neige', 'il s\'est trompé de quai',
     'il ne reste que deux places séparées', 'son billet ne passe pas au portique', 'le changement est très court']),
  V('konbini', 'Au konbini', 'Payer, réchauffer, sac', 'Tu es caissier dans un konbini à Shinjuku, tard le soir.',
    [['Demander de réchauffer le bentō', 'Dire qu\'il n\'a pas besoin de sac', 'Payer par carte'],
     ['Demander où sont les onigiri', 'Demander une cuillère ou des baguettes', 'Demander s\'il y a un distributeur'],
     ['Demander de l\'aide pour une machine à billets', 'Demander ce qui est le plus populaire', 'Acheter un timbre ou envoyer un colis'],
     ['Demander un café chaud, et la taille', 'Demander ce qu\'il y a dans un onigiri', 'Demander un sac'],
     ['Demander où sont les parapluies', 'Demander s\'il y a une autre couleur ou taille', 'Demander où sont les toilettes'],
     ['Dire qu\'il s\'est trompé de produit', 'Demander de l\'échanger', 'Demander où jeter ses déchets']],
    ['la carte ne passe pas', 'il n\'y a plus de baguettes', 'le micro-ondes est en panne',
     'la machine à café ne marche pas', 'il ne reste qu\'un parapluie, cher', 'il n\'a plus le ticket de caisse']),
  V('chemin-kyoto', 'Demander son chemin', 'Kyoto · temple, bus, à pied', "Tu es un habitant de Kyoto, près de la gare. Arnold cherche le temple Kiyomizu-dera.",
    [['Demander où est le temple', 'Demander si on peut y aller à pied', 'Demander combien de temps ça prend'],
     ['Demander quel bus prendre', 'Comparer bus et taxi (le moins cher)', 'Demander où est l\'arrêt'],
     ['Demander un endroit pour manger près du temple', 'Demander à quelle heure ça ferme', 'Remercier en reprenant l\'itinéraire'],
     ['Dire qu\'il est perdu', 'Montrer où il est sur la carte', 'Demander de répéter plus lentement'],
     ['Demander où est la station la plus proche', 'Demander s\'il faut tourner à droite ou à gauche', 'Vérifier en redisant le chemin'],
     ['Demander une rue calme pour se promener', 'Demander quand il y a moins de monde', 'Demander ce que l\'habitant préfère à Kyoto']],
    ['le bus est bondé', 'il pleut fort', 'le temple ferme bientôt',
     'une rue est fermée pour travaux', 'il est parti dans le mauvais sens', 'l\'habitant est pressé']),
  V('pharmacie', 'À la pharmacie', 'Expliquer un problème simple', 'Tu es pharmacien à Osaka. Arnold a mal à la tête et un peu de fièvre (rien de grave).',
    [['Dire où il a mal', 'Dire depuis quand', 'Demander quel médicament prendre'],
     ['Demander combien de fois par jour', 'Dire qu\'il est allergique à quelque chose', 'Demander si ça fait dormir'],
     ['Expliquer un autre petit problème (piqûre, ampoule au pied)', 'Demander le moins cher', 'Demander un pansement'],
     ['Dire qu\'il a mal au ventre', 'Dire ce qu\'il a mangé hier', 'Demander s\'il faut prendre le médicament avant ou après le repas'],
     ['Dire qu\'il tousse et qu\'il a mal à la gorge', 'Demander des masques', 'Demander s\'il peut boire de l\'alcool avec'],
     ['Demander une crème solaire ou pour la peau sèche', 'Demander la différence entre deux produits', 'Demander si c\'est bien pour les enfants']],
    ['le médicament est en rupture', 'il faut une ordonnance', 'la pharmacie ferme dans 5 minutes',
     'la notice est seulement en japonais', 'il ne reste que la grande boîte', 'le pharmacien conseille de voir un médecin']),
  V('objet-perdu', 'Objet perdu', 'Gare · décrire son sac', "Tu es agent aux objets trouvés d'une gare de Tokyo. Arnold a oublié quelque chose dans le train.",
    [['Dire ce qu\'il a perdu', 'Dire dans quel train et à quelle heure', 'Décrire la couleur et la taille'],
     ['Dire ce qu\'il y avait dedans', 'Comparer avec un autre sac trouvé', 'Laisser son numéro'],
     ['Demander combien de temps attendre', 'Demander s\'il peut le récupérer à l\'hôtel', 'Remercier poliment'],
     ['Dire qu\'il a perdu son téléphone', 'Dire où il l\'a utilisé la dernière fois', 'Décrire la coque'],
     ['Dire qu\'il a oublié son parapluie sur le quai', 'Dire sur quel quai il était', 'Demander quoi faire maintenant'],
     ['Dire qu\'il a trouvé le portefeuille de quelqu\'un', 'Dire où et quand il l\'a trouvé', 'Demander s\'il doit donner son nom']],
    ['plusieurs sacs ressemblent au sien', 'le sac est dans une autre gare', 'il faut une pièce d\'identité',
     'le téléphone sonne mais personne ne répond', 'il y a vingt parapluies identiques', 'le propriétaire arrive à ce moment-là']),
  V('osaka-takoyaki', 'Street food à Osaka', 'Dōtonbori · commander, discuter', 'Tu tiens un stand de takoyaki à Dōtonbori, très animé, un soir. Tu parles avec un léger accent du Kansai (simple).',
    [['Commander une portion pour deux', 'Demander ce qui est le plus populaire', 'Demander combien ça coûte'],
     ['Demander si c\'est chaud', 'Dire ce qu\'il a aimé à Osaka', 'Demander un autre endroit à visiter'],
     ['Comparer Osaka et Tokyo', 'Raconter ce qu\'il a fait aujourd\'hui', 'Prendre une photo ensemble'],
     ['Demander comment on fait les takoyaki', 'Demander sans un ingrédient', 'Demander où on peut s\'asseoir'],
     ['Demander une deuxième portion', 'Dire s\'il préfère ça ou les okonomiyaki', 'Demander jusqu\'à quelle heure le stand est ouvert'],
     ['Expliquer un plat de son pays', 'Demander un mot du dialecte d\'Osaka', 'Dire ce qu\'il veut faire demain']],
    ['il n\'y a plus de sauce', 'la file est très longue', 'il fait tomber une takoyaki',
     'il n\'y a plus de place pour s\'asseoir', 'le vendeur lui fait goûter une sauce très piquante', 'il commence à pleuvoir']),
  ...JAPON,
  ...RENCONTRES,
]

const OTHER = (id: string, kind: SceneKind, title: string, sub: string, setup: string, goals: string[], easy?: string[]): Scene => ({ id, kind, title, sub, setup, goals: [goals, goals, goals], easy, twists: [] })

export const POUR_TOI: Scene[] = [
  OTHER('libre', 'libre', 'Discussion libre', 'Ta journée, tout et rien', 'Conversation libre entre amis. Tu prends de ses nouvelles et tu rebondis sur ses réponses.',
    ['Raconter sa journée', 'Donner son avis sur quelque chose', 'Parler de ses projets'],
    ['Dire ce qu\'il a fait aujourd\'hui', 'Dire ce qu\'il aime', 'Dire ce qu\'il veut faire (〜たい)']),
  OTHER('particules', 'particules', 'Particules', 'Tes erreurs fréquentes', 'Vraie conversation (pas un exercice) construite pour lui faire employer ses erreurs fréquentes au moins 8 fois.',
    ['Employer juste son point faible 3 fois', 'Le réemployer dans une phrase longue', 'Le réussir sans indice'],
    ['Employer juste son point faible 3 fois', 'Le réemployer dans une autre phrase', 'Le réussir sans indice']),
]

export const PLAISIR: Scene[] = [
  OTHER('mensonge', 'jeux', 'Deux vrais, un faux', 'Trouve le mensonge de Sora, puis à toi', 'Jeu : trois phrases sur soi, deux vraies et une fausse. L\'autre pose des questions pour trouver le mensonge.',
    ['Poser 5 questions pour trouver le mensonge', 'Dire quelle phrase est fausse', 'Dire 3 phrases sur lui, dont une fausse'],
    ['Poser 3 questions pour trouver le mensonge', 'Dire quelle phrase est fausse', 'Dire 3 phrases sur lui, dont une fausse']),
  OTHER('debat', 'debat', 'Débat', 'Un sujet léger, tu défends ton camp', 'Débat amical sur un sujet léger. Tu prends le camp opposé au sien.',
    ['Donner son avis avec と思う', 'Justifier avec から ou ので', 'Comparer avec より ou のほうが'],
    ['Dire ce qu\'il préfère (〜が好きです)', 'Comparer avec より', 'Demander à Sora ce qu\'il préfère']),
  OTHER('histoire', 'histoire', 'Histoire', 'On invente une histoire à deux', 'Vous inventez une histoire à tour de rôle (une ou deux phrases chacun). Tu ajoutes un rebondissement toutes les 5 répliques.',
    ['Inventer un personnage', 'Ajouter un rebondissement', 'Trouver une fin'],
    ['Dire qui est le personnage', 'Dire où il est', 'Dire ce qu\'il fait']),
  OTHER('jeux', 'jeux', 'Jeux', '20 questions, devine le lieu', 'Jeu : 20 questions (tu penses à un objet, il pose des questions oui/non), puis « devine le lieu » (un endroit du Japon en 3 indices).',
    ['Poser 5 questions pour deviner', 'Trouver l\'objet ou le lieu secret', 'Faire deviner un objet à son tour'],
    ['Poser 3 questions pour deviner', 'Trouver l\'objet ou le lieu secret', 'Faire deviner un objet à son tour']),
]

export const ALL_SCENES: Scene[] = [...VOYAGE, ...SUJETS, ...POUR_TOI, ...PLAISIR]
export const sceneById = (id: string): Scene | undefined => ALL_SCENES.find((s) => s.id === id)

/** Mission 1 à 6. Les 3 premières sont l'apprentissage de la scène, les autres la renouvellent (v1.45.7). */
export type Rep = 1 | 2 | 3 | 4 | 5 | 6

/**
 * La mission à jouer selon le nombre de fois déjà jouées : 1, 2, 3, puis 4, 5, 6, 1, 2, 3 en boucle à partir de la 7e.
 * 4 à 6 reviennent d'abord, pour qui avait déjà rejoué la 3 plusieurs fois avant la v1.45.7.
 */
export function repOf(played: number): Rep {
  const n = Math.max(0, Math.floor(played) || 0)
  if (n < 6) return (n + 1) as Rep
  return ([4, 5, 6, 1, 2, 3] as const)[n % 6]
}

export function goalsFor(s: Scene, rep: Rep, jlpt?: Jlpt): string[] {
  if (jlpt === 'N5' && s.easy) return s.easy
  return s.goals[(rep - 1) % s.goals.length]
}

/**
 * v1.47.2 : combien de phrases différentes il faut pour réussir un objectif. Demander ou dire une chose : 1 suffit.
 * Raconter : 3 au moins (« j'ai mangé une pomme » compte, mais ne suffit pas). Quand l'objectif donne un nombre, c'est lui.
 */
const NEED: Record<string, number> = {
  'Raconter sa journée': 3,
  'Donner son avis sur quelque chose': 3,
  'Parler de ses projets': 3,
  'Dire ce qu\'il a fait aujourd\'hui': 3,
  'Dire ce qu\'il aime': 3,
  'Dire ce qu\'il veut faire (〜たい)': 3,
  'Raconter ce qu\'il a fait aujourd\'hui': 3,
  'Expliquer un plat de son pays': 3,
  'Raconter ce qu\'on a visité': 3,
  'Employer juste son point faible 3 fois': 3,
  'Poser 3 questions pour deviner': 3,
  'Poser 5 questions pour deviner': 5,
  'Poser 3 questions pour trouver le mensonge': 3,
  'Poser 5 questions pour trouver le mensonge': 5,
  'Dire 3 phrases sur lui, dont une fausse': 3,
}
export const needFor = (goal: string): number => NEED[goal] ?? (/^Raconter /.test(goal) ? 3 : 1)

export function twistFor(s: Scene, rep: Rep): string | null {
  return s.twists.length ? s.twists[(rep - 1) % s.twists.length] : null
}

/** À l'écran : « Répétition 2 / 3 » pendant l'apprentissage, puis « Nouvelle mission ». */
export const repLabel = (played: number) => (played < 3 ? `Répétition ${Math.max(0, played) + 1} / 3` : 'Nouvelle mission')

/** La scène du jour : la première scène de voyage pas encore jouée 3 fois, sinon la moins jouée. */
export function sceneOfDay(reps: Record<string, number>): Scene {
  return VOYAGE.find((s) => (reps[s.id] ?? 0) > 0 && (reps[s.id] ?? 0) < 3)
    ?? VOYAGE.find((s) => (reps[s.id] ?? 0) === 0)
    ?? [...VOYAGE].sort((a, b) => (reps[a.id] ?? 0) - (reps[b.id] ?? 0))[0]
}

/**
 * v1.48 — Les objectifs tels qu'Arnold les lit (« tu »). Les textes d'origine (« il ») restent ceux donnés à Sora
 * et à la relecture : on ne change que l'affichage.
 */
const POUR_LUI: Record<string, string> = {
  'Signaler un plat qu\'il ne peut pas manger': 'Signaler un plat que tu ne peux pas manger',
  'Dire qu\'il a réservé, et pour quelle heure': 'Dire que tu as réservé, et pour quelle heure',
  'Dire qu\'il a une réservation et à quel nom': 'Dire que tu as une réservation, et à quel nom',
  'Remercier et dire ce qu\'il a aimé': 'Remercier et dire ce que tu as aimé',
  'Demander où mettre ses chaussures': 'Demander où mettre tes chaussures',
  'Dire ce qu\'il ne peut pas manger au dîner': 'Dire ce que tu ne peux pas manger au dîner',
  'Changer l\'heure de son billet': 'Changer l\'heure de ton billet',
  'Dire qu\'il a raté son train': 'Dire que tu as raté ton train',
  'Demander combien de minutes il a pour changer': 'Demander combien de minutes tu as pour changer',
  'Dire qu\'il n\'a pas besoin de sac': 'Dire que tu n\'as pas besoin de sac',
  'Dire qu\'il s\'est trompé de produit': 'Dire que tu t\'es trompé de produit',
  'Demander où jeter ses déchets': 'Demander où jeter tes déchets',
  'Dire qu\'il est perdu': 'Dire que tu es perdu',
  'Montrer où il est sur la carte': 'Montrer où tu es sur la carte',
  'Dire où il a mal': 'Dire où tu as mal',
  'Dire qu\'il est allergique à quelque chose': 'Dire que tu es allergique à quelque chose',
  'Dire qu\'il a mal au ventre': 'Dire que tu as mal au ventre',
  'Dire ce qu\'il a mangé hier': 'Dire ce que tu as mangé hier',
  'Dire qu\'il tousse et qu\'il a mal à la gorge': 'Dire que tu tousses et que tu as mal à la gorge',
  'Demander s\'il peut boire de l\'alcool avec': 'Demander si tu peux boire de l\'alcool avec',
  'Dire ce qu\'il a perdu': 'Dire ce que tu as perdu',
  'Laisser son numéro': 'Laisser ton numéro',
  'Demander s\'il peut le récupérer à l\'hôtel': 'Demander si tu peux le récupérer à l\'hôtel',
  'Dire qu\'il a perdu son téléphone': 'Dire que tu as perdu ton téléphone',
  'Dire où il l\'a utilisé la dernière fois': 'Dire où tu l\'as utilisé la dernière fois',
  'Dire qu\'il a oublié son parapluie sur le quai': 'Dire que tu as oublié ton parapluie sur le quai',
  'Dire sur quel quai il était': 'Dire sur quel quai tu étais',
  'Dire qu\'il a trouvé le portefeuille de quelqu\'un': 'Dire que tu as trouvé le portefeuille de quelqu\'un',
  'Dire où et quand il l\'a trouvé': 'Dire où et quand tu l\'as trouvé',
  'Demander s\'il doit donner son nom': 'Demander si tu dois donner ton nom',
  'Dire ce qu\'il a aimé à Osaka': 'Dire ce que tu as aimé à Osaka',
  'Raconter ce qu\'il a fait aujourd\'hui': 'Raconter ce que tu as fait aujourd\'hui',
  'Dire s\'il préfère ça ou les okonomiyaki': 'Dire si tu préfères ça ou les okonomiyaki',
  'Expliquer un plat de son pays': 'Expliquer un plat de ton pays',
  'Dire ce qu\'il veut faire demain': 'Dire ce que tu veux faire demain',
  'Dire ce qu\'il a fait aujourd\'hui': 'Dire ce que tu as fait aujourd\'hui',
  'Dire ce qu\'il aime': 'Dire ce que tu aimes',
  'Dire ce qu\'il veut faire (〜たい)': 'Dire ce que tu veux faire (〜たい)',
  'Raconter sa journée': 'Raconter ta journée',
  'Donner son avis sur quelque chose': 'Donner ton avis sur quelque chose',
  'Parler de ses projets': 'Parler de tes projets',
  'Employer juste son point faible 3 fois': 'Employer juste ton point faible 3 fois',
  'Dire ce qu\'il préfère (〜が好きです)': 'Dire ce que tu préfères (〜が好きです)',
  'Donner son avis avec と思う': 'Donner ton avis avec と思う',
  'Demander à Sora ce qu\'il préfère': 'Demander à Sora ce qu\'elle préfère',
  'Dire 3 phrases sur lui, dont une fausse': 'Dire 3 phrases sur toi, dont une fausse',
  'Faire deviner un objet à son tour': 'Faire deviner un objet à ton tour',
}
export const goalForYou = (g: string): string => POUR_LUI[g] ?? g
