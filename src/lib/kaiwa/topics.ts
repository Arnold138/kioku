// v1.54 — Kioku 会話 : les discussions sur un sujet. Comme la discussion libre (Sora est un ami, il creuse), mais avec un cap :
// là où on vit, sa vie de tous les jours, ses souvenirs et ses envies. Aucun rôle, aucun lieu, aucune commande.
// Sora parle de sa vie à Kyoto (la même que dans chat.ts), pour qu'Arnold ait de quoi comparer.
// Les modèles recopient les exemples : chaque question donnée ici doit donc coller au sujet.
import type { Heard } from './places'
import type { Scene } from './scenes'

export type TopicGroupId = 'habiter' | 'quotidien' | 'souvenirs'

export const TOPIC_GROUPS: Array<{ id: TopicGroupId; title: string }> = [
  { id: 'habiter', title: 'Là où on vit' },
  { id: 'quotidien', title: 'La vie de tous les jours' },
  { id: 'souvenirs', title: 'Souvenirs et envies' },
]

export interface Topic {
  group: TopicGroupId
  short: string
  /** à l'écran, en « tu » */
  here: string
  /** ce que Sora vit, lui, sur ce sujet : toujours la même chose */
  side: string
  /** par où creuser, du plus simple au plus personnel */
  path: string
  /** les questions que Sora peut poser (la première phrase de l'appel en est une) */
  asks: Heard[]
  /** de quoi démarrer une réponse */
  say: Heard[]
}

const S = (id: string, title: string, sub: string, goals: Scene['goals']): Scene => ({ id, kind: 'sujet', title, sub, setup: `Discussion entre amis sur un sujet : ${title}.`, goals, twists: [] })

