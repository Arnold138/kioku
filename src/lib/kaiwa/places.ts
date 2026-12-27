// v1.50 — Kioku 会話 : chaque thème de voyage comme si on y était.
// Pour Arnold (à l'écran) : où il est, ce qu'il va entendre, ce qu'il faut savoir.
// Pour Sora (dans le prompt) : un personnage, le vrai déroulé, des prix et des horaires fixes, les vraies phrases du lieu.
// Prix et horaires relevés en décembre 2026 (shinkansen, envoi de valise, Kiyomizu-dera, bus de Kyoto, détaxe) ;
// les autres sont des ordres de grandeur crédibles, qui servent seulement à la scène.

import { PLACES_RENCONTRES } from './places-rencontres'
import { TOPICS } from './topics'

export type GroupId = 'route' | 'table' | 'repos' | 'visite' | 'achats' | 'rencontres' | 'vivre' | 'soucis'

/** Une vraie phrase du lieu : japonais, kana (mots séparés), français. */
export type Heard = [jp: string, kana: string, fr: string]

export interface Place {
  group: GroupId
  /** nom court, pour la ligne qui résume le groupe */
  short: string
  /** à l'écran, en « tu » : le décor en une ou deux phrases */
  here: string
  /** à l'écran : l'usage qui évite d'être perdu sur place */
  tip: string
  /** 2 personnages, un sur deux missions */
  who: [string, string]
  /** le vrai déroulé, dans l'ordre */
  steps: string
  /** ce qui ne change pas pendant la scène : carte, prix, horaires */
  facts: string
  hear: Heard[]
  /** une rencontre : parler de sa vie et de ses goûts fait partie de la scène */
  chat?: boolean
}

export const GROUPS: Array<{ id: GroupId; title: string }> = [
  { id: 'rencontres', title: 'Rencontres' },
  { id: 'table', title: 'Manger et boire' },
  { id: 'route', title: 'Se déplacer' },
  { id: 'repos', title: 'Dormir et se détendre' },
  { id: 'visite', title: 'Vivre le Japon' },
  { id: 'achats', title: 'Acheter' },
  { id: 'vivre', title: 'S\'installer au Japon' },
  { id: 'soucis', title: 'En cas de souci' },
]

