// v1.36 — Kioku 会話 : les séances. Chaque scène de voyage se rejoue 3 fois, avec des objectifs qui changent un peu.

export type SceneKind = 'voyage' | 'libre' | 'particules' | 'debat' | 'histoire' | 'jeux'

export interface Scene {
  id: string
  kind: SceneKind
  title: string
  sub: string
  /** ce que joue Sora, et le décor, pour le prompt */
  setup: string
  /** 3 objectifs par répétition (index 0 = 1re fois, 1 = 2e, 2 = 3e) */
  goals: [string[], string[], string[]]
  /** imprévus possibles (un différent à chaque répétition) */
  twists: string[]
}

const V = (id: string, title: string, sub: string, setup: string, goals: Scene['goals'], twists: string[]): Scene => ({ id, kind: 'voyage', title, sub, setup, goals, twists })

export const VOYAGE: Scene[] = [
  V('resto-kyoto', 'Restaurant à Kyoto', 'Une table pour 2, commander', "Tu es serveur dans un petit restaurant d'obanzai (cuisine familiale de Kyoto) à Gion, un soir. Arnold arrive avec sa compagne.",
    [['Dire combien vous êtes', 'Demander une table près de la fenêtre', 'Commander avec 〜をください'],
     ['Demander ce que tu recommandes', 'Comparer deux plats avec より', 'Demander si c\'est épicé'],
     ['Signaler un plat qu\'il ne peut pas manger', 'Commander une boisson pour deux', 'Payer séparément']],
    ['plus de place près de la fenêtre', 'le plat demandé est épuisé', 'erreur sur l\'addition']),
  V('ryokan-hakone', 'Check-in au ryokan', 'Hakone · onsen, dîner, horaires', "Tu es à l'accueil d'un ryokan traditionnel à Hakone, en fin d'après-midi. Arnold arrive avec une réservation.",
    [['Dire qu\'il a une réservation et à quel nom', 'Demander l\'heure du dîner', 'Demander où est l\'onsen'],
     ['Demander jusqu\'à quelle heure l\'onsen est ouvert', 'Demander s\'il y a un onsen privé', 'Choisir l\'heure du petit-déjeuner'],
     ['Demander de garder les bagages demain', 'Demander comment aller à la gare', 'Remercier et dire ce qu\'il a aimé']],
    ['la chambre n\'est pas encore prête', 'l\'onsen privé est complet ce soir', 'le dîner est plus tôt que prévu']),
  V('gare-shinkansen', 'Gare et shinkansen', 'Billet, quai, place côté fenêtre', 'Tu es au guichet de la gare de Tokyo. Arnold veut aller à Kyoto en shinkansen.',
    [['Demander un billet pour Kyoto', 'Demander une place côté fenêtre', 'Demander de quel quai part le train'],
     ['Demander le prochain train', 'Comparer Nozomi et Hikari (le plus rapide)', 'Demander combien de temps dure le trajet'],
     ['Changer l\'heure de son billet', 'Demander une place côté mont Fuji', 'Demander où acheter un bentō']],
    ['le train est complet', 'retard à cause de la neige', 'il s\'est trompé de quai']),
  V('konbini', 'Au konbini', 'Payer, réchauffer, sac', 'Tu es caissier dans un konbini à Shinjuku, tard le soir.',
    [['Demander de réchauffer le bentō', 'Dire qu\'il n\'a pas besoin de sac', 'Payer par carte'],
     ['Demander où sont les onigiri', 'Demander une cuillère ou des baguettes', 'Demander s\'il y a un distributeur'],
     ['Demander de l\'aide pour une machine à billets', 'Demander ce qui est le plus populaire', 'Acheter un timbre ou envoyer un colis']],
    ['la carte ne passe pas', 'il n\'y a plus de baguettes', 'le micro-ondes est en panne']),
  V('chemin-kyoto', 'Demander son chemin', 'Kyoto · temple, bus, à pied', "Tu es un habitant de Kyoto, près de la gare. Arnold cherche le temple Kiyomizu-dera.",
    [['Demander où est le temple', 'Demander si on peut y aller à pied', 'Demander combien de temps ça prend'],
     ['Demander quel bus prendre', 'Comparer bus et taxi (le moins cher)', 'Demander où est l\'arrêt'],
     ['Demander un endroit pour manger près du temple', 'Demander à quelle heure ça ferme', 'Remercier en reprenant l\'itinéraire']],
    ['le bus est bondé', 'il pleut fort', 'le temple ferme bientôt']),
  V('pharmacie', 'À la pharmacie', 'Expliquer un problème simple', 'Tu es pharmacien à Osaka. Arnold a mal à la tête et un peu de fièvre (rien de grave).',
    [['Dire où il a mal', 'Dire depuis quand', 'Demander quel médicament prendre'],
     ['Demander combien de fois par jour', 'Dire qu\'il est allergique à quelque chose', 'Demander si ça fait dormir'],
     ['Expliquer un autre petit problème (piqûre, ampoule au pied)', 'Demander le moins cher', 'Demander un pansement']],
    ['le médicament est en rupture', 'il faut une ordonnance', 'la pharmacie ferme dans 5 minutes']),
  V('objet-perdu', 'Objet perdu', 'Gare · décrire son sac', "Tu es agent aux objets trouvés d'une gare de Tokyo. Arnold a oublié quelque chose dans le train.",
    [['Dire ce qu\'il a perdu', 'Dire dans quel train et à quelle heure', 'Décrire la couleur et la taille'],
     ['Dire ce qu\'il y avait dedans', 'Comparer avec un autre sac trouvé', 'Laisser son numéro'],
     ['Demander combien de temps attendre', 'Demander s\'il peut le récupérer à l\'hôtel', 'Remercier poliment']],
    ['plusieurs sacs ressemblent au sien', 'le sac est dans une autre gare', 'il faut une pièce d\'identité']),
  V('osaka-takoyaki', 'Street food à Osaka', 'Dōtonbori · commander, discuter', 'Tu tiens un stand de takoyaki à Dōtonbori, très animé, un soir. Tu parles avec un léger accent du Kansai (simple).',
    [['Commander une portion pour deux', 'Demander ce qui est le plus populaire', 'Demander combien ça coûte'],
     ['Demander si c\'est chaud', 'Dire ce qu\'il a aimé à Osaka', 'Demander un autre endroit à visiter'],
     ['Comparer Osaka et Tokyo', 'Raconter ce qu\'il a fait aujourd\'hui', 'Prendre une photo ensemble']],
    ['il n\'y a plus de sauce', 'la file est très longue', 'il fait tomber une takoyaki']),
]