export const SUJETS: Scene[] = [
  // ───────── Là où on vit
  S('ma-ville', 'Ta ville', 'Ce qu\'on y voit, ce que tu y aimes', [
    ['Dire dans quelle ville on habite', 'Dire ce qu\'il y a dans la ville', 'Demander à Sora comment est Kyoto'],
    ['Dire ce qu\'on préfère dans la ville', 'Comparer avec une autre ville', 'Conseiller un endroit à Sora'],
    ['Dire ce qu\'on n\'aime pas dans la ville', 'Raconter une sortie en ville', 'Demander à Sora où aller à Kyoto']]),
  S('mon-quartier', 'Ton quartier', 'Les rues, les magasins, les voisins', [
    ['Dire si le quartier est calme ou animé', 'Dire quels magasins il y a', 'Demander à Sora comment est le quartier là-bas'],
    ['Dire où on va à pied', 'Dire ce qui est loin et ce qui est près', 'Demander à Sora quel magasin est pratique'],
    ['Parler des voisins', 'Raconter une promenade dans le quartier', 'Comparer le jour et la nuit']]),
  S('ma-maison', 'Chez toi', 'Maison ou appartement, ta pièce préférée', [
    ['Dire si c\'est une maison ou un appartement', 'Dire combien de pièces il y a', 'Demander à Sora comment est l\'appartement là-bas'],
    ['Dire quelle est la pièce préférée', 'Dire ce qu\'il y a dedans', 'Dire ce qu\'on fait le soir à la maison'],
    ['Dire avec qui on habite', 'Dire quelle maison on voudrait', 'Demander à Sora s\'il y a des tatamis']]),
  S('ville-campagne', 'Ville ou campagne', 'Où est-on le mieux pour vivre ?', [
    ['Dire où on préfère vivre', 'Comparer la ville et la campagne', 'Demander à Sora où vivre au Japon'],
    ['Dire ce qui est pratique en ville', 'Dire ce qui est bien à la campagne', 'Raconter un week-end à la campagne'],
    ['Dire où on habitait avant', 'Dire où on veut vivre plus tard', 'Dire pourquoi']]),
  S('france-japon', 'France et Japon', 'Ce qui change dans la vie de tous les jours', [
    ['Dire une chose différente en France', 'Comparer les trains ou les magasins', 'Demander à Sora une habitude japonaise'],
    ['Dire comment on se salue en France', 'Dire à quelle heure on mange', 'Demander à Sora à quelle heure on dîne au Japon'],
    ['Dire ce qui semble bizarre au Japon', 'Dire ce qui est mieux au Japon', 'Dire ce qui est mieux en France']]),
  S('vivre-japon', 'Et si tu vivais au Japon ?', 'Quelle ville, quel travail, quelle vie', [
    ['Dire si on veut vivre au Japon', 'Choisir une ville', 'Demander à Sora si c\'est cher'],
    ['Dire quel travail on ferait', 'Dire ce qui serait difficile', 'Demander un conseil à Sora'],
    ['Imaginer une matinée au Japon', 'Dire ce qui manquerait de la France', 'Dire avec qui on partirait']]),
  // ───────── La vie de tous les jours
  S('travail', 'Ton travail', 'Tes journées, tes collègues', [
    ['Dire quel travail on fait', 'Dire à quelle heure on commence', 'Demander à Sora comment est le magasin de vélos'],
    ['Raconter une journée de travail', 'Dire ce qui est difficile', 'Dire ce qui est amusant'],
    ['Dire comment on va au travail', 'Parler des collègues', 'Dire quel travail on voulait faire enfant']]),
  S('famille-amis', 'Famille et amis', 'Les gens qui comptent', [
    ['Dire qui il y a dans la famille', 'Dire comment est une personne', 'Demander à Sora comment est la petite sœur'],
    ['Parler du meilleur ami', 'Dire ce qu\'on fait ensemble', 'Dire depuis quand on se connaît'],
    ['Parler d\'un animal de la maison', 'Raconter un repas en famille', 'Demander à Sora quand la famille se voit']]),
  S('cuisine-maison', 'Ce qu\'on mange chez toi', 'Matin, soir, spécialités de ta région', [
    ['Dire ce qu\'on mange le matin', 'Dire ce qu\'on aime cuisiner', 'Demander à Sora ce qu\'on mange le matin au Japon'],
    ['Expliquer un plat de la région', 'Comparer avec un plat japonais', 'Dire ce qu\'on ne mange pas'],
    ['Dire qui cuisine à la maison', 'Raconter un très bon repas', 'Dire quel plat japonais on veut goûter']]),
  S('passions', 'Tes passions', 'Sport, musique, animes, jeux', [
    ['Dire ce qu\'on aime faire', 'Dire combien de fois par semaine', 'Demander à Sora ce qu\'on fait le week-end à Kyoto'],
    ['Dire depuis quand on fait ça', 'Dire pourquoi on aime ça', 'Comparer deux passions'],
    ['Conseiller un film, un anime ou une musique', 'Raconter un entraînement ou une séance', 'Dire ce qu\'on veut essayer']]),
  // ───────── Souvenirs et envies
  S('voyages', 'Tes voyages', 'Les pays que tu as vus, les prochains', [
    ['Dire où on est déjà allé', 'Dire avec qui on est parti', 'Demander à Sora un voyage préféré'],
    ['Raconter le meilleur voyage', 'Comparer deux pays ou deux villes', 'Dire ce qu\'on a mangé là-bas'],
    ['Dire ce qu\'on veut voir au Japon', 'Raconter un problème en voyage', 'Dire où aller après le Japon']]),
  S('enfance', 'Quand tu étais petit', 'L\'école, les jeux, les vacances', [
    ['Dire où on habitait enfant', 'Dire à quoi on jouait', 'Demander à Sora un jeu japonais d\'enfant'],
    ['Dire ce qu\'on aimait à l\'école', 'Dire ce qu\'on n\'aimait pas', 'Demander à Sora comment était l\'école'],
    ['Raconter des vacances d\'enfant', 'Dire quel dessin animé on regardait', 'Comparer avant et maintenant']]),
  S('fetes', 'Les fêtes', 'Noël, le Nouvel An, les anniversaires', [
    ['Dire quelle fête on préfère', 'Dire ce qu\'on mange à Noël', 'Demander à Sora comment est Noël au Japon'],
    ['Raconter le dernier Nouvel An', 'Dire avec qui on fait la fête', 'Demander à Sora ce qu\'on mange au Nouvel An'],
    ['Dire la date d\'anniversaire', 'Parler d\'un cadeau', 'Raconter une fête de la ville']]),
  S('saisons', 'Le temps et les saisons', 'La météo chez toi, ta saison préférée', [
    ['Dire quel temps il fait', 'Dire quelle saison on préfère', 'Demander à Sora s\'il fait froid à Kyoto'],
    ['Comparer l\'été et l\'hiver', 'Dire ce qu\'on fait en hiver', 'Demander à Sora quand voir les cerisiers'],
    ['Dire si la neige tombe chez soi', 'Raconter une très belle journée', 'Dire quels vêtements prendre pour février']]),
]