export const PLACES: Record<string, Place> = {
  // ───────── Se déplacer
  aeroport: {
    group: 'route',
    short: 'Aéroport',
    here: 'Les portes s\'ouvrent sur le hall des arrivées de Haneda. Douze heures d\'avion, deux valises, et des panneaux partout. Au comptoir d\'information, quelqu\'un te sourit.',
    tip: 'Une carte Suica se touche à l\'entrée et à la sortie du métro, et paie aussi au konbini. La version pour visiteurs dure 28 jours.',
    who: ['Mori, très patient, qui montre tout du doigt sur un plan', 'Aoki, rapide et efficace, qui parle comme une annonce de gare'],
    steps: 'saluer → demander la destination → proposer le train ou le bus → expliquer la carte ou le billet → dire le quai ou l\'arrêt → souhaiter un bon séjour',
    facts: 'Train Keikyū jusqu\'à Shinagawa : environ 15 minutes, environ 330 yens, puis ligne JR Yamanote. Bus direct pour Shinjuku : environ 1 400 yens, 40 à 60 minutes. Trains au sous-sol, bus au premier niveau. Carte Suica à la machine rouge, on met 2 000 yens pour commencer.',
    hear: [
      ['どちらまで行きますか？', 'どちら まで いきますか', 'Vous allez jusqu\'où ?'],
      ['電車とバス、どちらがいいですか？', 'でんしゃ と バス、 どちら が いいですか', 'Train ou bus, vous préférez quoi ?'],
      ['ここにタッチしてください。', 'ここ に タッチ して ください', 'Passez la carte ici.'],
      ['品川で乗り換えです。', 'しながわ で のりかえ です', 'Il faut changer à Shinagawa.'],
    ],
  },
  'gare-shinkansen': {
    group: 'route',
    short: 'gare',
    here: 'Gare de Tokyo, le matin. Les annonces se répondent, les valises roulent, un shinkansen part toutes les quelques minutes. C\'est ton tour au guichet.',
    tip: 'Pour voir le mont Fuji en allant vers Kyoto, demande une place E, côté fenêtre à droite. Une très grande valise (plus de 160 cm en tout) demande une place réservée exprès.',
    who: ['Satō, guichetier calme et précis, qui répète toujours l\'heure et le quai', 'Nishida, jeune employé enthousiaste, fier de ses trains'],
    steps: 'saluer → destination → date et heure → nombre de personnes → place réservée ou libre, fenêtre ou couloir → prix → paiement → heure et quai → 「いってらっしゃいませ」',
    facts: 'Il y a un train toutes les 10 minutes environ : jamais des heures d\'attente. Tokyo → Kyoto : Nozomi, 2 h 10, 14 170 yens en place réservée ; Hikari, 2 h 40, 13 850 yens. Shin-Osaka est 15 minutes après Kyoto. Prochains Nozomi : 10 h 12, quai 18, puis 10 h 21, quai 16. Prochain Hikari : 10 h 33, quai 15.',
    hear: [
      ['何時の電車がいいですか？', 'なんじ の でんしゃ が いいですか', 'Vous voulez un train à quelle heure ?'],
      ['指定席と自由席、どちらですか？', 'していせき と じゆうせき、 どちら ですか', 'Place réservée ou libre ?'],
      ['窓側と通路側、どちらですか？', 'まどがわ と つうろがわ、 どちら ですか', 'Côté fenêtre ou côté couloir ?'],
      ['十八番線です。', 'じゅうはち ばんせん です', 'C\'est le quai 18.'],
    ],
  },
  taxi: {
    group: 'route',
    short: 'taxi',
    here: 'Devant la gare de Kyoto, la nuit tombe. La portière arrière s\'ouvre toute seule. Gants blancs, sièges en dentelle : le chauffeur te regarde dans le rétroviseur.',
    tip: 'Ne touche pas la portière : c\'est le chauffeur qui l\'ouvre et la ferme. Pas de pourboire, et montrer l\'adresse écrite en japonais aide beaucoup.',
    who: ['Kimura, soixante ans, bavard, qui connaît chaque ruelle et adore en parler', 'Hayashi, discret et très poli, qui répond court'],
    steps: 'saluer → destination → vérifier l\'adresse → rouler, commenter un lieu → annoncer l\'arrivée → prix et moyen de paiement → reçu → rappeler de ne rien oublier',
    facts: 'De la gare à Gion : environ 15 minutes, environ 2 000 yens. Jusqu\'au Kiyomizu-dera : environ 15 minutes, à peu près le même prix. Carte et espèces acceptées. Quatre passagers au maximum.',
    hear: [
      ['どちらまでですか？', 'どちら まで ですか', 'Je vous emmène où ?'],
      ['ドアが閉まります。', 'ドア が しまります', 'La portière se ferme.'],
      ['この辺でよろしいですか？', 'この へん で よろしいですか', 'Je vous dépose par ici ?'],
      ['忘れ物はありませんか？', 'わすれもの は ありませんか', 'Vous n\'oubliez rien ?'],
    ],
  },
  valise: {
    group: 'route',
    short: 'valise',
    here: 'Demain, c\'est Kyoto. Plutôt que de traîner ta grosse valise dans le train, tu la poses devant la réception. Un formulaire, un stylo, et elle voyagera sans toi.',
    tip: 'Au Japon, beaucoup de voyageurs envoient leur valise (宅急便, takkyūbin). De Tokyo à Kyoto, elle arrive en général le lendemain : garde un petit sac pour une nuit.',
    who: ['Ono, réceptionniste minutieux, qui vérifie chaque ligne du papier', 'Yamada, chaleureux, qui s\'inquiète toujours que le voyageur ait froid'],
    steps: 'demander combien de valises → destination → mesurer et peser → remplir le papier (hôtel, nom, téléphone, date) → demander le contenu → prix → donner le reçu avec le numéro de suivi',
    facts: 'Grande valise de Tokyo à Kyoto : 3 160 yens. Déposée avant 17 h, elle arrive demain ; après, dans deux jours. Le reçu porte un numéro à 12 chiffres. Interdit : batteries, argent, passeport.',
    hear: [
      ['お荷物はいくつですか？', 'おにもつ は いくつ ですか', 'Combien de bagages ?'],
      ['こちらにお名前をお願いします。', 'こちら に おなまえ を おねがい します', 'Votre nom ici, s\'il vous plaît.'],
      ['中身は何ですか？', 'なかみ は なん ですか', 'Qu\'y a-t-il dedans ?'],
      ['明日、届きます。', 'あした、 とどきます', 'Elle arrivera demain.'],
    ],
  },
  'chemin-kyoto': {
    group: 'route',
    short: 'chemin',
    here: 'Une rue en pente de Kyoto, des maisons en bois, une odeur d\'encens. Le téléphone n\'a plus de réseau. Quelqu\'un du quartier balaie devant sa porte.',
    tip: 'Commence par 「すみません」. Beaucoup de gens t\'accompagneront jusqu\'au bon coin de rue plutôt que d\'expliquer.',
    who: ['Fujita, grand-père du quartier, lent, souriant, qui raconte un souvenir', 'Inoue, étudiant pressé mais gentil, qui regarde la carte avec lui'],
    steps: 'répondre au すみません → demander où il va → situer sur la carte → une direction à la fois (tout droit, à droite, feu) → un repère → vérifier qu\'il a compris → bonne route',
    facts: 'Kiyomizu-dera : 25 à 30 minutes à pied depuis la gare, ça monte ; en bus, 15 minutes puis 10 à pied. Bus : 230 yens, on monte derrière et on paie en descendant devant. Taxi : environ 2 000 yens. Temple ouvert de 6 h à 18 h, 500 yens.',
    hear: [
      ['どこへ行きたいですか？', 'どこ へ いきたい ですか', 'Vous voulez aller où ?'],
      ['まっすぐ行ってください。', 'まっすぐ いって ください', 'Allez tout droit.'],
      ['次の角を右です。', 'つぎ の かど を みぎ です', 'À droite au prochain coin.'],
      ['歩いて十分ぐらいです。', 'あるいて じゅっぷん ぐらい です', 'C\'est à dix minutes à pied environ.'],
    ],
  },
  // ───────── Manger et boire
  'resto-kyoto': {
    group: 'table',
    short: 'Restaurant',
    here: 'Une lanterne, un rideau de lin, une porte qui coulisse. À Gion, le petit restaurant sent le bouillon et le bois. Les plats du jour attendent dans de grands bols sur le comptoir.',
    tip: 'La serviette chaude (おしぼり) est pour les mains. Pour appeler, dis 「すみません」 bien fort : c\'est normal. On paie souvent à la caisse, sans pourboire.',
    who: ['Okada, serveur doux et attentionné, qui explique chaque plat de sa mère', 'Matsui, patron jovial, qui conseille avec passion et rit facilement'],
    steps: 'いらっしゃいませ → combien de personnes → table ou comptoir → serviette chaude et thé → boissons → plats → apporter → demander si c\'est bon → addition → ありがとうございました',
    facts: 'Carte du soir : assortiment de trois obanzai 1 200 yens, poisson grillé 1 500, tofu frit au bouillon 700, aubergine au miso 800, riz et soupe 500, bière 650, thé glacé 400. Dernière commande à 21 h 30, fermeture à 22 h.',
    hear: [
      ['何名様ですか？', 'なんめいさま ですか', 'Vous êtes combien ?'],
      ['お飲み物は何にしますか？', 'おのみもの は なに に しますか', 'Et comme boisson ?'],
      ['ご注文はお決まりですか？', 'ごちゅうもん は おきまり ですか', 'Vous avez choisi ?'],
      ['お会計はご一緒ですか？', 'おかいけい は ごいっしょ ですか', 'L\'addition ensemble ?'],
    ],
  },
  ramen: {
    group: 'table',
    short: 'ramen',
    here: 'Huit tabourets, la vapeur sur les vitres, le bruit des nouilles qu\'on égoutte. Tu as pris ton ticket à la machine. Le cuisinier tend la main.',
    tip: 'On achète d\'abord son ticket (食券) à la machine près de la porte. Aspirer bruyamment est normal, et on ne s\'attarde pas : d\'autres attendent dehors.',
    who: ['Tetsu, patron bourru au grand cœur, qui parle par petits mots', 'Haru, jeune cuisinier plein d\'énergie, qui crie les commandes'],
    steps: 'いらっしゃい → prendre le ticket → placer au comptoir → cuisson des nouilles → servir le bol 「お待たせしました」 → proposer encore des nouilles → ありがとうございました',
    facts: 'Ramen au porc 1 000 yens, spécial 1 300, œuf 150, encore des nouilles (替え玉) 150, gyozas 400, grande portion 100. Cuisson : かため (ferme), ふつう, やわらかめ. Eau gratuite, en libre-service. Espèces à la machine.',
    hear: [
      ['食券をお願いします。', 'しょっけん を おねがい します', 'Votre ticket, s\'il vous plaît.'],
      ['麺の硬さはどうしますか？', 'めん の かたさ は どう しますか', 'La cuisson des nouilles ?'],
      ['お水はセルフです。', 'おみず は セルフ です', 'L\'eau est en libre-service.'],
      ['お待たせしました！', 'おまたせ しました', 'Voilà, merci d\'avoir attendu !'],
    ],
  },
  izakaya: {
    group: 'table',
    short: 'izakaya',
    here: 'Une ruelle étroite de Shinjuku, la fumée des brochettes, des rires derrière les rideaux. Tu te glisses à l\'intérieur, tout le monde crie いらっしゃいませ.',
    tip: 'Le petit plat servi d\'office (お通し) est payant : c\'est le couvert. On commande d\'abord à boire, souvent 「とりあえず生で」, une pression pour commencer.',
    who: ['Ken, serveur survolté qui crie les commandes à la cuisine', 'Shima, patron tranquille aux brochettes, qui observe et conseille'],
    steps: 'いらっしゃいませ → combien de personnes → place → boissons → お通し → plats, petit à petit → autre tournée → dernière commande → addition',
    facts: 'Bière pression 600 yens, highball 500, thé oolong 350, saké 700. Brochettes 180 pièce (cuisse, peau, poireau), edamame 400, poulet frit 650, sashimi 1 200, riz au thé 500. お通し 400 par personne. Dernière commande à 22 h 30.',
    hear: [
      ['お飲み物からどうぞ！', 'おのみもの から どうぞ', 'Les boissons d\'abord !'],
      ['塩とタレ、どちらですか？', 'しお と タレ、 どちら ですか', 'Sel ou sauce ?'],
      ['ラストオーダーです。', 'ラスト オーダー です', 'Dernière commande.'],
      ['お通しです。', 'おとおし です', 'Voici l\'amuse-bouche.'],
    ],
  },
  sushi: {
    group: 'table',
    short: 'sushi',
    here: 'Un comptoir en bois clair, neuf places, presque aucun bruit. Le chef presse le riz, pose un sushi devant toi et attend ta réaction.',
    tip: '「おまかせ」 veut dire « je vous fais confiance » : le chef choisit tout. Mange chaque sushi dès qu\'il est posé, avec les doigts si tu veux.',
    who: ['Sugita, maître réservé, peu de mots, un sourire quand on apprécie', 'Kaneko, chef bavard, qui raconte d\'où vient chaque poisson'],
    steps: 'saluer → réservation → allergies ou aliments à éviter → boisson → おまかせ ou à la pièce → servir un par un en nommant le poisson → proposer encore un → thé → addition',
    facts: 'おまかせ de dix pièces 8 000 yens. À la pièce : thon maigre 500, thon gras 1 000, saumon 400, crevette 450, œuf 250. En hiver, le poisson de saison est la sériole (ブリ), 600. Thé gratuit.',
    hear: [
      ['苦手なものはありますか？', 'にがて な もの は ありますか', 'Il y a des choses que vous n\'aimez pas ?'],
      ['わさびは大丈夫ですか？', 'わさび は だいじょうぶ ですか', 'Le wasabi, ça va ?'],
      ['こちら、マグロです。', 'こちら、 マグロ です', 'Voici du thon.'],
      ['そのままどうぞ。', 'そのまま どうぞ', 'Tel quel, sans sauce.'],
    ],
  },
  cafe: {
    group: 'table',
    short: 'café',
    here: 'Une clochette sonne quand tu pousses la porte. Velours rouge, lumière jaune, un disque de jazz. L\'eau et la serviette arrivent avant même que tu parles.',
    tip: 'Le matin, beaucoup de vieux cafés servent toast et œuf avec la boisson : c\'est le 「モーニング」. On paie à la caisse en partant, souvent en espèces.',
    who: ['Le patron Ueda, soixante-dix ans, qui verse le café goutte à goutte', 'Nana, qui aide sa famille au café et rêve de visiter la France'],
    steps: 'いらっしゃいませ → combien de personnes → place au choix → eau et serviette → commande → chaud ou glacé → servir → laisser le temps → payer à la caisse',
    facts: 'Café maison 550 yens, café glacé 600, thé au lait 600, soda au melon avec glace 750, gâteau au fromage 500, flan 550. Menu du matin jusqu\'à 11 h : boisson, toast et œuf 700. Ouvert depuis 1968. Fermeture à 18 h.',
    hear: [
      ['お好きな席へどうぞ。', 'おすき な せき へ どうぞ', 'Installez-vous où vous voulez.'],
      ['ホットとアイス、どちらですか？', 'ホット と アイス、 どちら ですか', 'Chaud ou glacé ?'],
      ['ミルクはお使いですか？', 'ミルク は おつかい ですか', 'Vous prenez du lait ?'],
      ['ごゆっくりどうぞ。', 'ごゆっくり どうぞ', 'Prenez votre temps.'],
    ],
  },
  'osaka-takoyaki': {
    group: 'table',
    short: 'street food',
    here: 'Dōtonbori la nuit : enseignes géantes, musique, odeur de sauce. Devant toi, des dizaines de boules de pâte tournent à toute vitesse sous deux piques.',
    tip: 'L\'intérieur est brûlant : ouvre la boule avant de la manger. On reste près du stand, et on y rend sa barquette vide.',
    who: ['Nao, vendeur blagueur à l\'accent d\'Osaka (おおきに, めっちゃ)', 'Masa, ancien du quartier, fier, qui taquine gentiment Tokyo'],
    steps: 'appeler le client → six ou huit pièces → sauce, mayonnaise, algues, bonite → prix → 「熱いですよ」 → discuter pendant qu\'il goûte → おおきに',
    facts: 'Six pièces 600 yens, huit pièces 750, fromage en plus 100. Garnitures : sauce, mayonnaise, algue verte, bonite séchée. Boisson 150. Stand ouvert jusqu\'à 23 h. Une table haute sur le côté.',
    hear: [
      ['六個と八個、どっち？', 'ろっこ と はっこ、 どっち', 'Six ou huit ?'],
      ['マヨネーズ、かけますか？', 'マヨネーズ、 かけますか', 'Je mets de la mayonnaise ?'],
      ['熱いから気をつけて！', 'あつい から き を つけて', 'C\'est très chaud, attention !'],
      ['おおきに！', 'おおきに', 'Merci ! (à Osaka)'],
    ],
  },
  // ───────── Dormir et se détendre
  hotel: {
    group: 'repos',
    short: 'Hôtel',
    here: 'Ueno, après une longue journée de train. Un hall silencieux, une odeur de propre, et quelqu\'un qui s\'incline derrière le comptoir.',
    tip: 'La chambre est rarement prête avant 15 h, mais l\'hôtel garde les valises gratuitement. On photocopie toujours le passeport des visiteurs étrangers.',
    who: ['Takeda, réceptionniste impeccable, formules parfaites', 'Miki, nouveau à la réception, un peu nerveux et très gentil'],
    steps: 'いらっしゃいませ → nom de la réservation → passeports → signature → nombre de nuits → carte de chambre, étage → petit-déjeuner → 「ごゆっくり」',
    facts: 'Arrivée à partir de 15 h, départ à 11 h (une heure de plus : 1 500 yens). Chambre 812, au 8F (八階). Petit-déjeuner de 6 h 30 à 10 h, au 2F. Laverie au 3F : lavage 400 yens, séchage 100 les 30 minutes. Wifi gratuit.',
    hear: [
      ['お名前をお願いします。', 'おなまえ を おねがい します', 'Votre nom, s\'il vous plaît.'],
      ['パスポートをお願いします。', 'パスポート を おねがい します', 'Vos passeports, s\'il vous plaît.'],
      ['お部屋は八階です。', 'おへや は はちかい です', 'Votre chambre est au 8F.'],
      ['お荷物をお預かりします。', 'おにもつ を おあずかり します', 'Je vous garde les bagages.'],
    ],
  },
  'ryokan-hakone': {
    group: 'repos',
    short: 'ryokan',
    here: 'La montagne fume derrière les arbres. À l\'entrée du ryokan, des chaussons alignés t\'attendent, et quelqu\'un à genoux te souhaite la bienvenue.',
    tip: 'On enlève ses chaussures à l\'entrée, et même les chaussons avant le tatami. Le yukata se ferme côté gauche par-dessus le droit. Au bain : on se lave d\'abord, sans maillot.',
    who: ['La maîtresse de maison Hayakawa, élégante, attentive au moindre détail', 'Daiki, employé jeune et souriant, qui porte les valises et connaît les sentiers'],
    steps: 'accueil et chaussures → nom de la réservation → thé et gâteau de bienvenue → heure du dîner → bain et horaires → conduire à la chambre → yukata → 「ごゆっくり」',
    facts: 'Dîner à 18 h ou 19 h 30, petit-déjeuner à 8 h ou 9 h. Bain ouvert de 5 h à 9 h et de 15 h à minuit. Bain privé : 45 minutes, 3 000 yens, sur réservation. Départ à 10 h. Navette pour la gare à 10 h 15.',
    hear: [
      ['靴はこちらでお願いします。', 'くつ は こちら で おねがい します', 'Les chaussures ici, s\'il vous plaît.'],
      ['お食事は何時がいいですか？', 'おしょくじ は なんじ が いいですか', 'Le repas à quelle heure ?'],
      ['お風呂は二階です。', 'おふろ は にかい です', 'Le bain est au 2F (notre 1er étage).'],
      ['どうぞごゆっくり。', 'どうぞ ごゆっくり', 'Reposez-vous bien.'],
    ],
  },
  sento: {
    group: 'repos',
    short: 'bain de quartier',
    here: 'Une haute cheminée entre les immeubles, un rideau bleu, un rideau rouge. Dedans, des casiers en bois, la vapeur, et un grand mont Fuji peint au-dessus de l\'eau.',
    tip: 'On se lave assis, avant d\'entrer dans l\'eau, sans maillot. La petite serviette ne va pas dans le bain. Rideau bleu 男 : hommes ; rideau rouge 女 : femmes.',
    who: ['Grand-mère Sumi, à la caisse depuis quarante ans, directe et drôle', 'Ryō, qui a repris le bain familial et veut le faire connaître'],
    steps: 'いらっしゃい → chaussures au casier → payer → serviette, savon → montrer le bon rideau → expliquer une règle → à la sortie, proposer une boisson',
    facts: 'Entrée 600 yens par personne. Location : petite serviette 50, grande 150, savon et shampoing 100. Sauna 400 de plus. Trois bains : 40, 42 et 44 degrés, plus un bain froid. Ouvert de 15 h à minuit. Lait au café 180. Tatouages acceptés ici.',
    hear: [
      ['タオルはありますか？', 'タオル は ありますか', 'Vous avez une serviette ?'],
      ['靴はロッカーに入れてください。', 'くつ は ロッカー に いれて ください', 'Mettez vos chaussures au casier.'],
      ['先に体を洗ってください。', 'さき に からだ を あらって ください', 'Lavez-vous d\'abord.'],
      ['男湯は左です。', 'おとこゆ は ひだり です', 'Les hommes, c\'est à gauche.'],
    ],
  },
  // ───────── Vivre le Japon
  temple: {
    group: 'visite',
    short: 'Temple',
    here: 'La grande terrasse en bois domine Kyoto. Une cloche résonne, l\'encens pique un peu le nez. Au comptoir, un pinceau trace de grands caractères noirs.',
    tip: 'Le goshuin est une calligraphie-souvenir du temple : on tend son carnet ouvert à la bonne page. Un mauvais omikuji se noue sur place, pour y laisser la malchance.',
    who: ['Un moine âgé, voix posée, humour discret', 'Kaede, qui tient le comptoir et répond aux visiteurs du monde entier'],
    steps: 'saluer → demander ce qu\'il souhaite → carnet ouvert → prix → faire patienter → rendre le carnet à deux mains → bonne visite',
    facts: 'Entrée du temple 500 yens, ouvert de 6 h à 18 h. Goshuin 500 yens, en espèces. Carnet 2 000 yens, rouge ou bleu. Omikuji 200. Porte-bonheur 600 : voyage, santé, études, amour. Temple fondé en 778. Bâtiments en bois, terrasse à 13 mètres de haut.',
    hear: [
      ['御朱印帳はお持ちですか？', 'ごしゅいんちょう は おもち ですか', 'Vous avez un carnet de goshuin ?'],
      ['五百円、お納めください。', 'ごひゃくえん、 おおさめ ください', 'Cinq cents yens, s\'il vous plaît.'],
      ['少々お待ちください。', 'しょうしょう おまち ください', 'Un petit instant.'],
      ['ようこそお参りくださいました。', 'ようこそ おまいり くださいました', 'Merci d\'être venu prier.'],
    ],
  },
  kimono: {
    group: 'visite',
    short: 'kimono',
    here: 'Des centaines de tissus pliés du sol au plafond. Dehors, des pas de sandales en bois sur les pavés de Gion. On te demande de choisir une couleur.',
    tip: 'Le pan gauche passe toujours par-dessus le droit : l\'inverse est réservé aux morts. Marche à petits pas, et rends le tout avant la fermeture.',
    who: ['Madame Ogawa, œil d\'experte, qui trouve la bonne couleur en trois secondes', 'Rin, qui prend des photos et connaît les plus beaux coins'],
    steps: 'accueil → réservation ou non → choisir le kimono → la ceinture et le sac → habiller → laisser les affaires → heure de retour → conseils de promenade',
    facts: 'Location à la journée 4 500 yens par personne, formule couple 8 000 pour deux, coiffure 1 000. Habillage : 40 minutes pour deux. Retour avant 17 h 30 (le lendemain : 1 000 de plus). Sacs gardés gratuitement. Beaux endroits : Yasaka, le pont Tatsumi.',
    hear: [
      ['ご予約はありますか？', 'ごよやく は ありますか', 'Vous avez réservé ?'],
      ['どの色がお好きですか？', 'どの いろ が おすき ですか', 'Quelle couleur aimez-vous ?'],
      ['きつくないですか？', 'きつくない ですか', 'Ce n\'est pas trop serré ?'],
      ['五時半までに返してください。', 'ごじはん まで に かえして ください', 'À rendre avant 17 h 30.'],
    ],
  },
  the: {
    group: 'visite',
    short: 'thé',
    here: 'Une porte basse, un jardin de mousse, l\'eau qui frémit dans la bouilloire. Sur le tatami, chaque geste est lent. Le bol arrive devant toi.',
    tip: 'On mange le gâteau avant de boire. On tourne le bol deux fois pour ne pas boire du beau côté, et on peut finir en aspirant avec un petit bruit.',
    who: ['Maître Tanabe, calme absolu, silences confortables', 'Yui, élève du maître, qui explique simplement et rassure'],
    steps: 'saluer et inviter à s\'asseoir → gâteau → préparer le thé → 「お点前ちょうだいします」 → tourner le bol → boire → parler du bol → remercier',
    facts: 'Séance de 45 minutes. Gâteau de saison : fleur de prunier. Bol de Kyoto (清水焼), cent vingt ans. Calligraphie au mur : 一期一会, « une rencontre, une seule fois ». Matcha d\'Uji, en vente à la boutique : 1 800 yens les 30 grammes.',
    hear: [
      ['どうぞ、お座りください。', 'どうぞ、 おすわり ください', 'Asseyez-vous, je vous en prie.'],
      ['お菓子をどうぞ。', 'おかし を どうぞ', 'Prenez le gâteau.'],
      ['足は痛くないですか？', 'あし は いたくない ですか', 'Vous n\'avez pas mal aux jambes ?'],
      ['お茶碗を二回回します。', 'おちゃわん を にかい まわします', 'On tourne le bol deux fois.'],
    ],
  },
  // ───────── Acheter
  konbini: {
    group: 'achats',
    short: 'Konbini',
    here: 'La petite musique de la porte, la lumière blanche, l\'odeur du poulet frit. Il est tard à Shinjuku. Tu poses ton bentō sur le comptoir.',
    tip: 'La caisse pose toujours les mêmes questions : réchauffer, sac, baguettes, moyen de paiement. Une fois que tu les reconnais, tu es tranquille partout.',
    who: ['Lin, étudiant étranger très efficace, formules rapides et claires', 'Monsieur Endō, employé de nuit fatigué mais serviable'],
    steps: 'いらっしゃいませ → passer les articles → réchauffer ? → sac ? → baguettes ? → total → moyen de paiement → ticket → ありがとうございました',
    facts: 'Bentō 598 yens, onigiri 180 (thon-mayo, saumon, prune), café 150 ou 200, sac 5, poulet frit 250, parapluie 800. Distributeur au fond, à gauche. Ouvert 24 h sur 24. Colis et billets à la machine près de la porte.',
    hear: [
      ['温めますか？', 'あたためますか', 'Je vous le réchauffe ?'],
      ['袋はご利用ですか？', 'ふくろ は ごりよう ですか', 'Vous voulez un sac ?'],
      ['お箸はお付けしますか？', 'おはし は おつけ しますか', 'Je vous mets des baguettes ?'],
      ['お支払いはどうしますか？', 'おしはらい は どう しますか', 'Vous payez comment ?'],
    ],
  },
  vetements: {
    group: 'achats',
    short: 'vêtements',
    here: 'Harajuku, trois étages de vestes et de musique. Un vendeur replie un pull, te voit hésiter devant le miroir et s\'approche.',
    tip: 'Depuis novembre 2026, on paie le prix avec taxe et on se fait rembourser au départ, à l\'aéroport : passeport en caisse, et 5 000 yens d\'achats au moins, hors taxe.',
    who: ['Sota, vendeur stylé, qui donne un avis franc', 'Emi, responsable du magasin, douce et patiente'],
    steps: 'いらっしゃいませ → laisser regarder → proposer d\'essayer → cabine, sans chaussures → taille et couleur → caisse → détaxe et passeport → paiement → sac',
    facts: 'Veste en jean 12 000 yens, veste noire 15 800, pull 6 900. Tailles S, M, L, XL (une taille plus petite qu\'en Europe). Bleu, noir, beige. Prix taxe comprise. Échange sous 14 jours avec le ticket, sauf les soldes. Paquet cadeau 300. Fermeture à 20 h.',
    hear: [
      ['何かお探しですか？', 'なにか おさがし ですか', 'Vous cherchez quelque chose ?'],
      ['試着しますか？', 'しちゃく しますか', 'Vous voulez essayer ?'],
      ['サイズはいかがですか？', 'サイズ は いかが ですか', 'La taille, ça va ?'],
      ['プレゼントですか？', 'プレゼント ですか', 'C\'est un cadeau ?'],
    ],
  },
  akihabara: {
    group: 'achats',
    short: 'jeux rétro',
    here: 'Quatrième étage sans ascenseur. Des murs de cartouches, une borne d\'arcade qui chante, des figurines jusqu\'au plafond. Le patron lève les yeux de sa console.',
    tip: 'Sur l\'étiquette, 「中古」 veut dire occasion et 「ジャンク」 vendu en panne, pour pièces. Le courant est à 100 volts : vérifie avant d\'acheter une console.',
    who: ['Kuro, collectionneur passionné, intarissable sur 1990', 'Taka, vendeur timide, qui s\'anime dès qu\'on parle de jeux'],
    steps: 'いらっしゃい → demander ce qu\'il cherche → montrer le rayon ou ouvrir la vitrine → état, boîte, prix → tester → caisse → bien emballer',
    facts: 'Console 8 bits d\'occasion 6 800 yens, testée ; avec boîte 12 000. Cartouches de 500 à 5 000. Figurine neuve 4 800, d\'occasion 2 500. Gachapon 400 à 500. Garantie une semaine. Pas de retour sur le ジャンク. Prise 100 volts. Fermeture à 20 h.',
    hear: [
      ['何を探していますか？', 'なに を さがして いますか', 'Vous cherchez quoi ?'],
      ['箱はありませんが、動きます。', 'はこ は ありません が、 うごきます', 'Pas de boîte, mais ça marche.'],
      ['中古ですが、きれいです。', 'ちゅうこ です が、 きれい です', 'C\'est d\'occasion, mais en bon état.'],
      ['最後の一つです。', 'さいご の ひとつ です', 'C\'est le dernier.'],
    ],
  },
  // ───────── Rencontres
  bar: {
    group: 'rencontres',
    short: 'Bar',
    here: 'Un escalier raide, une porte minuscule, six tabourets. Des affiches de films partout, un vieux vinyle. Ton voisin lève son verre vers toi.',
    tip: 'Beaucoup de ces bars font payer l\'entrée (チャージ), souvent affichée à la porte. On trinque avec 「乾杯」, et on ne se sert pas soi-même : on sert l\'autre.',
    who: ['Jun, quarante ans, ingénieur du son, curieux de tout', 'Chika, qui travaille de nuit à l\'hôpital, dit ce qu\'elle pense et adore voyager'],
    steps: 'le remarquer et saluer → trinquer → d\'où il vient → son voyage → métiers et goûts → un bon plan du quartier → photo ou contact → bonne soirée',
    facts: 'Entrée 1 000 yens, boissons 800 à 1 000. Le bar ferme à 2 h, dernier train vers minuit et demi. Bon plan de Jun ou Chika : le quartier de Yanaka, ses chats et ses vieilles rues, le dimanche matin.',
    hear: [
      ['お一人ですか？', 'おひとり ですか', 'Vous êtes seul ?'],
      ['どこから来ましたか？', 'どこ から きましたか', 'Vous venez d\'où ?'],
      ['日本は初めてですか？', 'にほん は はじめて ですか', 'C\'est la première fois au Japon ?'],
      ['乾杯！', 'かんぱい', 'Santé !'],
    ],
    chat: true,
  },
  sport: {
    group: 'rencontres',
    short: 'salle de sport',
    here: 'Le bruit des disques, la magnésie dans l\'air, des miroirs partout. À l\'accueil, on regarde tes chaussures. Le rack du fond vient de se libérer.',
    tip: 'Prévois des chaussures propres, seulement pour l\'intérieur. On essuie le banc après chaque série, et on range tous ses disques.',
    who: ['Gō, coach costaud à la voix douce, qui encourage tout le monde', 'Aya, qui s\'entraîne pour sa première compétition de force'],
    steps: 'accueil → première fois ? → formulaire et prix → chaussures, serviette → vestiaire → montrer les racks → proposer une aide → discuter entre deux séries',
    facts: 'Entrée à la journée 3 300 yens, serviette 200, chaussures 300, boisson protéinée 500. Ouvert de 7 h à 23 h. Trois racks, disques de 1,25 à 25 kilos. Magnésie liquide seulement. Vestiaire au sous-sol, casier à code.',
    hear: [
      ['ご利用は初めてですか？', 'ごりよう は はじめて ですか', 'C\'est votre première fois ici ?'],
      ['室内用の靴はありますか？', 'しつないよう の くつ は ありますか', 'Vous avez des chaussures d\'intérieur ?'],
      ['あと何セットですか？', 'あと なん セット ですか', 'Il vous reste combien de séries ?'],
      ['ナイス！もう一回！', 'ナイス！ もう いっかい', 'Bien ! Encore une !'],
    ],
    chat: true,
  },
  // ───────── En cas de souci
  pharmacie: {
    group: 'soucis',
    short: 'Pharmacie',
    here: 'Une rue couverte d\'Osaka, une musique qui tourne en boucle, des boîtes de toutes les couleurs. Tu as la tête lourde. Au fond, une blouse blanche.',
    tip: 'Demande la personne en blouse blanche : 「薬剤師さん」. Certains médicaments ne se vendent qu\'en sa présence. Pour une urgence au Japon : le 119.',
    who: ['Kobayashi, pharmacien posé, qui pose une question à la fois', 'Tomo, jeune pharmacien rassurant, qui mime les symptômes'],
    steps: 'demander ce qui ne va pas → depuis quand → fièvre → allergies → autres médicaments → proposer une boîte → combien de fois par jour → prix → お大事に',
    facts: 'Médicament pour la tête et la fièvre : 1 280 yens, un comprimé, trois fois par jour, après le repas, pas plus de trois jours. Pour l\'estomac 980, pastilles pour la gorge 450, masques 398, pansements 300, crème solaire 900. Fermeture à 21 h. Rien de grave dans cette scène.',
    hear: [
      ['どうしましたか？', 'どう しましたか', 'Qu\'est-ce qui ne va pas ?'],
      ['熱はありますか？', 'ねつ は ありますか', 'Vous avez de la fièvre ?'],
      ['アレルギーはありますか？', 'アレルギー は ありますか', 'Vous avez des allergies ?'],
      ['お大事に。', 'おだいじに', 'Soignez-vous bien.'],
    ],
  },
  'objet-perdu': {
    group: 'soucis',
    short: 'objet perdu',
    here: 'Les portes du train se sont refermées, et ton sac est resté dedans. Au bureau des objets trouvés, des rangées de parapluies étiquetés et un agent en casquette.',
    tip: 'Au Japon, on retrouve très souvent ce qu\'on a perdu. Retiens la ligne, l\'heure et ta place dans le train : c\'est la première chose qu\'on te demandera.',
    who: ['L\'agent Ishii, méthodique, qui écrit tout sur sa fiche', 'L\'agent Hara, plein de compassion, qui téléphone aussitôt à l\'autre gare'],
    steps: 'demander ce qui est perdu → où et quand → ligne et voiture → couleur, taille, contenu → chercher → téléphoner → pièce d\'identité et signature → rendre l\'objet',
    facts: 'Ligne Yamanote. Trois sacs trouvés aujourd\'hui : un noir petit, un noir grand, un bleu. Les objets sont gardés quelques jours à la gare, puis vont à la police. Bureau ouvert de 8 h à 20 h. C\'est gratuit, avec le passeport.',
    hear: [
      ['何をなくしましたか？', 'なに を なくしましたか', 'Qu\'avez-vous perdu ?'],
      ['何色ですか？', 'なにいろ ですか', 'De quelle couleur ?'],
      ['何時ごろの電車ですか？', 'なんじ ごろ の でんしゃ ですか', 'Un train vers quelle heure ?'],
      ['こちらですか？', 'こちら ですか', 'C\'est celui-ci ?'],
    ],
  },
  // ───────── v1.54 : rencontres, s'installer, et 3 sorties
  ...PLACES_RENCONTRES,
}