const OTHER = (id: string, kind: SceneKind, title: string, sub: string, setup: string, goals: string[]): Scene => ({ id, kind, title, sub, setup, goals: [goals, goals, goals], twists: [] })

export const POUR_TOI: Scene[] = [
  OTHER('libre', 'libre', 'Libre', 'Ta journée, tes envies', 'Conversation libre entre amis. Tu prends de ses nouvelles et tu rebondis sur ses réponses.',
    ['Raconter sa journée', 'Donner son avis sur quelque chose', 'Parler de ses projets']),
  OTHER('particules', 'particules', 'Particules', 'Tes erreurs fréquentes', 'Vraie conversation (pas un exercice) construite pour lui faire employer ses erreurs fréquentes au moins 8 fois.',
    ['Employer juste son point faible 3 fois', 'Le réemployer dans une phrase longue', 'Le réussir sans indice']),
]

export const PLAISIR: Scene[] = [
  OTHER('debat', 'debat', 'Débat', 'Un sujet léger, tu défends ton camp', 'Débat amical sur un sujet léger. Tu prends le camp opposé au sien.',
    ['Donner son avis avec と思う', 'Justifier avec から ou ので', 'Comparer avec より ou のほうが']),
  OTHER('histoire', 'histoire', 'Histoire', 'On invente une histoire à deux', 'Vous inventez une histoire à tour de rôle (une ou deux phrases chacun). Tu ajoutes un rebondissement toutes les 5 répliques.',
    ['Inventer un personnage', 'Ajouter un rebondissement', 'Trouver une fin']),
  OTHER('jeux', 'jeux', 'Jeux', '20 questions, devine le lieu', 'Jeu : 20 questions (tu penses à un objet, il pose des questions oui/non), puis « devine le lieu » (un endroit du Japon en 3 indices).',
    ['Poser 5 questions justes', 'Trouver la réponse', 'Faire deviner un objet à son tour']),
]

export const ALL_SCENES: Scene[] = [...VOYAGE, ...POUR_TOI, ...PLAISIR]
export const sceneById = (id: string): Scene | undefined => ALL_SCENES.find((s) => s.id === id)

/** Répétition 1 à 3 à partir du nombre de fois déjà jouée (au-delà de 3 : on recommence le cycle en 3). */
export const repOf = (played: number): 1 | 2 | 3 => (played <= 0 ? 1 : played === 1 ? 2 : 3)

export function goalsFor(s: Scene, rep: 1 | 2 | 3): string[] {
  return s.goals[rep - 1]
}

export function twistFor(s: Scene, rep: 1 | 2 | 3): string | null {
  return s.twists.length ? s.twists[(rep - 1) % s.twists.length] : null
}

/** La scène du jour : la première scène de voyage pas encore jouée 3 fois, sinon la moins jouée. */
export function sceneOfDay(reps: Record<string, number>): Scene {
  return VOYAGE.find((s) => (reps[s.id] ?? 0) > 0 && (reps[s.id] ?? 0) < 3)
    ?? VOYAGE.find((s) => (reps[s.id] ?? 0) === 0)
    ?? [...VOYAGE].sort((a, b) => (reps[a.id] ?? 0) - (reps[b.id] ?? 0))[0]
}