export const TOPICS: Record<string, Topic> = {
  'ma-ville': {
    group: 'habiter', short: 'Ta ville',
    here: 'Sora n\'est jamais venu chez toi. Fais-lui visiter ta ville, juste avec tes mots.',
    side: 'Kyoto : pas très grande, des collines autour, la rivière Kamo au milieu, énormément de touristes en automne. Tu aimes la rivière le soir. Tu n\'aimes pas les bus bondés.',
    path: 'où c\'est → grande ou petite → ce qu\'il y a → son endroit préféré → comparer avec Kyoto → où il t\'emmènerait',
    asks: [
      ['どこに住んでいますか？', 'どこ に すんで いますか', 'Tu habites où ?'],
      ['どんな町ですか？', 'どんな まち ですか', 'C\'est quel genre de ville ?'],
      ['町に何がありますか？', 'まち に なに が ありますか', 'Il y a quoi dans ta ville ?'],
      ['どこが一番好きですか？', 'どこ が いちばん すき ですか', 'Tu préfères quel endroit ?'],
    ],
    say: [
      ['大きい川があります。', 'おおきい かわ が あります', 'Il y a un grand fleuve.'],
      ['京都より大きいです。', 'きょうと より おおきい です', 'C\'est plus grand que Kyoto.'],
      ['古い建物がきれいです。', 'ふるい たてもの が きれい です', 'Les vieux bâtiments sont beaux.'],
    ],
  },
  'mon-quartier': {
    group: 'habiter', short: 'quartier',
    here: 'La boulangerie du coin, le bruit de la rue, le voisin qui dit bonjour ou pas. Raconte ce qu\'il y a en bas de chez toi.',
    side: 'ton quartier est calme, avec un bain public, une petite école et un konbini à trois minutes. Une voisine âgée te donne des légumes. Le camion des poubelles passe très tôt et te réveille.',
    path: 'calme ou animé → les magasins → ce qu\'il fait à pied → les voisins → ce qui l\'énerve → un coin qu\'il aime',
    asks: [
      ['家の近くは静かですか？', 'いえ の ちかく は しずか ですか', 'C\'est calme, près de chez toi ?'],
      ['近くに店がありますか？', 'ちかく に みせ が ありますか', 'Il y a des magasins tout près ?'],
      ['駅まで歩いて何分ですか？', 'えき まで あるいて なんぷん ですか', 'La gare est à combien de minutes à pied ?'],
      ['近くの人と話しますか？', 'ちかく の ひと と はなしますか', 'Tu parles avec les gens du coin ?'],
    ],
    say: [
      ['家の近くにパン屋があります。', 'いえ の ちかく に パンや が あります', 'Il y a une boulangerie près de chez moi.'],
      ['夜は少しうるさいです。', 'よる は すこし うるさい です', 'La nuit, c\'est un peu bruyant.'],
      ['駅まで歩いて十分です。', 'えき まで あるいて じゅっぷん です', 'La gare est à dix minutes à pied.'],
    ],
  },
  'ma-maison': {
    group: 'habiter', short: 'chez toi',
    here: 'Au Japon, on enlève ses chaussures dans l\'entrée et on entre. Ouvre ta porte à Sora : c\'est comment, chez toi ?',
    side: 'un petit appartement d\'une pièce au deuxième étage, un tatami, un futon, un vélo dans l\'entrée faute de place. En hiver il y fait très froid, alors tu vis sous le kotatsu.',
    path: 'maison ou appartement → grand ou petit → les pièces → la pièce préférée → ce qu\'il y fait → la maison de ses rêves',
    asks: [
      ['家ですか、アパートですか？', 'いえ ですか、 アパート ですか', 'Maison ou appartement ?'],
      ['部屋はいくつありますか？', 'へや は いくつ ありますか', 'Il y a combien de pièces ?'],
      ['どの部屋が好きですか？', 'どの へや が すき ですか', 'Tu aimes quelle pièce ?'],
      ['夜は家で何をしますか？', 'よる は いえ で なに を しますか', 'Le soir, tu fais quoi à la maison ?'],
    ],
    say: [
      ['アパートに住んでいます。', 'アパート に すんで います', 'J\'habite dans un appartement.'],
      ['部屋は三つあります。', 'へや は みっつ あります', 'Il y a trois pièces.'],
      ['大きい窓があります。', 'おおきい まど が あります', 'Il y a une grande fenêtre.'],
    ],
  },
  'ville-campagne': {
    group: 'habiter', short: 'ville ou campagne',
    here: 'Le métro et les restaurants, ou le silence et les étoiles ? Vous n\'êtes pas obligés d\'être d\'accord.',
    side: 'tu as grandi à Kyoto, mais ta grand-mère vit dans un village de montagne, avec des singes dans le jardin. Tu adores y aller deux jours, pas trois : il n\'y a pas de konbini.',
    path: 'ce qu\'il préfère → pourquoi → les défauts → une comparaison → un souvenir → où vivre plus tard',
    asks: [
      ['町と田舎、どちらが好きですか？', 'まち と いなか、 どちら が すき ですか', 'Tu préfères la ville ou la campagne ?'],
      ['町は便利ですか？', 'まち は べんり ですか', 'C\'est pratique, la ville ?'],
      ['田舎で何をしますか？', 'いなか で なに を しますか', 'Tu fais quoi à la campagne ?'],
      ['どこに住みたいですか？', 'どこ に すみたい ですか', 'Tu veux vivre où ?'],
    ],
    say: [
      ['町のほうが便利です。', 'まち の ほう が べんり です', 'La ville est plus pratique.'],
      ['田舎は静かです。', 'いなか は しずか です', 'La campagne est calme.'],
      ['海の近くに住みたいです。', 'うみ の ちかく に すみたい です', 'Je veux vivre près de la mer.'],
    ],
  },
  'france-japon': {
    group: 'habiter', short: 'France et Japon',
    here: 'On fait la bise ? On dîne à 20 h ? On parle au téléphone dans le train ? Sora a beaucoup de questions, et toi aussi.',
    side: 'au Japon on ne téléphone pas dans le train, on enlève ses chaussures, on dîne vers 19 h et beaucoup de magasins ouvrent le dimanche. Tu ne connais la France que par les films, et la bise te fait très peur.',
    path: 'une différence → les repas → les trains, les magasins → saluer → ce qui l\'étonne → ce qu\'il prendrait à chaque pays',
    asks: [
      ['フランスと日本、何が違いますか？', 'フランス と にほん、 なに が ちがいますか', 'Qu\'est-ce qui change entre la France et le Japon ?'],
      ['何時に晩ご飯を食べますか？', 'なんじ に ばんごはん を たべますか', 'Vous dînez à quelle heure ?'],
      ['日曜日、店は開いていますか？', 'にちようび、 みせ は あいて いますか', 'Les magasins sont ouverts le dimanche ?'],
      ['電車は時間どおりですか？', 'でんしゃ は じかんどおり ですか', 'Les trains sont à l\'heure ?'],
    ],
    say: [
      ['フランスでは八時に食べます。', 'フランス では はちじ に たべます', 'En France, on mange à 20 h.'],
      ['日本の電車のほうが速いです。', 'にほん の でんしゃ の ほう が はやい です', 'Les trains japonais sont plus rapides.'],
      ['日曜日は店が休みです。', 'にちようび は みせ が やすみ です', 'Le dimanche, les magasins sont fermés.'],
    ],
  },
  'vivre-japon': {
    group: 'habiter', short: 'vivre au Japon',
    here: 'Le voyage est fini, mais tu ne rentres pas. Tu as une clé, une adresse et un vélo. Où es-tu ?',
    side: 'tu trouves Tokyo trop chère et trop rapide, Osaka drôle, et Kyoto parfaite, sauf l\'été, beaucoup trop chaud. Tu es prêt à lui vendre un vélo d\'occasion.',
    path: 'oui ou non → quelle ville → quel logement → quel travail → une journée → ce qui lui manquerait',
    asks: [
      ['日本に住みたいですか？', 'にほん に すみたい ですか', 'Tu veux vivre au Japon ?'],
      ['どの町に住みたいですか？', 'どの まち に すみたい ですか', 'Tu veux vivre dans quelle ville ?'],
      ['日本で何の仕事をしたいですか？', 'にほん で なん の しごと を したい ですか', 'Tu veux faire quel travail au Japon ?'],
      ['何が難しいですか？', 'なに が むずかしい ですか', 'Qu\'est-ce qui est difficile ?'],
    ],
    say: [
      ['京都に住みたいです。', 'きょうと に すみたい です', 'Je veux vivre à Kyoto.'],
      ['漢字が難しいです。', 'かんじ が むずかしい です', 'Les kanji sont difficiles.'],
      ['毎日ラーメンを食べたいです。', 'まいにち ラーメン を たべたい です', 'Je veux manger des ramen tous les jours.'],
    ],
  },
  travail: {
    group: 'quotidien', short: 'Travail',
    here: 'Le réveil, le trajet, les collègues, la pause. Raconte à Sora à quoi ressemble une vraie journée.',
    side: 'ton petit magasin de vélos ouvre à 10 h, ce qui te sauve. Tu répares surtout des pneus. Ton patron chante toute la journée, faux. Tu n\'aimes pas faire les papiers.',
    path: 'quel travail → les horaires → le trajet → une journée → ce qui est difficile ou drôle → le travail rêvé',
    asks: [
      ['お仕事は何ですか？', 'おしごと は なん ですか', 'Tu fais quoi comme travail ?'],
      ['何時から仕事ですか？', 'なんじ から しごと ですか', 'Tu commences à quelle heure ?'],
      ['仕事は楽しいですか？', 'しごと は たのしい ですか', 'Ton travail est amusant ?'],
      ['何で仕事に行きますか？', 'なに で しごと に いきますか', 'Tu vas au travail comment ?'],
    ],
    say: [
      ['九時から五時まで働きます。', 'くじ から ごじ まで はたらきます', 'Je travaille de 9 h à 17 h.'],
      ['今日は忙しかったです。', 'きょう は いそがしかった です', 'Aujourd\'hui, j\'étais très occupé.'],
      ['車で行きます。', 'くるま で いきます', 'J\'y vais en voiture.'],
    ],
  },
  'famille-amis': {
    group: 'quotidien', short: 'famille, amis',
    here: 'Le frère qui parle trop, l\'ami de toujours, l\'animal qui commande à la maison. Présente-les à Sora.',
    side: 'ta petite sœur Mio, 22 ans, est plus drôle que toi et te bat aux jeux vidéo. Ta mère t\'envoie des photos de ses plantes. Ton meilleur ami Ken travaille à Osaka, vous vous voyez une fois par mois.',
    path: 'qui → comment est cette personne → ce qu\'ils font ensemble → depuis quand → un souvenir drôle → la prochaine fois',
    asks: [
      ['兄弟はいますか？', 'きょうだい は いますか', 'Tu as des frères et sœurs ?'],
      ['友だちと何をしますか？', 'ともだち と なに を しますか', 'Tu fais quoi avec tes amis ?'],
      ['その人はどんな人ですか？', 'その ひと は どんな ひと ですか', 'Cette personne est comment ?'],
      ['ペットはいますか？', 'ペット は いますか', 'Tu as un animal ?'],
    ],
    say: [
      ['兄が一人います。', 'あに が ひとり います', 'J\'ai un grand frère.'],
      ['とても面白い人です。', 'とても おもしろい ひと です', 'C\'est quelqu\'un de très drôle.'],
      ['週末に会います。', 'しゅうまつ に あいます', 'On se voit le week-end.'],
    ],
  },
  'cuisine-maison': {
    group: 'quotidien', short: 'cuisine',
    here: 'Sora croit que les Français mangent du fromage au petit-déjeuner. Dis-lui la vérité, et donne-lui faim.',
    side: 'le matin, tu manges du riz, une soupe miso et parfois du natto. Tes currys sont ratés une fois sur deux. À Kyoto, on aime les goûts légers et le tofu.',
    path: 'le matin → le soir → qui cuisine → un plat de sa région → avec quoi on le fait → le comparer à un plat japonais',
    asks: [
      ['朝は何を食べますか？', 'あさ は なに を たべますか', 'Tu manges quoi le matin ?'],
      ['料理をしますか？', 'りょうり を しますか', 'Tu cuisines ?'],
      ['フランスで何が一番おいしいですか？', 'フランス で なに が いちばん おいしい ですか', 'Le meilleur plat de France, c\'est quoi ?'],
      ['納豆は大丈夫ですか？', 'なっとう は だいじょうぶ ですか', 'Le natto, ça va pour toi ?'],
    ],
    say: [
      ['朝はパンを食べます。', 'あさ は パン を たべます', 'Le matin, je mange du pain.'],
      ['チーズと肉の料理です。', 'チーズ と にく の りょうり です', 'C\'est un plat de fromage et de viande.'],
      ['辛いものは食べません。', 'からい もの は たべません', 'Je ne mange pas épicé.'],
    ],
  },
  passions: {
    group: 'quotidien', short: 'passions',
    here: 'Ce que tu fais dès que tu as une heure à toi. Sora veut comprendre pourquoi tu aimes autant ça.',
    side: 'tu prends des photos de montagne, tu regardes des animes d\'aventure et tu cours, mal. Tu as essayé la musculation une fois : tu n\'as pas pu lever les bras pendant trois jours.',
    path: 'quoi → combien de fois → depuis quand → pourquoi → un bon souvenir → ce qu\'il conseille à Sora',
    asks: [
      ['休みの日は何をしますか？', 'やすみ の ひ は なに を しますか', 'Tu fais quoi les jours de repos ?'],
      ['いつから好きですか？', 'いつ から すき ですか', 'Tu aimes ça depuis quand ?'],
      ['どんなアニメが好きですか？', 'どんな アニメ が すき ですか', 'Tu aimes quel genre d\'anime ?'],
      ['週に何回しますか？', 'しゅう に なんかい しますか', 'Combien de fois par semaine ?'],
    ],
    say: [
      ['週に三回します。', 'しゅう に さんかい します', 'J\'en fais trois fois par semaine.'],
      ['二年前から好きです。', 'にねん まえ から すき です', 'J\'aime ça depuis deux ans.'],
      ['とても楽しいです。', 'とても たのしい です', 'C\'est très amusant.'],
    ],
  },
  voyages: {
    group: 'souvenirs', short: 'Voyages',
    here: 'Une photo, un plat, un train raté. Choisis un voyage et emmène Sora avec toi.',
    side: 'tu n\'as jamais quitté le Japon. Ton plus beau voyage : Hokkaidō en hiver, avec Ken, où vous avez raté le dernier bus dans la neige. Tu rêves de voir Paris.',
    path: 'où → avec qui, quand → ce qu\'il a vu et mangé → le meilleur moment → un problème → le prochain voyage',
    asks: [
      ['どの国へ行きましたか？', 'どの くに へ いきましたか', 'Tu es allé dans quel pays ?'],
      ['だれと行きましたか？', 'だれ と いきましたか', 'Tu y es allé avec qui ?'],
      ['何が一番楽しかったですか？', 'なに が いちばん たのしかった ですか', 'Le meilleur moment, c\'était quoi ?'],
      ['日本で何を見たいですか？', 'にほん で なに を みたい ですか', 'Tu veux voir quoi au Japon ?'],
    ],
    say: [
      ['イタリアへ行きました。', 'イタリア へ いきました', 'Je suis allé en Italie.'],
      ['海がきれいでした。', 'うみ が きれい でした', 'La mer était belle.'],
      ['次は日本へ行きます。', 'つぎ は にほん へ いきます', 'Ensuite, je vais au Japon.'],
    ],
  },
  enfance: {
    group: 'souvenirs', short: 'enfance',
    here: 'La cour de l\'école, le goûter, les dessins animés du mercredi. Remonte le temps avec Sora.',
    side: 'enfant, tu attrapais des insectes l\'été au bord de la rivière Kamo. Tu étais bon en dessin et nul en maths. À l\'école japonaise, les élèves font eux-mêmes le ménage de la classe.',
    path: 'où il habitait → les jeux → l\'école → les vacances → un souvenir précis → avant et maintenant',
    asks: [
      ['子どものとき、どこにいましたか？', 'こども の とき、 どこ に いましたか', 'Enfant, tu étais où ?'],
      ['何をして遊びましたか？', 'なに を して あそびましたか', 'Tu jouais à quoi ?'],
      ['学校は好きでしたか？', 'がっこう は すき でしたか', 'Tu aimais l\'école ?'],
      ['どんな子どもでしたか？', 'どんな こども でしたか', 'Tu étais quel genre d\'enfant ?'],
    ],
    say: [
      ['サッカーをしました。', 'サッカー を しました', 'Je jouais au foot.'],
      ['学校は好きじゃなかったです。', 'がっこう は すき じゃ なかった です', 'Je n\'aimais pas l\'école.'],
      ['夏は海へ行きました。', 'なつ は うみ へ いきました', 'L\'été, j\'allais à la mer.'],
    ],
  },
  fetes: {
    group: 'souvenirs', short: 'fêtes',
    here: 'Au Japon, Noël se fête souvent avec du poulet frit et un gâteau aux fraises. Et chez toi ?',
    side: 'à Noël, tu manges du poulet frit et un gâteau aux fraises avec ta sœur. Le Nouvel An compte bien plus : nouilles soba le 31, temple à minuit, puis trois jours sans rien faire chez ta mère.',
    path: 'la fête préférée → ce qu\'on mange → avec qui → un cadeau, un souvenir → comparer avec le Japon → la prochaine fête',
    asks: [
      ['クリスマスに何をしましたか？', 'クリスマス に なに を しましたか', 'Tu as fait quoi à Noël ?'],
      ['お正月は何を食べますか？', 'おしょうがつ は なに を たべますか', 'Vous mangez quoi au Nouvel An ?'],
      ['誕生日はいつですか？', 'たんじょうび は いつ ですか', 'C\'est quand, ton anniversaire ?'],
      ['プレゼントは何でしたか？', 'プレゼント は なん でしたか', 'C\'était quoi, ton cadeau ?'],
    ],
    say: [
      ['家族と食べました。', 'かぞく と たべました', 'J\'ai mangé avec ma famille.'],
      ['本をもらいました。', 'ほん を もらいました', 'J\'ai reçu un livre.'],
      ['クリスマスが一番好きです。', 'クリスマス が いちばん すき です', 'Noël est ma fête préférée.'],
    ],
  },
  saisons: {
    group: 'souvenirs', short: 'saisons',
    here: 'Au Japon, parler du temps, c\'est déjà dire bonjour. Regarde par la fenêtre et commence.',
    side: 'l\'été à Kyoto est étouffant et l\'hiver glacial. Tu préfères l\'automne, pour les montagnes rouges. En février, il fait froid, les pruniers fleurissent ; les cerisiers, c\'est plutôt fin mars, début avril.',
    path: 'le temps aujourd\'hui → la saison préférée → pourquoi → ce qu\'il fait à cette saison → comparer avec Kyoto → le mois de février au Japon',
    asks: [
      ['今日の天気はどうですか？', 'きょう の てんき は どう ですか', 'Il fait quel temps aujourd\'hui ?'],
      ['どの季節が好きですか？', 'どの きせつ が すき ですか', 'Tu aimes quelle saison ?'],
      ['冬は寒いですか？', 'ふゆ は さむい ですか', 'Il fait froid en hiver ?'],
      ['夏と冬、どちらが好きですか？', 'なつ と ふゆ、 どちら が すき ですか', 'Tu préfères l\'été ou l\'hiver ?'],
    ],
    say: [
      ['今日は雨です。', 'きょう は あめ です', 'Aujourd\'hui, il pleut.'],
      ['春が一番好きです。', 'はる が いちばん すき です', 'Je préfère le printemps.'],
      ['冬は山へ行きます。', 'ふゆ は やま へ いきます', 'L\'hiver, je vais à la montagne.'],
    ],
  },
}