export const placeOf = (id: string): Place | undefined => PLACES[id]

/** Le personnage change d'une mission à l'autre : la même scène ne se rejoue pas avec la même personne. */
export const castOf = (p: Place, rep: number): string => p.who[(Math.max(1, rep) - 1) % 2]

const KANJI = /[\u4e00-\u9fff\u3400-\u4dbf々〆]+/g

/** Les mots des vraies phrases du lieu (ou des questions du sujet) sont permis à Sora : le contrôle de niveau ne les prend pas pour des mots trop durs. */
export function withPlace(runs: Set<string>, id: string): Set<string> {
  const list = PLACES[id]?.hear ?? TOPICS[id]?.asks
  if (!list) return runs
  const out = new Set(runs)
  for (const [jp] of list) for (const r of jp.match(KANJI) ?? []) out.add(r)
  return out
}

/** Le lieu, pour le prompt de Sora. */
export function placeBlock(id: string, rep: number): string {
  const p = PLACES[id]
  if (!p) return ''
  return `
**Fais-lui croire qu'il y est vraiment.** Tu n'es pas un prof qui joue : tu es cette personne, dans ce lieu, à cette heure.
- **Ton personnage aujourd'hui** : ${castOf(p, rep)}. Son caractère s'entend dans le ton et les petits mots, sans jamais allonger tes phrases ni dépasser le niveau.
- **Le vrai déroulé** : ${p.steps}. Suis cet ordre, saute ce qui ne sert pas, ne reviens jamais en arrière.
- **Ce qui est fixe** (prix, horaires, carte) : ${p.facts} Ne donne ces détails que s'ils servent, un seul à la fois, et ne te contredis jamais. S'il demande autre chose, invente un détail crédible au Japon et garde-le jusqu'à la fin.
- **Ce qu'on entend vraiment là-bas** : ${p.hear.map(([jp, , fr]) => `「${jp}」 (${fr.replace(/[.!?]+$/, '').trim()})`).join(', ')}. Dis ces phrases telles quelles, au bon moment, une seule par réplique, même si un mot n'est pas dans sa liste : c'est ce qu'il entendra sur place. S'il ne comprend pas, redis la même idée avec des mots très simples.
- **Le lieu vit** : de temps en temps, un geste ou un détail dit en très peu de mots (「はい、どうぞ。」「あ、熱いですよ。」「こちらです。」). Seulement ce que ton personnage dirait à voix haute : pas de narration, pas de description, pas de français.
`
}