export const topicOf = (id: string): Topic | undefined => TOPICS[id]

/** Dans l'ordre du fichier. */
export const sujetsOf = (g: TopicGroupId): Scene[] => SUJETS.filter((s) => TOPICS[s.id].group === g)

const at = <T,>(l: T[], n: number): T => l[Math.abs(Math.floor(n) || 0) % l.length]

export function topicStart(s: Scene, seed: number): string {
  const ask = at(TOPICS[s.id].asks, seed)
  return `(Début de la discussion sur le sujet « ${s.title} ». Un petit salut d'ami, puis ouvre tout de suite ce sujet avec une question simple, comme 「${ask[0]}」. Une seule question.)`
}

export const topicStay = (s: Scene): string =>
  `Vous discutez entre amis d'un sujet précis : « ${s.title} » (${s.sub}). Tu ne joues aucun personnage. Réagis à ce qu'il vient de dire, compare avec ta vie à toi, puis creuse CE sujet avec une question précise. Pas de 「いいですね」 tout seul.`

export function topicHow(s: Scene): string {
  const t = TOPICS[s.id]
  return `**Pas de scène, pas de rôle : vous êtes deux amis au téléphone, et aujourd'hui vous parlez de « ${s.title} »** (${s.sub}).
- **Le chemin**, du plus simple au plus personnel : ${t.path}. Avance à son rythme, saute ce qu'il a déjà dit.
- **Ta vie à toi sur ce sujet** (par petites touches, pour qu'il ait de quoi comparer et te poser des questions) : ${t.side}
- **Questions possibles**, à poser telles quelles si elles tombent bien, une à la fois : ${t.asks.map(([jp]) => `「${jp}」`).join('')}. Si tu connais déjà la réponse (§2), ne la redemande pas : pars de là.
- **Fais-le demander aussi** : laisse-lui de temps en temps la place de te poser une question : dis une petite chose surprenante sur toi, et attends.
- S'il part ailleurs, suis-le deux ou trois répliques, puis reviens au sujet par un lien naturel. S'il demande clairement à changer de sujet, change.`
}
