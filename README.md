# Kioku 記憶

Flashcards de japonais avec **répétition espacée** (comme Anki), une interface épurée, une progression motivante (série de jours, XP, niveaux, trophées, niveau de japonais estimé) et une **synchronisation téléphone ↔ PC**.

Application web installable (PWA), hébergée gratuitement sur **GitHub Pages**. Elle fonctionne aussi **hors ligne**.

## Nouveautés de la version 1.79 — Messages : des corrections qu'on comprend

- **Rōmaji, Kana, Kanji et Français, toujours visibles en haut des messages.** Un toucher change toute la conversation.
- **Une correction ne prend plus qu'un mot.** Sous ta bulle, il y a juste « Faute ». Touche-le : un panneau s'ouvre avec ta phrase, la bonne phrase et l'explication.
- **Tu vois où est ta faute.** Le mot faux est souligné dans ta bulle, et un mot oublié laisse un trait à sa place.
- **Plus de japonais sans rōmaji dans les explications.** Chaque mot japonais cité est écrit en rōmaji, avec l'écriture japonaise à côté.
- **Un rōmaji lisible.** Les mots sont séparés (« kyou wa rokuji ni okimashita »), les heures et les nombres sont lus en entier, et は se lit « wa » quand c'est la particule. Cela vaut aussi quand tu parles avec Sora à voix haute.
- **Une longue phrase ne sort plus de l'écran.**

**À savoir** : un kanji rare ou un prénom peut encore rester en japonais au milieu du rōmaji.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.79` prise au premier lancement.

## Nouveautés de la version 1.78 — Sora te dit pourquoi

- **Chaque faute entendue est expliquée, en deux ou trois phrases.** Sora te dit ce que ta phrase veut vraiment dire, ou pourquoi elle ne va pas, puis le bon bout de phrase. Ensuite, la conversation continue.
- **Une astuce pour retenir**, quand il y en a une qui correspond : « に, c'est une flèche : elle montre où tu arrives. » Les astuces sont écrites et relues d'avance, Sora n'en invente pas. À voix haute, chacune est dite une seule fois par conversation.
- **Tu ne répètes presque plus.** Seulement après une grosse erreur dans une longue phrase, et une seule fois. Ensuite, Sora reprend, sans attendre « c'est bon ».
- **« Comment on dit… ? »** : Sora te donne la phrase, sans te demander de la répéter. Si tu veux t'entraîner, dis « fais-moi répéter ».
- **Le correcteur est plus attentif** : il relit chaque mot (forme du verbe, mot de question, ordre des mots) avant de dire que ta phrase est bonne.
- **Une phrase pouvait passer sans être vérifiée**, quand le correcteur répondait juste après Sora : c'est réparé.

**À savoir** : une vraie faute dans une phrase courte ne t'arrête plus, mais elle compte toujours comme une phrase fausse. L'astuce est aussi écrite dans le bilan et, en mode Messages, sous ta bulle. Le bouton « Explique » marche comme avant.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.78` prise au premier lancement.

## Nouveautés de la version 1.77 — Des corrections à la bonne mesure

- **Une petite faute = une petite remarque.** Une particule oubliée ou fausse, un mot qui manque : Sora te le dit en une phrase (« N'oublie pas la particule を »), puis répond à ce que tu as raconté. Tu ne redis rien.
- **Sora s'arrête seulement pour une vraie faute** : on ne comprend pas ta phrase, elle dit autre chose, ou sa grammaire ne tient pas. Cela remplace « reprise à chaque erreur » (v1.50.1).
- **Trois phrases, une seule fausse ?** Tu ne redis que celle-là, en deux essais au plus.
- **Une petite faute ne rend plus ta phrase fausse.** Dans ton pourcentage de phrases justes, elle compte pour un quart de faute, et elle ne fait plus baisser la difficulté.
- **Ta note juge toute la phrase.** Une phrase longue et claire avec une particule oubliée reste une bonne phrase.
- **« En progrès », sous ta note** : ce que tu fais mieux que dans tes notes d'avant, avec une phrase de ta conversation.

**À savoir** : en mode Messages, la discussion ne s'arrêtait déjà pas ; quand la faute est petite, la correction sous ta bulle dit maintenant « Petite faute ». Un を oublié dans une phrase polie est maintenant signalé (avant, il était accepté). Si Sora t'a déjà répondu quand la faute est trouvée, il la dit au début de sa réplique suivante. Tes anciennes notes ne changent pas.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.77` prise au premier lancement.

## Nouveautés de la version 1.76 — Les thèmes de Sora en dessins

- **Fini la longue liste de textes.** Sous « Discussion libre », trois boutons : **Voyage**, **Discuter** et **Jouer**. C'est pareil à voix haute et en mode Messages.
- **Un petit dessin par situation** : un bol de ramen pour manger, un train pour se déplacer, un torii pour vivre le Japon.
- **Touche un dessin** pour voir ses thèmes, chacun avec son icône et un nom court. Touche un thème, et ta mission s'ouvre comme avant.
- **Une conversation écrite en cours** se repère au point bleu (en mode Messages), sur le bouton, sur le dessin et sur le thème.
- **Le carnet et tes notes** sont deux petits boutons ; celui des notes montre la dernière et celles en attente.

**Ce qui ne change pas** : les 39 thèmes de voyage, les 14 sujets, les jeux, les missions et tes répétitions déjà faites. Les dessins pèsent environ 20 Ko, se chargent seulement avec l'écran de Sora et marchent sans réseau.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.76` prise au premier lancement.

## Nouveautés de la version 1.75 — Sora par messages

- **« À voix haute » ou « Messages », en haut de l'écran de Sora.** En mode Messages, tu écris à Sora sans un bruit, sur un écran qui ressemble aux Messages de l'iPhone. Ton choix est gardé pour la prochaine fois.
- **Tout ce que tu fais à la voix marche aussi par écrit** : discussion libre, sujets, réservations et thèmes de voyage, jeux, ton niveau, tes points faibles, le carnet, le bilan, la note et les cartes.
- **Un vocal, comme à un ami.** Touche le micro, parle, envoie (1 minute au plus). Sora te répond par écrit.
- **Une faute est corrigée sous ta bulle**, avec la bonne phrase et pourquoi, et la discussion continue. « Ce n'est pas une faute » (ou « Garder ma phrase ») l'enlève aussi du bilan et de tes cartes.
- **Touche un mot de Sora** pour voir son sens. La traduction est dans chaque bulle de Sora (ou derrière « Traduire », si tu choisis « Au toucher »), et « Écouter » est juste en dessous. « Idées », « Plus simple » et « Explique » sont au-dessus du clavier.
- **Tu peux partir et revenir** : la conversation t'attend. « Terminer » donne le bilan. Une discussion laissée plus de 6 heures se range toute seule, et Sora s'en souvient.

**À savoir** : une conversation en cours reste sur l'appareil où tu l'as commencée ; une fois terminée, elle suit tes autres appareils. Tes messages comptent dans ton niveau comme tes phrases dites à voix haute. Un message en japonais fait au moins 2 demandes à Google, sur la même réserve gratuite que la voix.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.75` prise au premier lancement.

## Nouveautés de la version 1.74 — Sora t'entend mieux, et tu as ta note

- **Tes particules, telles que tu les dis.** Sur la ligne « Toi », une particule entendue dans ta voix mais oubliée par Google est **soulignée en orange** ; une particule écrite mais pas entendue est barrée. Si elle rend ta phrase fausse, un autre modèle réécoute, et Sora te reprend si la faute est confirmée.
- **Un micro plus sensible.** Une voix basse est renforcée, et le bruit régulier de la route n'est plus pris pour ta voix, même sans le mode voiture.
- **Ta note sur 20, à chaque conversation d'au moins 6 phrases.** Elle a maintenant sa propre réserve chez Google. Si la réserve est vide, la note reste en attente et repart toute seule. Les conversations des 7 derniers jours restées sans note sont relues.
- **« Tes notes », sur l'écran de Sora** : chaque note, ce qui était bien, ce qu'il faut travailler.
- **« 💡 idée de Kioku »** s'affiche quand ta phrase vient d'une idée proposée. La liste est au bilan.
- **かな et rōmaji changent tout de suite**, pour Sora et pour toi, et pour toutes les phrases suivantes, même sans réseau. La lecture est trouvée sur le téléphone.
- **Moins de demandes à Google.** Quand la limite est atteinte, les traductions se mettent en pause au lieu d'insister.

**À savoir** : la réserve gratuite de Google reste limitée chaque jour et se remplit à 9 h. Un kanji que Kioku ne connaît pas reste en kanji, le temps que Google donne sa lecture.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.74` prise au premier lancement.

## Nouveautés de la version 1.73.1 — « Je n'ai pas dit ça »

- **Une faute que tu n'as pas faite ne compte plus.** Quand Sora a mal entendu, dis-lui « je n'ai pas dit ça » ou « tu m'as mal entendu », juste après son explication : la faute disparaît de l'écran, du bilan, de tes cartes et de ton niveau.
- **Un dernier tri à la fin de la conversation.** Kioku compare chaque correction avec ce que Google a écrit de tes phrases. Si tu avais déjà dit la bonne phrase, la correction est retirée.
- **Sora te reprend toujours autant** pendant la conversation : rien ne change de ce côté.

**À savoir** : aucune demande de plus à Google, rien ne ralentit. Les anciennes conversations ne sont pas recalculées. Une vraie faute que Google aurait écrite sans la faute peut partir aussi, sauf pour la prononciation.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.73.1` prise au premier lancement.

## Nouveautés de la version 1.73 — Mon vrai niveau

- **La barre du bas change d'ordre** : Révision, **Progrès**, Cartes, Réglages.
- **« Mon vrai niveau », dans Progrès.** Ton niveau est celui de ton **point le plus faible**, pas une moyenne. Tu vois les mots reconnus et la parole sur le chemin N5, N4, N3.
- **« Voir tout mon profil »** : ce qui progresse, ce qui ne bouge pas, ce qui recule ; **du mot vu au mot dit** ; l'oral ; les fautes que tu fais et **celles que tu ne fais plus** ; la mémoire ; la motivation, d'après tes jours de pratique ; et quoi faire pour monter.
- **Le petit « i » sur la journée** : chaque conversation avec sa note, les fautes corrigées, les tournures et les mots sortis pour la première fois, les cartes à revoir. Touche un autre jour de la semaine pour voir le sien.
- **Un « i » sur chaque partie** dit comment c'est calculé, et ce que le chiffre ne dit pas.
- **Un compte de mots plus strict** : les oublis probables sont retirés, d'après tes vraies réponses du mois. Il est donc plus bas que « mots retenus ».

**À savoir** : lire les kanji sans aide, écouter de vrais Japonais et écrire ne sont pas mesurés, donc pas notés. À la première ouverture, tes conversations sont relues une fois : il faut du réseau. Aucune demande à Google.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.73` prise au premier lancement. Rien de nouveau n'est gardé dans la progression.

## Nouveautés de la version 1.72 — Des traductions vérifiées, et « À ne pas confondre »

- **はやい corrigé.** 速い veut dire **rapide**, 早い veut dire **tôt**. Les phrases sous la carte étaient mélangées entre les deux : chaque mot a maintenant seulement **ses phrases à lui**. Pareil pour tous les mots qui se prononcent de la même façon.
- **« À ne pas confondre », au dos des cartes.** 危険 et 危ない, tous les かける, 見る et 見える… Environ **1 400 mots** ont une courte explication qui dit **quand utiliser lequel**. Quand il y a beaucoup de mots proches, « Voir les autres » les déplie.
- **Deux mots n'ont plus jamais la même traduction.** La précision est entre parenthèses sur la carte, et la voix française la lit aussi.
- **Tout a été relu** : mots, phrases, exemples, jeux et examens. Des lectures fausses et des questions à deux bonnes réponses ont été corrigées dans les examens.
- **Un correcteur permanent.** Chaque nouveau mot ou nouvelle phrase doit passer par l'agent « correcteur » : sinon les tests bloquent la publication.
- **Sora ne crée plus de carte abîmée** : du chinois, du coréen ou des lettres à la place du japonais, et la carte n'est pas ajoutée.

**À savoir** : tes révisions ne bougent pas, seuls les textes changent. Certains mots ont moins de phrases d'exemple qu'avant, car celles qui ne contenaient pas vraiment le mot ont été retirées.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.72` prise au premier lancement. Rien de nouveau n'est gardé dans la progression.

## Nouveautés de la version 1.71 — Les verbes jumeaux

- **割れる ou 割る ?** Au dos des cartes de verbes, tu vois maintenant le verbe et **son jumeau**, avec la même chose : コップ**が**割れた, le verre s'est cassé, et コップ**を**割った, j'ai cassé le verre.
- **Ton verbe est en plus clair**, et la petite particule が ou を ressort en couleur : c'est elle qui fait la différence.
- **Touche une phrase pour l'entendre.** **51 paires**, sur 102 cartes.

**À savoir** : rien à régler et aucun bouton en plus. Les autres cartes ne changent pas. Marche sans réseau, sans demande à Google. Toutes les phrases ont été relues par un agent correcteur, qui a aussi repris six phrases des jeux de la v1.70.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.71` prise au premier lancement. Rien de nouveau n'est gardé dans la progression.

## Nouveautés de la version 1.70.1 — Sora n'insiste plus, et on l'entend expliquer

- **Sora ne te redemande plus la même chose.** « Pourquoi tu aimes Eren ? », « qu'est-ce que tu préfères chez lui ? » : Kioku reconnaît maintenant la même question dite autrement. Dans la **discussion libre**, après **3 questions sur un sujet**, Sora donne son avis ou parle d'autre chose, sauf si toi tu continues.
- **« Parlons d'autre chose »** (ほかのことを話しましょう) ferme le sujet : il n'y revient plus de l'appel.
- **Ses explications ne sont plus coupées.** Pendant qu'il explique une faute, le micro ne lui envoie plus rien : un bruit ou un mot dit sans faire exprès ne l'arrête plus. Pour passer, touche **« C'est bon »**. S'il est coupé quand même, il reprend son explication.
- **Les phrases longues se redisent en deux parties** : la première avec son explication, puis la deuxième avec la sienne. « Voir la correction » montre les deux parties, numérotées.

**À savoir** : le reste du temps, tu peux toujours lui couper la parole. Aucune demande de plus à Google, sauf quand une explication coupée doit être reprise.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.70.1` prise au premier lancement.

## Nouveautés de la version 1.70 — À qui tu parles, et les mots qui bougent

- **« À qui tu parles ? »** : la même demande, à **ton ami**, à **une passante** ou à **ton patron**. Tu choisis la phrase qui va, puis tu entends les trois à la suite. **15 situations** : demander une photo, arriver en retard, emprunter un stylo, refuser.
- **« Les mots qui bougent »** : ふわふわ flotte, ぐらぐら tremble, ざあざあ tombe. Tu entends le mot dans une phrase, tu le vois bouger, et tu trouves son sens. **24 mots** sur le temps, le corps, les gens et les textures.
- **Où les trouver** : dans **Réviser**, bouton **« Jeux »**, tout en haut.

**À savoir** : être un peu trop poli avec une passante compte juste, comme en vrai. Les phrases sont affichées en kana. Les deux jeux marchent sans réseau, n'utilisent pas Google, et ne se chargent que quand tu les ouvres. Si « Réduire les animations » est activé sur l'iPhone, les mots restent immobiles.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.70` prise au premier lancement. Les parties sont rangées dans l'historique (`qp:` et `mq:`).

## Nouveautés de la version 1.69.1 — Des corrections plus sûres

- **Sora ne contredit plus la phrase qu'il vient de te donner.** Si tu répètes mot pour mot son modèle, il continue la conversation au lieu de t'arrêter.
- **Une correction abîmée n'est plus lue.** Il arrive, très rarement, que Google renvoie une correction avec du code au milieu du japonais. Kioku la jette, au lieu de t'apprendre une phrase fausse.
- **Tes vraies fautes sont toujours reprises**, y compris quand tu répètes le modèle en te trompant, ou avec une mauvaise prononciation.

**À savoir** : aucune demande de plus à Google, rien ne ralentit.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.69.1` prise au premier lancement.

## Nouveautés de la version 1.69 — Les cases sur les mots

- **かな et rōmaji à cocher sur les cartes de mots**, comme sur les phrases. Décoche tout pour lire directement les kanji et les kana, coche si tu as besoin d'aide.
- **Ton choix reste** d'une carte à l'autre, pour les mots déjà appris et les nouveaux, et sur tous tes appareils. Il est séparé de celui des phrases.
- **Rōmaji décoché = caché aussi au dos** des cartes. Le kana reste au dos, pour vérifier ta lecture.
- **Partout où un mot est révisé** : recto des mots, cartes de forme (verbes, adjectifs), et dos des cartes du français vers le japonais. Au dos des mots à trous, le rōmaji suit la case déjà présente.

**À savoir** : tant que tu ne touches aucune case, l'aide s'efface toute seule comme avant. Dès que tu en touches une, c'est ton choix qui compte. Changer « Lecture sur le recto » ou « Retirer l'aide peu à peu » dans les Réglages remet l'aide automatique. Les cases remplacent les boutons « Voir la lecture » et « Voir le rōmaji » sur les mots.

**Sécurité** : format de sauvegarde inchangé (un réglage optionnel ajouté), copie `kioku:backup:avant-v1.69` prise au premier lancement.

## Nouveautés de la version 1.68 — Les panneaux

- **« Les panneaux »** : tu vois un panneau comme dans la rue et tu choisis **quoi faire** : entrer, attendre, enlever tes chaussures. **24 panneaux** : à la porte, pour manger et payer, à la gare ou au bain, et tout ce qui est interdit.
- **Reconnaître sans écrire** : après ta réponse, tu entends le panneau, tu vois son sens, et le **kanji qui revient ailleurs** s'allume. 中 veut dire « en ce moment » sur 営業中 (ouvert) comme sur 使用中 (occupé).
- **Où le trouver** : dans **Réviser**, bouton **« Jeux »**, avec les quatre autres.

**À savoir** : les panneaux sont dessinés par l'app, sans image à charger. Le jeu marche sans réseau, n'utilise pas Google, et ne se charge que quand tu l'ouvres.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.68` prise au premier lancement. Les parties sont rangées dans l'historique (`pn:`).

## Nouveautés de la version 1.67 — Sora au comptoir

- **Sora devient un personnage** dans cinq thèmes de voyage : Restaurant à Kyoto, Comptoir de ramen, Soirée en izakaya, Au konbini et Check-in au ryokan. Il est derrière son comptoir, avec un petit ragdoll à côté de lui.
- **Il vit avec la conversation** : sa bouche suit sa voix, il hoche la tête quand il t'écoute, lève les yeux quand il réfléchit, et sourit quand la mission est réussie.
- **Il se retourne** quand il va chercher quelque chose ou quand il encaisse, puis il pose sur le comptoir un thé, un sac, une clé ou la monnaie. Si tu lui parles, il revient tout de suite.
- **Quand tu as besoin de place** (idées, correction), il devient un petit portrait.
- **La bulle reste** dans les autres thèmes, en discussion libre et en voiture.

**À savoir** : les dessins pèsent environ 10 Ko et ne se chargent que dans ces thèmes, donc l'app ne démarre pas plus lentement. Sora se retourne d'après ce qu'il dit (« 少々お待ちください », un prix) : il peut parfois oublier de le faire. Si « Réduire les animations » est activé sur ton iPhone, il bouge beaucoup moins.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.67` prise au premier lancement.

## Nouveautés de la version 1.66.1 — Sora explique en français

- **Une question en français, une réponse en français** : « Comment on dit… ? », même mal dit ou mêlé à du japonais. Sora répondait parfois en japonais, car la transcription de ta question arrivait trop tard. Kioku la rattrape maintenant, et Sora reprend en français.
- **Les corrections aussi en français** : seuls le mot ou la phrase à apprendre sont en japonais, et plus de mots anglais.
- **Moins de corrections à côté** : Kioku compare ce que le correcteur a entendu avec ce que Google a transcrit. Si les deux ne collent pas (une phrase que tu n'as pas dite, 10 heures au lieu de 11), Sora ne t'arrête pas.
- **Ta question passe d'abord** : une correction en retard ne coupe plus la réponse de Sora. Si tu parles déjà d'autre chose, elle va dans le bilan.
- **Phrase longue** : demande-la par morceaux, Sora la donne morceau par morceau, puis en entier.

**À savoir** : quand Sora commence en japonais avant que Kioku ait compris ta question, tu peux entendre un ou deux mots avant qu'elle reprenne en français. En échange de moins de fausses corrections, une vraie faute peut parfois passer.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.66.1` prise au premier lancement.

## Nouveautés de la version 1.66 — Les annonces, et les jeux bien rangés

- **« Les annonces »** : tu entends une annonce comme à la gare, avec le carillon, le haut-parleur et le bruit du quai. Tu choisis **quoi faire** : monter, attendre, changer de quai. **24 annonces**, sur le quai, dans le train, pour trouver le bon train, et quand ça bloque.
- **Tu peux réécouter**, puis entendre l'annonce **sans le bruit**. Après ta réponse, tu vois la phrase, son sens et le mot à retenir (しゅうてん, みあわせる…).
- **Les quatre jeux au même endroit** : dans **Réviser**, le bouton « Caisse » devient **« Jeux »**. Tu y trouves Les annonces, La commande, À la caisse et Le vrai parlé. « Le vrai parlé » reste aussi dans Écouter.

**À savoir** : les réponses sont en français, les annonces en kana. Le jeu marche sans réseau, une fois les voix téléchargées (environ 1,6 Mo de plus, en arrière-plan). Il n'utilise pas Google, et il ne se charge que quand tu l'ouvres. Le carillon est inventé, ce n'est pas celui d'une vraie gare.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.66` prise au premier lancement. Les parties sont rangées dans l'historique (`an:`).

## Nouveautés de la version 1.65 — La commande

- **À toi de commander** : tu vois un plateau, par exemple 2 bières et 3 brochettes, et tu le demandes **à voix haute**. Le serveur répète avec la voix de Kurono. C'est dans **Réviser → Caisse → La commande**.
- **Les sons qui changent quand on compte** : いっぱい, にはい, さんばい pour les verres, いっぽん, にほん, さんぼん pour ce qui est long, まい pour ce qui est plat, et ひとつ, ふたつ pour le reste.
- **8 commandes par partie** : un seul plat au début, puis deux à la fois. Une commande ratée revient à la fin. Un compteur est acquis à 4 bonnes réponses sur 5.
- **Si tu te trompes**, tu vois ce que tu as dit, la bonne forme, et pourquoi. Touche une ligne pour la réentendre plus lentement.

**À savoir** : c'est le téléphone qui comprend ta voix, sans demande à Gemini. Il vérifie **le nombre et le compteur, pas ta prononciation** : si tu dis « さんほん », il peut écrire 3本 et l'accepter. Compare donc avec le serveur. Sans micro ou sans réseau, tu commandes à voix haute et tu te corriges toi-même. Le jeu ne se charge que quand tu l'ouvres, et ajoute environ 1 Mo de voix, téléchargées en arrière-plan.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.65` prise au premier lancement. Les parties sont rangées dans l'historique (`co:`).

## Nouveautés de la version 1.64.1 — Sora ne pense plus tout haut

- **Corrigé** : il est arrivé que Google envoie la **réflexion de Sora en anglais** au milieu de sa réplique. Kioku la reconnaît : elle disparaît de l'écran, et la suite du son est coupée. Le japonais du début reste.
- **Si toute la réplique était de la réflexion**, Sora redit tout de suite sa vraie réponse, sans que tu aies à répéter.

**À savoir** : c'est rare (une conversation sur toutes celles du journal). Les explications en français ne sont pas touchées. Un ou deux mots d'anglais peuvent encore passer avant la coupure.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.64.1` prise au premier lancement.

## Nouveautés de la version 1.64 — Le vrai parlé

- **Comprendre les Japonais dans la rue** : à l'oral, 買っておくね devient **買っとくね**. Un petit jeu te fait entendre ces formes raccourcies, et tu choisis le bon sens. C'est dans **Réviser → Écouter → Le vrai parlé**.
- **8 formes, 48 phrases**, avec la voix de Kurono, un peu plus vite que d'habitude : てる, とく, ちゃう, なきゃ, てく, ちゃだめ, ん et って.
- **Après chaque réponse**, tu vois la version des livres et celle de la rue, et tu peux toucher chacune pour l'entendre.
- **Une forme est « bien entendue »** à 3 bonnes réponses sur 4. Les formes que tu rates reviennent d'abord.
- **L'app ne démarre pas plus lentement** : le jeu ne se charge que quand tu l'ouvres. Les phrases de « À la caisse », qui partaient avec l'accueil, attendent maintenant aussi que tu ouvres le jeu.

**À savoir** : les réponses sont en kana, sans kanji. Le jeu marche sans réseau, une fois les voix téléchargées (environ 1,5 Mo de plus, en arrière-plan). Il n'utilise pas Google.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.64` prise au premier lancement. Les parties sont rangées dans l'historique (`vp:`).

## Nouveautés de la version 1.63 — Sora en voiture, même sans réseau

- **Sora t'entend mieux sur la route.** Kioku ne confond plus le grondement de la voiture avec du volume de voix. Ça vaut pour le micro de l'iPhone comme pour le Bluetooth.
- **« Je ne t'ai pas bien entendu, redis-le »** : quand ta phrase est couverte par le bruit, Sora te le dit au lieu de se taire ou de répondre au hasard.
- **Tu peux partir sans réseau.** Le bouton voiture marche en zone blanche : Kioku te donne une phrase en français, tu la dis en japonais après le petit son, puis tu entends la bonne réponse. Les phrases courtes viennent d'abord.
- **Sora te corrige quand le réseau revient** : il te dit combien de phrases étaient justes, reprend deux fautes au plus, puis vous continuez à parler.
- **« Tes phrases en voiture »**, sur l'écran de Sora : la liste des phrases dites sans réseau, avec les corrections. Si tu fermes Kioku avant le retour du réseau, tes phrases attendent sur le téléphone.
- **Corrigé** : en voiture, Sora ne corrigeait plus tes fautes, parce que Kioku prenait sa traduction pour une explication. Et une longue zone blanche pouvait finir le trajet en demandant de te connecter.

**À savoir** : Kioku doit rester à l'écran. Sans réseau, Sora ne peut pas discuter ni te répondre. Ta voix reste sur le téléphone, puis elle est effacée dès que la phrase est corrigée.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.63` prise au premier lancement. Les phrases du trajet sont rangées à part de ta progression.

## Nouveautés de la version 1.62 — Réviser en verre

- **L'écran Réviser est rangé** : en haut, tes cartes du jour et un grand bouton **Commencer**. En dessous, cinq raccourcis : **Apprendre, Construire, Écouter, Caisse, Regarde**. Avant, six lignes se suivaient.
- **Du verre transparent**, posé sur la baie : le torii et Sora restent visibles.
- **Tout, Mots ou Phrases** : choisis, puis touche **Commencer**. Le nombre de cartes et le temps suivent ton choix.
- **2 min** lance toujours une séance courte. Quand tout est fait, **+10 révisions** prend la place de Commencer.
- **« Quelle situation ? »** a le même verre.

**À savoir** : réviser seulement les mots ou les phrases demande maintenant deux touchers au lieu d'un. L'accueil ne change pas.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.62` prise au premier lancement.

## Nouveautés de la version 1.61.1 — Sora ne te coupe plus

- **La conversation ne s'arrête plus toute seule.** Google ferme chaque connexion au bout d'environ 10 minutes, et Kioku finissait alors la conversation, même au milieu de ta phrase. Maintenant, Kioku ouvre une nouvelle connexion et **vous continuez**. Ce que tu disais à ce moment-là est gardé et envoyé à Sora.
- **Objectifs remplis = un simple message** : « Objectifs remplis. Continue, ou dis au revoir pour partir. » Sora ne conclut plus : elle continue à parler avec toi.
- **C'est toi qui pars.** Dis « またね », « さようなら » ou « au revoir » : Sora te répond, puis le bilan s'ouvre. Si tu reparles ou si tu touches **Continuer**, la conversation reprend. La croix marche toujours.
- **Réseau perdu** : Kioku se reconnecte tout seul pendant environ 45 secondes, puis te propose **Reprendre** ou **Voir le bilan**.

**À savoir** : une conversation peut durer 1 heure au plus, dans la limite de tes minutes du mois. Si tu ne dis rien pendant 5 minutes, elle se met en pause.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.61.1` prise au premier lancement. Aucune demande de plus à Google pendant que tu parles.

## Nouveautés de la version 1.61 — Un niveau oral plus juste

- **Fini le faux « N4 · 100 % »** : avant, 5 bonnes conversations suffisaient. Le pourcentage compte maintenant quatre choses :
  - **les mots** du niveau que tu connais dans tes cartes (30 %) ;
  - **les mots différents** du niveau que tu dis dans **tes phrases à toi** : 200 à atteindre, et redire les mêmes n'ajoute rien (20 %) ;
  - **les tournures** du niveau que tu sors **tout seul**, dans 3 conversations (30 %) ;
  - **tes bonnes conversations** : **50** à 15/20 ou plus, sur 15 thèmes (20 %). Une conversation où tu redis toujours la même chose **ne compte pas** : il faut au moins 3 mots jamais dits, ou une tournure pas encore acquise.
- **Touche le pourcentage** sur l'écran de Sora : tu vois chaque partie, et la liste des tournures déjà sorties ou à essayer, en N5, N4 et N3.
- **Après une conversation**, le bilan te dit quelles tournures tu as sorties tout seul, et laquelle essayer la prochaine fois.
- **Une phrase lue dans les idées, répétée après Sora ou redite après une correction ne compte pas.**
- **Niveau acquis à partir de 80 %** : c'est là que Sora propose le suivant. Tu peux toujours choisir ton niveau toi-même.

**À savoir** : c'est une estimation, pas une note au JLPT. Les tournures sont reconnues par des règles simples : dans le doute, elles ne comptent pas. Le pourcentage peut baisser un peu si tu oublies des mots. Tes notes et tes trophées ne changent pas.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.61` prise au premier lancement. Rien n'est ajouté à la progression : le pourcentage est recalculé à partir de tes cartes et de tes conversations. Aucune demande de plus à Google.

## Nouveautés de la version 1.60 — À la caisse

- **Un nouveau jeu d'écoute** : tu entends un **prix**, une **heure**, une **date** ou un **quai**, et tu le tapes avant la fin du temps. C'est dans **Réviser → À la caisse**.
- **La voix de Kurono, à vitesse normale**, comme un vrai employé : 317 phrases enregistrées. Le temps (10 secondes) ne part que quand il a fini de parler.
- **Réécouter**, puis **Plus lentement** si tu n'as pas saisi.
- **Une erreur ?** Tu vois la phrase et sa lecture, tu la réentends, et elle revient à la fin.
- **Trois niveaux par genre** : à 8 bonnes réponses sur 10, tu passes de 330 円 à 3 860 円 puis à 18 600 円, et des heures pile aux trains à la minute près.

**À savoir** : le jeu marche sans réseau, une fois les voix téléchargées (environ 6 Mo de plus, en arrière-plan). Il n'utilise pas Google.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.60` prise au premier lancement. Les parties sont rangées dans l'historique (`ca:`).

## Nouveautés de la version 1.59.1 — Fini les réponses bloquées

- **Plus d'attente d'une minute** : Google laissait parfois une demande sans réponse (traduction, sens d'un mot, idées, bilan de fin). Après **8 secondes**, Kioku la coupe et demande à un autre modèle.
- **Le bilan de fin et « Regarde »** ont plus de temps, car ils sont plus longs à préparer : 45 secondes avant de changer de modèle.
- **Ce qui ne change pas** : les corrections, la voix de Sora, et le nombre de demandes quand tout va bien. Une demande de plus part seulement quand la première est bloquée.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.59.1` prise au premier lancement. La fonction `kaiwa` est mise à jour.

## Nouveautés de la version 1.59 — Regarde

- **Prends en photo un menu, un panneau ou une page** : Kioku lit le japonais et **allume en jaune ce que tu sais déjà lire**. C'est dans **Réviser → Regarde**.
- **« Tu lis déjà 3 lignes sur 5 »** : une ligne compte quand tu connais tous ses mots, d'après tes cartes.
- **Touche une ligne** pour l'entendre et voir ses mots. **Garder** en fait une carte dans « Mes cartes ».
- **Une ligne pas encore sue garde son français caché** jusqu'à ce que tu la touches, pour essayer d'abord.
- **Ta photo n'est pas gardée** : elle est réduite sur ton appareil et envoyée à Google une seule fois pour être lue. Évite les papiers personnels.

**À savoir** : il faut du réseau et être connecté à ton compte. Une écriture à la main ou très stylée peut être mal lue.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.59` prise au premier lancement. La fonction `kaiwa` est mise à jour, avec une action de plus.

## Nouveautés de la version 1.58 — Ton immersion, et toutes tes heures depuis septembre

- **« + Immersion »** dans **Progrès → Aujourd'hui** : ajoute ce que tu fais hors de Kioku (série, musique, cours, vrai échange).
- **La durée que tu veux** : − et + par 10 minutes, ou **20 min, 30 min, 45 min, 1 h** d'un toucher. Tu peux choisir **un jour passé**, jusqu'au 1er septembre.
- **Depuis le 1er septembre** : ton total d'heures, avec le détail. Il compte le départ estimé (48 h 45 jusqu'au 9 décembre), puis le **temps réel dans Kioku** (Sora, cartes, écoute) et ton immersion.
- **Rien n'est compté deux fois** : tes anciennes séances ajoutées à la main comprenaient déjà Kioku, seul le reste s'ajoute.
- **Une erreur ?** « Retirer » à côté de chaque ajout. Dans **Réglages → Mon japonais**, la ligne ouvre la même feuille.

**À savoir** : le total reste une estimation, car le temps d'avant le 10 décembre n'était pas mesuré en entier.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.58` prise au premier lancement. L'immersion est rangée dans l'historique (`jt:i`), un appareil resté sur l'ancienne version la garde sans l'afficher.

## Nouveautés de la version 1.57.1 — Sora ne se répond plus, accueil plus clair

- **Sora ne se répond plus à lui-même** : le micro reprenait parfois sa voix par le haut-parleur, et il la prenait pour ta réponse. Tant qu'il parle, son écho n'est plus envoyé.
- **Si un écho passe quand même**, la fausse réplique est retirée de la conversation et Sora attend ta vraie réponse.
- **Tu peux toujours lui couper la parole** : parle normalement, un peu plus fort que lui, pendant une demi-seconde.
- **Accueil** : le bonjour en japonais est parti, et **Réviser** a la même forme que **Parler avec Sora**.
- **Ce qui ne change pas** : les corrections à chaque faute, le mode voiture, le bouton à maintenir pour parler.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.57.1` prise au premier lancement.

## Nouveautés de la version 1.57 — La baie suit les saisons, et Sora te ment

- **Un décor par saison** derrière les cartes et les phrases : **neige** de décembre à février, **cerisiers** de mars à mai, **feux d'artifice** de juin à août, **érables** de septembre à novembre. Il change tout seul, il n'y a rien à régler.
- **Nouveau jeu avec Sora : « Deux vrais, un faux »** (Sora, puis « Autres possibilités »). Il dit trois phrases sur sa vie, tu poses des questions, et tu trouves le mensonge. Ensuite, c'est ton tour de mentir.
- **Tes mensonges ne comptent pas** : ce que tu racontes dans ce jeu n'entre pas dans la mémoire de Sora.
- **Toujours léger** : le décor reste fixe, sans animation ni image à télécharger. Le jeu ne demande rien de plus à Google.
- **Ce qui ne change pas** : l'accueil, les corrections à chaque faute, les autres jeux, le planning.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.57` prise au premier lancement.

## Nouveautés de la version 1.56 — La baie derrière les cartes et les phrases

- **Un nouveau fond** pour les révisions : le ciel du soir, la montagne, la mer et le torii, comme sur l'accueil. Il remplace le fond noir bleuté.
- **Partout où tu révises** : cartes, phrases à trous, entre deux manches, résumé de fin de séance et « Construire des phrases ».
- **Le texte reste facile à lire** : le paysage est tout en bas, le mot est sur un ciel uni, et les réponses sont dans des petites cartes foncées.
- **Pas de ralentissement** : le décor est fixe, sans animation ni image à télécharger.
- **Ce qui ne change pas** : l'écran de Sora, l'écoute en boucle, les notes, le planning.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.56` prise au premier lancement.

## Nouveautés de la version 1.55 — Sora se souvient de toi, et vit sa vie

- **Le carnet de Sora** : après chaque discussion (libre ou sur un sujet), il note **jour par jour** ce que tu as raconté, et ce qu'il sait de toi. **Il le relit avant la discussion suivante** et te demande la suite, comme un copain.
- **6 mois de mémoire** : les dernières semaines en détail, puis chaque jour en une ligne pendant 2 mois, puis chaque semaine en quelques souvenirs, **toujours les mêmes**. Ce qu'il sait de toi reste.
- **Tu peux le lire** : « Carnet de Sora », sous la discussion libre. La croix lui fait **oublier** une ligne.
- **Rien ne se perd** : si l'app se ferme d'un coup ou si le réseau coupe, la discussion est relue à la prochaine ouverture (deux au plus à la fois).
- **Sora a sa propre histoire** : un épisode par jour, du 27 décembre au 28 février. Un vieux vélo français à réparer, une course de 10 km, un chat au magasin, sa sœur Mio qui déménage. Il te raconte où il en est, et ne se contredit pas d'un jour à l'autre.
- **Ce qui ne change pas** : les corrections à chaque faute, les thèmes de voyage, les jeux. Le carnet est rempli par la relecture qui donne déjà ta note : pas de demande de plus à Google, sauf pour rattraper une discussion coupée.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.55` prise au premier lancement. Le carnet est dans une table à part (`kaiwa_carnet`), que toi seul peux lire. La fonction `kaiwa` change : elle est redéployée.

## Nouveautés de la version 1.54 — Des rencontres, et des discussions sur là où on vit

- **Discuter d'un sujet**, juste sous la discussion libre : **14 sujets** en 3 groupes. **Là où on vit** (ta ville, ton quartier, chez toi, ville ou campagne, France et Japon, vivre au Japon), **la vie de tous les jours** (travail, famille et amis, cuisine, passions), **souvenirs et envies** (voyages, enfance, fêtes, saisons).
- **Sora y reste ton ami** : pas de rôle, il parle de sa vie à Kyoto, compare avec la tienne et creuse le sujet. Chaque sujet a 3 séries d'objectifs, et la discussion ne s'arrête pas quand ils sont atteints.
- **Avant de commencer** : les questions que Sora peut te poser, et 3 phrases pour démarrer, à écouter.
- **8 rencontres de plus** : le voisin du shinkansen, le salon d'une auberge à Hakone, un dîner chez une famille, l'interview de collégiens à Nara, un échange de langues, le parc avec un chien, un karaoké, un cours de cuisine.
- **S'installer au Japon** : le nouveau voisin, chercher un appartement, le coiffeur, le premier jour au bureau.
- **3 sorties** : les daims de Nara, un vélo à Kyoto, les pruniers en fleurs de février.
- **En tout** : 39 thèmes de voyage au lieu de 24, avec 6 missions et 2 personnages chacun.
- **Ce qui ne change pas** : la discussion libre, les corrections à chaque faute, les anciens thèmes et tes répétitions déjà faites.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.54` prise au premier lancement. La fonction `kaiwa` ne change pas. Pas de demande automatique de plus à Google.

## Nouveautés de la version 1.53.1 — Le correcteur t'entend vraiment

- **Le problème** : le 26 décembre, le correcteur a rendu une réponse vide environ **2 fois sur 3**. Une faute pouvait donc passer sans être reprise, et le sens de ta phrase était redemandé à part.
- **Une consigne plus claire** : le correcteur part souvent avant que ta phrase soit écrite. Il croyait peut-être que tu n'avais rien dit. Kioku lui dit maintenant d'écouter ta voix.
- **Une deuxième écoute** : s'il n'entend rien, il réécoute **une seule fois**, avec un autre modèle. S'il a déjà mis plus de 3 secondes, il ne le fait pas, pour ne pas couper Sora trop tard.
- **Les règles de correction ne changent pas.** Tu seras sûrement repris un peu plus souvent, sur de vraies fautes qui passaient avant.
- **Le journal** compte les fois où il n'a rien entendu, pour vérifier que c'est réglé.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.53.1` prise au premier lancement. La fonction `kaiwa` est mise à jour.

## Nouveautés de la version 1.53 — Sora te juge comme à l'oral

- **Les points ne comptent plus** : quand tu cherches tes mots, la transcription met un point au milieu de ta phrase. Kioku recolle ta phrase, et ni Sora, ni le correcteur, ni la note finale ne doivent te le reprocher. Une hésitation ou un mot répété non plus.
- **Une phrase pas finie** : Sora doit t'attendre, sans la finir à ta place.
- **Une idée lue mot pour mot rapporte très peu** (15 % des points de la phrase). L'idée avec un mot changé rapporte environ la moitié. **Ta phrase à toi rapporte tout.** Seules comptent les idées affichées **au moment où tu parles** : la même phrase dite plus tard compte en entier. Le bilan te dit combien de phrases venaient des idées, et combien de points ça t'a coûté.
- **Voir les idées ne te pénalise pas** : elles s'affichent toutes seules quand tu réfléchis. Si tu les rabats, elles ne comptent pas comme une aide.
- **Sora se répète moins** : quand elle notait quelque chose en silence, Google la faisait reparler, et elle redisait sa phrase. Kioku note maintenant à sa place, et lui répond sans la relancer.
- **Moins de blancs** : si Google finit son tour sans rien dire, Kioku lui redonne ta phrase tout de suite.
- **Le jeu reste un jeu** : Kioku suit la manche en cours et rappelle la bonne règle à Sora toutes les 2 répliques. À la 3ᵉ manche, c'est bien elle qui devine. Pour les autres thèmes, le rappel passe de 4 à 3 répliques.
- **Limite gratuite de Google** : ces rappels passent par l'appel déjà ouvert, ils n'ajoutent aucune demande.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.53` prise au premier lancement. La fonction `kaiwa` est mise à jour. Les notes déjà données ne changent pas.

## Nouveautés de la version 1.52.2 — Beaucoup moins de demandes à Google

- **Une seule traduction par réplique de Sora**, au lieu d'une par phrase et par bout de phrase.
- **Le sens de ta phrase** vient maintenant du correcteur, dans la même demande que la correction.
- **Les idées** ne sont préparées que si tu ne dis rien pendant 2 secondes. Elles s'affichent toujours au même moment.
- **Toucher un mot** marche toujours, mais son sens est cherché à ce moment-là : il y a une petite attente au premier mot de chaque phrase.
- **Les corrections ne changent pas** : Sora te reprend toujours à chaque faute.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.52.2` prise au premier lancement. La fonction `kaiwa` est mise à jour.

## Nouveautés de la version 1.52.1 — Sora te reprend plus vite

- **La correction doit arriver plus vite** : souvent, Sora te répondait d'abord, puis s'arrêtait pour te corriger. Le correcteur mettait environ 3 secondes, et parfois il ne répondait pas du tout.
- **Pourquoi** : pendant un appel, Kioku demandait trop de traductions à Google et atteignait la **limite gratuite par minute**. Il traduisait même les explications que Sora donne déjà en français.
- **Ce qui change** : ces demandes inutiles sont supprimées, le correcteur passe en premier, et quand un modèle de Google est plein, Kioku passe au suivant sans attendre.
- **Le français sous les phrases** peut arriver un peu plus tard quand une phrase de Sora n'est pas finie.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.52.1` prise au premier lancement. La fonction `kaiwa` est mise à jour.

## Nouveautés de la version 1.52 — Ton bilan du jour, et où tu en seras dans 3 mois

En haut de l'onglet **Progrès** :

- **Aujourd'hui** : ton temps total, partagé entre **Sora**, les **cartes et l'écoute**, et le temps que tu ajoutes à la main. Avant, le temps passé avec Sora n'apparaissait nulle part.
- **Ce que tu as appris** : les mots et phrases découverts, ceux que tu as retenus, et les **mots que tu as vraiment dits à Sora**. Ta meilleure note du jour et la chose à travailler sont là aussi.
- **Les 7 derniers jours** : touche un jour pour revoir son bilan. Tu es comparé seulement à ta propre moyenne, et un jour vide est un « jour de repos ».
- **Dans 3 mois, les mots** : une estimation à partir des mots que tu retiens vraiment chaque semaine, **oublis compris**, avec une fourchette. Et combien de nouveaux mots par jour il faudrait pour le palier au-dessus.
- **Dans 3 mois, à l'oral** : ce qui te manque pour réussir ton niveau avec Sora, et vers quelle date.

**À savoir** : c'est une estimation, pas une note au JLPT. La liste des mots retenus se remplit à partir de cette version ; pour les jours d'avant, seul le nombre de cartes découvertes est connu. Les mots dits à Sora sont lus dans les conversations gardées depuis le 24 décembre.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.52` prise au premier lancement. Deux dates par carte s'ajoutent dans l'historique (`b:n:` découverte, `b:k:` retenue) ; un appareil resté sur l'ancienne version les garde sans problème.

## Nouveautés de la version 1.51 — Une vraie discussion avec Sora

- **Sora creuse ce que tu racontes** : au lieu de dire 「いいですね」 et de changer de sujet, il reste sur ton sujet et va plus loin : avec qui, comment c'était, **une comparaison**, pourquoi, depuis quand, et la prochaine fois.
- **Tout ça en N5** : comparer (より, どちらが), demander pourquoi (どうして) et demander comment c'était (どうでしたか) sont permis. En discussion libre, Sora a la place de réagir **puis** de poser sa question ; ça reste court.
- **Fini le thé** : une phrase d'exemple dans ses consignes parlait de thé, et il la recopiait. Elle est supprimée.
- **Kioku l'aide pendant l'appel** : l'app repère le type de questions qu'il a déjà posées et lui souffle un autre angle, surtout quand sa réplique ne demandait rien et après une correction.
- **Sora a une vie** : Kyoto, son travail au magasin de vélos, sa petite sœur, ses goûts, et une petite nouvelle différente à chaque appel. Il répond vraiment quand tu lui demandes 「あなたは？」.
- **Chaque appel s'ouvre autrement**, et Sora se souvient de ce que tu lui as raconté la dernière fois.
- **« Aller plus loin dans la discussion »** veut maintenant dire de vraies questions. « Plus difficile » ou « on va un peu plus loin » monte toujours le niveau.
- **Ce qui ne change pas** : Sora te reprend à chaque faute ; les scènes, jeux et débats gardent leurs règles.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.51` prise au premier lancement. Les phrases retenues sont rangées dans la mémoire de Sora, à part de ta progression. La fonction `kaiwa` ne change pas.

## Nouveautés de la version 1.50.2 — Chaque thème reste dans son thème

- **Le jeu est un vrai jeu** : avant, Sora croyait devoir jouer un rôle, faisait le serveur et te parlait de thé. Maintenant, 3 manches : un objet à deviner avec des indices, un lieu du Japon, puis c'est **toi qui fais deviner Sora**. Kioku tire l'objet et le lieu au sort.
- **Débat, histoire et particules** avaient le même défaut. Le débat a **un seul sujet** et Sora prend le camp opposé ; l'histoire a un début et des rebondissements ; chaque question des particules vise tes erreurs.
- **Les 24 thèmes de voyage** s'ouvrent avec le bon personnage, au bon endroit.
- **Un rappel pendant l'appel** : toutes les 4 répliques, Kioku redit à Sora ce que vous êtes en train de faire, pour qu'elle ne glisse pas vers une discussion ordinaire.
- **Si tu lui dis « on devait jouer »**, elle doit reconnaître l'erreur et reprendre la bonne activité.
- **Ce qui ne change pas** : la discussion libre, et Sora qui te reprend à chaque faute.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.50.2` prise au premier lancement. La fonction `kaiwa` ne change pas.

## Nouveautés de la version 1.50.1 — Sora te reprend à chaque erreur, en vraie personne

- **Dès qu'il y a une erreur, même petite, Sora s'arrête et te reprend** à voix haute, en français, comme au début. Depuis la v1.47.1, elle laissait passer les petites fautes : tu ne voyais plus que la carte de correction.
- **Elle te dit tout** : ce qui n'est pas bon, ce qui manque et pourquoi, puis « si tu veux dire ça, il faut dire : … ». Elle te demande ensuite de redire la phrase.
- **Plus humaine** : elle te corrige comme un ami, sans répéter la même phrase d'ouverture à chaque fois. En japonais, elle réagit vraiment, plaisante, reparle de ce que tu as dit, et évite les 「すごいですね」 à la chaîne. Ses phrases restent courtes, à ton niveau.
- **Le correcteur laisse passer moins de fautes** courantes (« 運動するをする », « 毎日をします »).
- **Ce qui ne revient pas** : une même faute ne lance pas deux pauses en même temps, et une phrase juste mais un peu raide ne t'arrête pas.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.50.1` prise au premier lancement. La fonction `kaiwa` est mise à jour.

## Nouveautés de la version 1.50 — 24 thèmes, comme si tu étais au Japon

- **16 nouveaux thèmes** (24 en tout) : arrivée à Haneda, taxi, envoi de valise, ramen, izakaya, sushi au comptoir, café rétro, hôtel, bain de quartier, temple, kimono, cérémonie du thé, vêtements, jeux rétro à Akihabara, bar avec un inconnu, salle de sport. Chacun a **6 missions et 6 imprévus**.
- **Rangés par moment du voyage** : manger, se déplacer, dormir, vivre le Japon, acheter, rencontres, soucis. Touche un groupe pour l'ouvrir.
- **Les 8 anciens thèmes sont retravaillés** de la même façon, et ta progression dessus est gardée.
- **La fiche du lieu** : avant de commencer, tu lis où tu es, ta mission, **4 phrases qu'on te dira vraiment** (touche pour écouter) et un usage **bon à savoir**.
- **Sora joue une vraie personne** : deux personnages par lieu, qui alternent d'une mission à l'autre. Elle suit le vrai déroulé (au konbini : réchauffer, sac, baguettes, paiement) et garde les mêmes prix et horaires jusqu'au bout.
- **À ton niveau** : les phrases du lieu sont dites telles quelles, puis redites plus simplement si tu ne comprends pas.
- **À savoir** : les prix sont ceux de la scène. Certains sont relevés en décembre 2026, d'autres sont des ordres de grandeur : vérifie sur place.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.50` prise au premier lancement. La fonction `kaiwa` ne change pas.

## Nouveautés de la version 1.49.1 — La discussion libre, bien visible

- **« Discussion libre » est le grand bouton en haut de l'écran Sora** : « Raconte ta journée, parle de tout et de rien ». Un toucher et ça commence, sans thème ni mission à choisir.
- **Le bouton marche tout de suite**, même si le réseau est lent. Avant, il restait gris en attendant le serveur.
- **Sora t'appelle comme un ami** : elle te salue et te demande ta journée. Avant, elle pouvait t'accueillir comme une serveuse (« いらっしゃいませ »).
- **C'est toi qui choisis de quoi on parle** : Sora te suit, avec une petite question facile à la fois. Pendant l'appel, elle ne te pousse plus vers un objectif. Ce que tu as raconté est toujours compté au bilan.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.49.1` prise au premier lancement.

## Nouveautés de la version 1.49 — Les phrases à trous, lisibles sans les kanji

- **Trois cases à cocher** sur les phrases à trous et les phrases à remettre dans l'ordre : **かな**, **rōmaji**, **français**. Une seule, plusieurs ou aucune.
- **かな** : la lecture en kana, sous les kanji, avec des espaces entre les mots.
- **rōmaji** : coché au départ. Avant, il disparaissait après deux bonnes réponses. Pour les phrases, **c'est maintenant toi qui décides**.
- **français** : le sens de chaque bloc, mot à mot. La particule n'est pas donnée : c'est elle qu'il faut trouver.
- **Ton choix est gardé** d'une carte à l'autre, et sur tous tes appareils.
- **Des aides plus grandes** et plus claires, sans parenthèses.
- **À savoir** : le mot à mot vient d'un dictionnaire, il peut sonner bizarre. La vraie traduction reste en haut. Pour les cartes de mots, rien ne change : le rōmaji s'en va toujours après deux réussites.

**Sécurité** : format de sauvegarde inchangé (un réglage optionnel en plus), copie `kioku:backup:avant-v1.49` prise au premier lancement.

## Nouveautés de la version 1.48.1 — Sora avance, et la mission a une fin

- **La correction disparaît** dès que tu passes à une autre phrase. Pendant une pause, elle reste le temps que tu redises la phrase. Tu retrouves toutes tes erreurs au bilan.
- **Sora ne repose plus la même question** : si tu y as déjà répondu, Kioku le lui rappelle et elle passe à la suite. Après une pause, ta phrase redite compte comme ta réponse.
- **Si tu ne dis rien**, elle te relance **une seule fois**.
- **Elle reste dans le thème**. Si tu choisis Osaka au lieu de Kyoto, elle garde ton choix.
- **Mission réussie** : tes objectifs sont comptés pendant l'appel. Dès qu'ils sont tous atteints, Sora conclut et un bouton **« Mission réussie · Voir le bilan »** apparaît. Tu peux partir ou continuer. En discussion libre, le bouton apparaît aussi, mais Sora continue de parler.
- **Idées pour répondre** : en rōmaji et en kana, les mots sont **séparés par des espaces**.
- **Traduction** : ta phrase est traduite en entier, plus seulement un morceau.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.48.1` prise au premier lancement. La fonction `kaiwa` est mise à jour, sans appel en plus.

## Nouveautés de la version 1.48 — Un nouvel accueil, très simple

- **Une baie japonaise** : un torii dans l'eau, et **Sora en lune** au milieu. La **lumière suit l'heure** (matin, journée, soir, nuit), avec un bonjour en japonais.
- **Deux choix seulement** : **Parler avec Sora**, puis **Réviser** avec le nombre de cartes à revoir.
- **La chambre animée s'ouvre avec l'icône maison**, en haut. Retouche l'icône pour revenir. Elle n'est chargée que quand tu l'ouvres : **l'app démarre plus légère**.
- **Tout Sora au même endroit** : **Discuter librement** en un toucher, puis les **thèmes de voyage**, puis les autres possibilités (particules, débat, histoire, jeux).
- **Touche un thème** pour voir ta mission, puis **Commencer** ou **En voiture**. Les missions te disent « tu ».
- **Niveau, vitesse et français** se règlent en haut de l'écran Sora (N5 · Lent). « Mode » et « Parole » sont dans « Plus d'options ». L'icône voiture lance une discussion libre, mains libres.
- **À savoir** : le réglage « Ciel » (Réglages) fixe aussi la lumière de l'accueil. Si tu avais choisi le village, l'icône maison ouvre le village.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.48` prise au premier lancement. Rien à déployer côté serveur.

## Nouveautés de la version 1.47.2 — Sora ne rate plus tes objectifs

- **Les objectifs sont revérifiés à la fin** : Sora oubliait souvent de les cocher pendant l'appel. Maintenant, toute la conversation est relue et **Kioku compte tes phrases**.
- **Une phrase simple compte** : « aujourd'hui, j'ai mangé une pomme », c'est raconter sa journée. Même avec une petite faute.
- **Il faut 3 phrases différentes** pour raconter (ta journée, tes goûts, tes projets, un avis). La même phrase redite ne compte qu'une fois.
- **Pour demander ou dire une seule chose** (l'addition, l'heure du dîner…), **une phrase suffit**, comme avant.
- **Il en manque ?** Le bilan te le dit : « 2/3 phrases ». Et Sora te relance (それから？) au lieu de changer de sujet.
- **À savoir** : le résultat arrive quelques secondes après la fin. Sans réseau, il est calculé la prochaine fois.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.47.2` prise au premier lancement. La relecture est celle qui donne déjà la note, sans appel en plus (sauf pour une conversation trop courte pour être notée).

## Nouveautés de la version 1.47.1 — Sora t'arrête moins

- **Une grosse faute** (le sens change, ou on ne comprend plus) : Sora fait **une seule pause** en français, jamais deux pour la même phrase.
- **Une petite faute** (particule, politesse…) : elle **redit la bonne forme** dans sa réponse et la conversation continue. La faute reste dans le bilan.
- **La même petite faute revient ?** Là, elle s'arrête pour t'expliquer.
- **Moins de fausses corrections** : 僕 ou 私, に ou へ pour une direction, un mot répété en hésitant ne sont plus des fautes.
- **Un bilan sans doublons** : la même faute n'est plus notée deux fois de suite.
- **En voiture**, Sora ne te souffle plus la même aide en boucle : une fois, puis elle attend que tu parles.
- **À savoir** : une petite faute peut t'échapper sur le moment. Tu la retrouves dans le bilan.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.47.1` prise au premier lancement. Aucun appel en plus pendant la conversation.

## Nouveautés de la version 1.47 — Sora à ton niveau : N5, N4 ou N3

- **Tu choisis N5, N4 ou N3**, et ça vaut pour **toutes les séances** : restaurant, voyage, jeux, débat, histoire, voiture. Tu commences en **N5**.
- **En N5, Sora parle très simplement** : une phrase courte (20 caractères au plus) et une seule question à la fois. N4 : 35 caractères. N3 : 60.
- **Les jeux sont revus** : c'est **toi qui poses les questions**, Sora ne les pose plus à ta place. Les missions du N5 sont plus faciles.
- **La vitesse se règle** : **Très lent, Lent ou Normal**, avant de parler ou pendant la conversation, sans changer la hauteur de la voix. Dis « moins vite » et Sora ralentit.
- **Une note sur 20 après chaque conversation**, avec un avis franc : ce qui est bien, ce qu'il faut travailler, et si tu progresses ou pas. Sora s'en sert la fois d'après.
- **Une barre par niveau**, qui part de 0 et ne recule jamais. Pour réussir un niveau : **5 conversations à 15/20 ou plus, dans 3 séances différentes**. Kioku te propose alors le suivant, et c'est toi qui décides.
- **6 trophées** : gagner un jeu, parler sans français, 10 conversations notées, et N5, N4, N3 réussis à l'oral.
- **Moins de fausses corrections** : si la « bonne phrase » est la même que la tienne, Sora ne t'arrête plus.
- **À savoir** : la note est une **estimation**, pas un résultat du JLPT. Il faut au moins 6 phrases en japonais. En mode Direct, Sora peut encore faire une phrase trop longue de temps en temps : le journal les compte.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.47` prise au premier lancement. Les notes sont rangées dans la mémoire de Sora, pas dans tes cartes.

## Nouveautés de la version 1.46.1 — En voiture, chacun son tour

- **Sora finit ses phrases** : elle s'entendait elle-même par les haut-parleurs et se coupait la parole. Maintenant, **ton micro est fermé tant qu'elle parle**.
- **Ton micro se rouvre tout seul** dès qu'elle a fini. Un petit son te dit « à toi », sans regarder l'écran.
- **Il se ferme tout seul** quand ta phrase est finie (1,4 s de silence), puis Sora répond. Et ça tourne en boucle.
- **Le bruit de la route ne compte pas** : Kioku apprend le bruit autour de toi et attend une vraie phrase. Un choc ou un clignotant ne part pas.
- **Moins de « Pas de réseau » pour rien** : une coupure d'une ou deux secondes est ignorée.
- **Si Sora ne répond pas**, Kioku renvoie ta phrase, puis refait la connexion. Le micro ne reste jamais bloqué.
- **À savoir** : en voiture, tu ne peux plus couper la parole à Sora. Attends le petit son.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.46.1` prise au premier lancement. Hors voiture, 会話 marche comme avant.

## Nouveautés de la version 1.46 — Sora en voiture, mains libres

- **Un bouton « En voiture »** sous « Commencer à parler ». Tu le touches avant de démarrer, puis tu poses le téléphone : plus rien à lire ni à toucher.
- **Tout à la voix** : « répète », « plus simple », « pause », « on reprend », « on arrête ». Sora redit aussi en français et te souffle quoi répondre.
- **Le réseau saute ? Sora revient toute seule** et reprend la conversation là où elle en était. Un petit son te prévient quand elle part et quand elle revient.
- **Dans un tunnel, tu révises** : une phrase en français, le temps de la dire en japonais, puis la bonne réponse deux fois. Les voix sont déjà sur ton téléphone.
- **Jusqu'à 1 h de conversation** d'une traite.
- **À savoir** : Kioku doit rester à l'écran (iPhone coupe le micro si une autre app passe devant), et sans réseau personne ne corrige ce que tu dis. Les oreillettes sont interdites au volant : utilise le son de la voiture.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.46` prise au premier lancement. Sans le bouton « En voiture », 会話 marche comme avant.

## Nouveautés de la version 1.45.7 — De nouvelles missions avec Sora

- **Les scènes de voyage se renouvellent** : avant, dès la 3e partie, la mission et l'imprévu ne changeaient plus. Maintenant, chaque scène a **6 missions et 6 imprévus**, et elles tournent.
- **Rien ne change au début** : les 3 premières fois restent les mêmes, du plus simple au plus complet. Ensuite, l'écran affiche « Nouvelle mission ».
- **Le bilan coche les bons objectifs** : il affichait parfois ceux de la partie suivante.
- **Aucun ralentissement** : tout est écrit d'avance dans l'app.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.45.7` prise au premier lancement. Tes parties déjà jouées comptent toujours.

## Nouveautés de la version 1.45.6 — Sora retient tes vraies fautes

- **Le mot précis, plus une catégorie** : avant, Sora notait parfois juste « vocabulaire » ou « conjugaison ». Maintenant elle note **le mot ou la particule** (« が », « に/で », « 借りる »), et c'est ça qu'elle te fait retravailler.
- **Plus de doublons** : « Particule が » et « particule が » comptent ensemble.
- **Tes réussites comptent** : le correcteur repère aussi les points faibles que tu emploies bien. Après **3 conversations réussies d'affilée**, Sora passe à autre chose.
- **Aucune attente en plus** : tout se fait dans la vérification qui existait déjà.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.45.6` prise au premier lancement. Les anciennes fautes sans mot précis sont ignorées, pas effacées.

## Nouveautés de la version 1.45.5 — Sora apprend de vos conversations

- **Chaque conversation est gardée en texte** : ce que Sora a dit, ce que tu as dit, tes fautes et les idées affichées. C'est **du texte seulement, jamais ta voix**, et quelques Ko par conversation.
- **Aucun ralentissement** : rien n'est envoyé pendant que tu parles. Le texte part **à la fin**, en arrière-plan. Sans réseau, il attend sur le téléphone et part la fois suivante.
- **Le temps de réponse de Sora est mesuré**, pour savoir où elle est lente et la rendre plus réactive.
- Ces textes sont dans **ton compte Supabase**, lisibles seulement avec ton compte. Ils servent à te proposer chaque jour des améliorations.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.45.5` prise au premier lancement.

## Nouveautés de la version 1.45.4 — Le micro rouvert marche à nouveau

- **Couper puis rouvrir le micro** pendant 会話 ne bloque plus Sora. Avant, quand le micro était coupé, l'app n'envoyait plus rien à Gemini et sa détection de parole restait bloquée : Sora ne t'entendait plus après. Maintenant, l'app envoie du **silence** pendant la coupure, et repart d'une réplique propre quand tu rouvres.
- **Filet de sécurité** : si tu as parlé et que Gemini n'a rien entendu au bout de 4 secondes, l'app lui renvoie ta phrase une fois, pour que Sora réponde quand même.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.45.4` prise au premier lancement.

## Nouveautés de la version 1.45.3 — Sora t'écoute vraiment

- **Le son revient tout seul** : si tu sors de l'app puis reviens pendant 会話, la voix de Sora et le micro repartent. Si la connexion a sauté pendant ton absence, un bouton **Reprendre** relance la conversation.
- **Tes questions en français** : « j'ai pas compris », « est-ce que je le prononce bien ? », « ça veut dire quoi ? », « comment on dit… ? » : Sora **s'arrête et te répond en français**. Elle redit la phrase lentement, mot par mot, en articulant bien **la fin des verbes** (〜ました, 〜した), et te dit franchement ce qu'elle a bien entendu ou pas. Elle reste en français jusqu'à ce que tu dises **« c'est bon »**.
- **Idées plus petites** : le panneau « Tu peux commencer par… » prend moins de place, et tu peux le **rabattre** (glisser vers le bas ou toucher la petite barre) pour voir ce que Sora a dit. Touche « 💡 Idées » pour le rouvrir.
- **FR coché = tout traduit tout de suite** : la phrase de Sora se traduit au fil de l'eau (plus besoin d'attendre la fin), les idées montrent leur français directement, et **ta propre phrase** est traduite aussi.

**Sécurité** : format de sauvegarde inchangé, copie `kioku:backup:avant-v1.45.3` prise au premier lancement.

## Nouveautés de la version 1.45.2 — 会話 sans limite de minutes, et une croix au bilan

- **Plus de limite de 5 h par mois dans Kioku** : seule la limite gratuite de Google compte.
- Si Google te coupe parce que cette limite est atteinte, un **message clair** te le dit (« elle se recharge toute seule, réessaie un peu plus tard »).
- **Bilan de séance** : une **croix** en haut pour fermer, ou **glisse vers le bas**.

**Sécurité** : format de sauvegarde inchangé, copie automatique `kioku:backup:avant-v1.45.2` au premier lancement.

## Nouveautés de la version 1.45.1 — Sora corrige tout de suite, en vrai français

- **Correction immédiate** : le correcteur écoute ta phrase **dès que tu te tais**, et la réponse de Sora attend son verdict (2,5 s au plus). Une faute est reprise **tout de suite**, plus une réplique plus tard.
- **Un vrai français** : quand Sora t'explique une erreur, elle parle comme un Français, **sans accent japonais**. Le reste de Sora ne change pas.
- **Les idées « que dire » arrivent plus vite** : elles sont préparées pendant que Sora parle, et s'affichent après **4 secondes** de silence (au lieu de 7).
- **Plus de compteur de minutes** à l'écran. Il ne réapparaît que s'il te reste moins de 30 minutes dans le mois.

**Sécurité** : format de sauvegarde inchangé, copie automatique `kioku:backup:avant-v1.45.1` au premier lancement.

## Nouveautés de la version 1.45 — Encore plus épuré : icônes seules, deux boutons

- **Plus aucun mot dans la barre du bas** : seulement les icônes, plus épuré.
- L'onglet **Révision** devient un **livre ouvert** tout simple (à la place de la maison).
- La pastille rouge des cartes à revoir reste, décalée pour ne pas cacher le livre.
- Les noms des onglets restent lus par **VoiceOver**.
- **Accueil à deux boutons**, sans texte : la **boule Sora** à gauche et **Réviser** à droite, un **livre dans un rond en verre** avec une **pastille bleue** = cartes à revoir. Les deux sont un peu plus haut. **Apprendre** a quitté l'accueil : quand tu touches Réviser, tu choisis **Mes révisions** ou **Apprendre** (nouveaux mots), comme les autres modes.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`). Copie `kioku:backup:avant-v1.45` à la première ouverture.

## Nouveautés de la version 1.44.1 — Sora te corrige vraiment, en mode facile

- **Un correcteur écoute chacune de tes phrases** pendant la conversation, prononciation comprise. Une phrase **compréhensible mais fausse** n'est plus laissée passer.
- **Phrase fausse → Sora s'arrête** (« Attends Arnold, petite pause »), t'explique **en français** ce qui n'allait pas et comment il fallait le dire, puis te fait redire la phrase.
- **Le code** : Sora **reste en français** tant que tu ne dis pas **« c'est bon »** (ou « j'ai compris », « on reprend »). Dès que tu le dis, elle **repasse en japonais** et reprend la scène **au même moment**.
- Tu peux aussi le demander toi-même : dis **« explique en français »** ou touche **Explique** en haut. Pendant l'explication, le bouton **C'est bon** remplace « Plus simple » en bas.
- Les corrections vont dans ton **bilan de fin de séance**.
- **Mode facile au départ** : à chaque séance, Sora commence en facile, avec **une seule phrase courte** à la fois, lentement, comme on parle à un étranger dans la vraie vie (« いらっしゃいませ ! », « Vous voulez quoi ? », « Une place près de la fenêtre ? »).
- **Le niveau ne monte que si tu le demandes** : dis **« on va un peu plus loin »** et Sora répond « OK, j'augmente un peu le niveau ! ». Dis **« plus simple »** ou **« moins vite »** pour redescendre.
- **Touche un mot** dans la phrase de Sora (quand le texte est affiché) : une bulle te donne son **sens**, sa lecture et sa forme de base. Le découpage se fait en arrière-plan : Sora ne t'attend jamais.
- Une formule **qui ne va pas avec la situation** (はじめまして à un serveur, こんにちは en partant…) est aussi reprise, et tu refais ta phrase.

**Sécurité** : format de sauvegarde inchangé, copie automatique `kioku:backup:avant-v1.44.1` au premier lancement.

## Nouveautés de la version 1.44 — Lancer une séance, en plus simple

- **Réviser : trois lignes** au lieu des quatre tuiles : **Mes révisions** (Tout, Mots ou Phrases), **Construire des phrases**, **Écouter**. Un toucher et ça démarre. Sora garde sa boule sur l'accueil.
- **« 2 minutes »** (ou **« +10 révisions »** quand tout est fait) est en haut à droite de cette fiche.
- **Construire des phrases : tu choisis la situation** : tout le voyage, hôtel, restaurant, gare et transports, demander, courses et achats, visites et onsen, santé et problèmes, rencontres, vie de tous les jours. Avec le nombre de phrases déjà retenues. Tes derniers choix restent sélectionnés.
- **Nouvel écran d'exercice** : la phrase française en haut, **les blocs en bas, sous le pouce**. Tu poses les blocs librement, tu touches un bloc posé pour l'enlever, et la phrase est vérifiée quand elle est complète. Les blocs mal placés deviennent rouges et redescendent.
- **Un seul bouton « Suivant »** après la réponse : dans les exercices, c'est l'app qui note. Du premier coup = Bien, au 2ᵉ essai = Hésitant, plus = Difficile, réponse regardée = Oublié. Les révisions normales gardent leurs cinq notes.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`), rien de nouveau dans la sauvegarde. Copie `kioku:backup:avant-v1.44` à la première ouverture.

## Nouveautés de la version 1.43 — 521 phrases de voyage, en boucle

- **521 nouvelles phrases de voyage**, découpées en blocs, avec leur traduction et une petite explication : **aéroport, hôtel, gare, bus et taxi, demander son chemin, restaurant, konbini, achats, visites, onsen, santé, problèmes, rencontres**. Certaines sont des phrases qu'**on te dira** (à la caisse, à l'hôtel, dans le train).
- **Les phrases du mode Exercice tournent en boucle** : à la fin d'un tour, **« Encore un tour »**, aussi longtemps que tu veux. Il n'y a **plus jamais 0 carte**.
- **Un tour = 10 phrases** : celles à revoir, **celles que tu viens de découvrir** (elles reviennent un tour sur deux), et environ **3 nouvelles**. Pour compléter, celles que tu n'as pas vues depuis le plus longtemps.
- Revoir une phrase en avance **ne dérègle pas ses révisions** ; un raté, lui, compte.
- Les phrases découvertes en Exercice **ne prennent plus la place des nouveaux mots** d'« Apprendre ».
- **Réviser** ouvre toujours le choix du mode, même quand les révisions du jour sont finies.
- **Première carte plus rapide** : la recherche des phrases d'exemple au début d'une séance prend beaucoup moins de temps.
- Toutes les nouvelles phrases ont leur **voix japonaise (Kurono)** et leur **voix française** enregistrées.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`), seulement un compteur optionnel en plus. Copie `kioku:backup:avant-v1.43` à la première ouverture.

## Nouveautés de la version 1.42 — Accueil façon Apple

- **Accueil réduit à l'essentiel** : ta **chambre** (ou ton village) au milieu de l'écran, et **tout en bas**, juste au-dessus de la barre, **trois cercles** : **Réviser** à gauche, la **boule Sora** au centre, **Apprendre** à droite.
- **Réviser** et **Apprendre** sont de petits anneaux : le nombre au centre = ce qui reste aujourd'hui, l'anneau se remplit au fil de la journée, une coche quand c'est fini.
- **Sora** est une **petite perle blanche** qui respire. Un toucher lance la conversation.
- **Examens** a déménagé dans l'onglet **Cartes** (petit bouton en haut, à côté du ＋).
- **« 2 minutes »** et **« +10 révisions »** sont maintenant dans le choix du mode, quand tu touches Réviser.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`). Copie `kioku:backup:avant-v1.42` à la première ouverture.

## Nouveautés de la version 1.41.1 — Sora te reprend quand tu te trompes

- **Sora ne dit plus que c'est bon quand c'est faux.** Une phrase fausse n'est plus jamais validée, même si Sora a deviné ce que tu voulais dire.
- **Grosse erreur ou tu galères : pause en français.** Sora s'arrête net (« Attends Arnold, petite pause »), te dit **ce qui n'allait pas** (le mauvais mot, la mauvaise particule, le verbe mal conjugué) et **comment il fallait le dire**.
- **Tu redis la bonne phrase**, bloc par bloc si besoin, puis **on reprend le même moment de la scène** pour que tu l'emploies pour de vrai.
- **Tu as perdu le fil ?** Sora te redit en français où on en est dans la scène, puis reprend plus simplement, ou te propose de **recommencer la scène**.
- Si tu rates **deux répliques de suite**, l'app le repère et demande à Sora de faire cette pause tout de suite.
- Les **petites fautes** qui ne gênent pas le sens restent corrigées en douceur, sans arrêter la conversation.

**Sécurité** : format de sauvegarde inchangé, copie automatique `kioku:backup:avant-v1.41.1` au premier lancement.

## Nouveautés de la version 1.41 — Accueil épuré

- **Accueil beaucoup plus simple** : il ne reste que **Révisions du jour** (Réviser + Apprendre) et **Examens**.
- **Ton niveau en petit en haut à droite**, à la place de la série de jours. Un toucher ouvre **Progrès**.
- **Parler avec Sora** devient une **petite icône blanche en bas du bloc Révisions du jour**.
- Retirés de l'accueil : **Ta pile de livres**, la carte **Niveau + Route du JLPT** (la route reste dans **Progrès**) et la fenêtre **Aujourd'hui** (objectif, défis, série). **Les défis continuent de compter** et de donner leur XP ; ils s'affichent toujours en fin de séance.
- **Accueil plus rapide** : en mode chambre, le village n'est plus calculé du tout.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`), rien n'est supprimé des données. Copie `kioku:backup:avant-v1.41` à la première ouverture.

## Nouveautés de la version 1.40.1 — 会話 épuré et sans erreur de relance

- **Relancer une conversation marche** : sur iPhone, la 2e séance affichait « The request is not allowed by the user agent… ». Le micro est maintenant demandé **au moment où tu touches « Commencer »**, et gardé pour toute la séance.
- Si le micro refuse quand même, un message clair en français et un bouton **Réessayer**.
- **Écran de conversation épuré, façon ChatGPT voix**, en noir et blanc sobre (plus de violet) avec Sora en **sphère blanche nuageuse** : plus d'objectifs à l'écran (ils comptent toujours), **Sora en grand en haut**, les réglages **Texte · 漢字 · かな · rōmaji · FR · ゆっくり** en petit tout en haut, l'en-tête collé en haut de l'écran.
- **Une seule icône micro** en bas, au centre : touche-la pour **couper / rouvrir le micro** (rouge = coupé). À gauche **Réécouter**, à droite **Plus simple**, collés en bas de l'écran.
- **Barre du bas de l'app plus basse** : collée juste au-dessus de la barre d'accueil de l'iPhone.
- **Sora bouge avec sa voix** : la sphère grossit et respire au rythme de ce qu'elle dit.
- **Traduction FR phrase par phrase**, pendant qu'elle parle (plus besoin d'attendre la fin de sa réplique).
- **Traduction FR plus rapide** : la traduction (et les kana, les idées de réponse) est demandée sans « réflexion » du modèle, environ 1 à 2 s au lieu de 4 à 5 s.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`). Copie `kioku:backup:avant-v1.40.1` à la première ouverture.

## Nouveautés de la version 1.40 — 会話 en direct, comme un appel

- **Mode Direct par défaut** : Sora t'écoute et te répond **en voix directe** (Gemini Live), sans passer par l'écrit. Plus d'attente de plusieurs secondes entre chaque réplique : c'est **comme un appel** avec ChatGPT voix.
- **Tu peux lui couper la parole** : si tu parles pendant qu'elle parle, elle **se tait tout de suite** et répond à ce que tu viens de dire.
- **Le micro s'ouvre pendant la connexion** : la séance démarre plus vite.
- **Fin de ta phrase** : 1,4 seconde de silence (au lieu de 1,8 s), pour qu'elle réponde plus vite sans te couper quand tu cherches tes mots.
- **Rien ne casse** : si le mode Direct ne répond pas, Kioku **passe tout seul en « Pas à pas »** (l'ancien mode Strict, chaque phrase vérifiée) et te le dit.
- Les **scènes**, la **traduction FR**, le **mode voiture** et les **idées de réponse** marchent dans les deux modes.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`). Copie `kioku:backup:avant-v1.40` à la première ouverture.

## Nouveautés de la version 1.38 — 会話 façon Praktika

- **Sora est un vrai coach** : quand tu dis que tu ne comprends pas (「わからない」, « je comprends pas », un silence), il **redit la même idée autrement, plus simple**, ou te propose un choix ; si ça bloque encore, il le dit **en français** puis redonne la version japonaise simple. Il **te rassure en français** quand il faut (« Pas de souci, tu y es presque ! »), encourage avant de corriger, **fête tes réussites**, et t'aide à **construire ta phrase pas à pas**.
- **Traduction française** sous chaque réplique de Sora (bouton **FR**, ou réglage **Français : Écran**).
- **Mode voiture** (réglage **Français : Voix**) : sans regarder l'écran, Sora **redit chaque réplique en français**, et quand tu bloques 7 secondes, il te **souffle quoi répondre** (« Tu peux dire par exemple : … ») puis la phrase japonaise lentement.
- **Rythme « Lent »** : Sora parle lentement et commence par des phrases faciles dès le début.
- **Idées de réponse plus claires** : chaque idée montre tout de suite **la phrase entière et sa traduction** (toucher = lecture en kana et rōmaji).

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`). Copie `kioku:backup:avant-v1.38` à la première ouverture.

## Nouveautés de la version 1.37 — 会話 plus vivant

- **Sora est plus vivant** : il **réagit d'abord** à ce que tu dis (「へえ〜！」「ほんと？」「いいなあ」, jamais deux fois pareil), **ne répète plus ta phrase**, partage un petit bout de lui (souvenir, avis, blague) et **relance avec une question liée à ta réponse**. Une faute est corrigée en 2-3 mots dans sa réaction, pas en redisant toute ta phrase.
- **Sora ne lit plus ses consignes à voix haute** : la voix recevait une consigne (« Lis en japonais, lentement… ») avant chaque phrase, et la lisait. Elle ne reçoit plus que la phrase ; le ralenti (ゆっくり, paliers faciles) est fait dans l'app, sans changer la hauteur de la voix.
- **Plus de bruit de souffle** à la fin des phrases : la fin de chaque réplique est nettoyée (coupée après la dernière syllabe, avec un fondu).
- **Sora attend que tu aies fini** : tu peux chercher tes mots. La fin de ta phrase = environ 2 secondes de silence (avant : 1,2 s). Sora ne relance plus tout seul au bout de 9-10 s, mais seulement après 40 s.
- **Des idées pour répondre** : quand c'est ton tour et que tu ne dis rien pendant 7 s (ou si tu touches **💡 Des idées pour répondre**), 3 débuts de phrase apparaissent sous la conversation (simple, à ton niveau, plus riche). Touche-en un pour voir la phrase entière et sa traduction, **＋** pour en faire une **carte** dans tes révisions.
- **Bilan** : une section **« Là où tu as bloqué »** reprend toutes les idées montrées, avec **＋** ou **Tout ajouter**.
- **Plus d'arrêt « high demand » (503)** : si Gemini est saturé, Kioku réessaie tout seul puis passe à un autre modèle ; la conversation ne s'arrête que si aucun ne répond.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`), les idées ajoutées sont des cartes perso normales. Copie `kioku:backup:avant-v1.37` à la première ouverture.

## Nouveautés de la version 1.36.1 — 会話 marche sur iPhone

- **Correction** : sur iPhone, 会話 s'arrêtait tout de suite avec « AudioSession category is not compatible with audio capture ». Kioku réglait le son en **lecture seule** (pour jouer même en mode silencieux), ce qui **bloquait le micro**. Pendant 会話, le son passe maintenant en **lecture + micro**, puis revient comme avant en sortant.
- Même correction pour l'enregistrement au micro des autres exercices.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`). Copie `kioku:backup:avant-v1.36.1` à la première ouverture.

## Nouveautés de la version 1.36 — 会話 : parler avec Sora

- Sur l'accueil, une carte **« 会話 · Parler avec Sora »** (et une 4ᵉ tuile violette dans le choix du mode). Sora est un tuteur japonais qui **reste à ton niveau** : il connaît **tes mots retenus**, tes mots en cours, **tes erreurs fréquentes** et ce que tu lui as raconté.
- **Les séances** : 8 **scènes de voyage** (restaurant à Kyoto, ryokan à Hakone, shinkansen, konbini, chemin, pharmacie, objet perdu, Osaka), **chacune rejouée 3 fois** avec des objectifs et un imprévu différents ; **Libre** (il se souvient de toi) ; **Particules** (une vraie conversation construite sur tes erreurs) ; **Débat**, **Histoire**, **Jeux**.
- **Environ 10 minutes, 20 à 30 répliques** : arrivée, objectifs, imprévu, puis **« aller plus loin »** (il sort du script et te pose des questions comme un vrai Japonais).
- **5 paliers de difficulté qui changent à chaque réplique** : il descend tout de suite si tu te tais, dis 「え？」「もう一回」「わからない」 ou fais 2 erreurs de suite ; il monte après 3 bonnes réponses.
- **Correction** : sur tes particules, comparatifs et citations, il te donne d'abord **un indice** et tu réessaies. La carte orange à l'écran montre le point, et **« Voir la correction »** si besoin. Dis **« explique »** : il passe **en français**, va au fond (règle, nuance, exemples, piège, mini-test), puis reprend la scène.
- **Deux modes** : **Strict** (chaque phrase de Sora est **vérifiée avant d'être lue** : jamais de mot que tu ne connais pas, 2-3 s d'attente) et **Fluide** (voix en direct, réponse immédiate ; Kioku le recadre en pleine séance s'il devient trop dur). **Parole** : Libre ou Appuyer (tu tiens le bouton).
- **Texte caché par défaut**, avec **Kanji · Kana · Rōmaji** au choix. Boutons **Réécouter**, **Plus simple**, **ゆっくり**.
- **Bilan** : objectifs, % de phrases justes, palier final, versions plus naturelles, mot nouveau. **Tes erreurs deviennent des cartes perso** (5 au plus, marquées « 会話 ») dans tes révisions.
- **Budget** : 300 minutes par mois au plus (environ 10 min par jour), compté et bloqué côté serveur.
- **L'app reste aussi rapide** : 会話 n'est **chargé que quand tu l'ouvres** (rien de plus au démarrage ni pendant tes révisions). Si un souci arrive dans 会話, **seul 会話 se ferme** : tes cartes et le reste de l'app continuent normalement.
- **À faire une fois** : créer une clé sur aistudio.google.com (avec une alerte de budget) et l'ajouter dans Supabase → Edge Functions → Secrets → `GEMINI_API_KEY`. La clé ne quitte jamais Supabase. Le code de la fonction est dans `supabase/functions/kaiwa/`, les tables dans `supabase/kaiwa.sql`.

**Sécurité** : format de sauvegarde inchangé (`kioku:v1`), rien de nouveau dans la sauvegarde (les cartes créées sont des cartes perso normales ; la mémoire de Sora est dans une table à part, `kaiwa_memory`). Copie `kioku:backup:avant-v1.36` à la première ouverture.

## Nouveautés de la version 1.35 — Révisions et nouveaux mots séparés

- Sur l'accueil, **« Révisions du jour » à gauche** : seulement les mots et phrases **déjà appris** qu'il faut revoir.
- **« Nouveaux mots » à droite** : un bouton à part pour **apprendre des mots jamais vus**, par **lots de 5**.
- Les révisions commencent par **les mots pas vus depuis le plus longtemps** : ce sont ceux que tu risques le plus d'oublier.
- **Gros retard** (plus de 150 cartes) : il est **étalé sur plusieurs jours**, les plus oubliées d'abord. « +10 révisions » reste possible.
- **Nouveaux mots par jour en Auto** : 10 au départ, **moitié moins** si les révisions s'accumulent (plus de 120) ou si tu réussis moins de 80 % sur 7 jours, **+5** quand tout va bien (plus de 90 % et moins de 60 révisions). Toujours entre 3 et 20. On peut repasser en **Fixe** dans Réglages.
- Quand les révisions sont finies, l'accueil affiche **« Révisions finies ✓ »** et le bouton Nouveaux mots s'allume en vert.

**Sécurité** : format de sauvegarde inchangé, un seul réglage optionnel ajouté ; copie automatique `kioku:backup:avant-v1.35`.

## Nouveautés de la version 1.34.1 — Plus rapide

- **Passer d'une carte à l'autre est environ 2 fois plus rapide** : pendant une séance, l'accueil restait calculé en arrière-plan et refaisait toutes les files de révision à chaque carte. Il n'est plus affiché pendant la séance.
- **Le téléchargement des voix se met en pause pendant une séance** (et pendant l'écoute en boucle), puis reprend après. Deux sons à la fois au lieu de quatre, et une fois tout téléchargé, l'app ne relit plus toute la liste à chaque démarrage.
- **Démarrage plus léger** : les comptes « Mots / Phrases / Exercice » ne sont calculés qu'à l'ouverture du choix du mode.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), rien de changé dans la sauvegarde. Copie `kioku:backup:avant-v1.34.1`.

## Nouveautés de la version 1.34 — Mode Exercice : construire des phrases justes

- Au départ d'une séance, une **3ᵉ tuile : Exercice** (crayon orange), à côté de Normal et En boucle.
- Tu choisis l'exercice à chaque fois, du plus simple au plus dur :
  - **Trous** : 1 ou 2 blocs manquants, avec des pièges sur les particules.
  - **Blocs** : toute la phrase est en morceaux mélangés (plus 1 ou 2 pièges de particule), tu les remets **dans l'ordre**.
  - **Écrire** : tu écris toute la phrase, en **kana, kanji ou rōmaji**. « wa » ou « ha » pour は, « e » ou « he » pour へ. **Une petite faute de frappe passe**, mais **jamais une mauvaise particule** : l'app te dit laquelle (« vérifie la particule に »). Deux essais, et un **Indice** (le début de la phrase) si besoin.
- **Points en plus** : Blocs ×1,5, Écrire ×2.
- **Ça compte dans tes révisions** : une phrase réussie avance dans son planning, comme en mode Normal (Écrire du premier coup = Facile, petite faute = Bien, au 2ᵉ essai = Difficile).
- **Les phrases du voyage d'abord** (hôtel, gare, chemin, restaurant, courses), puis celles **pour parler avec les gens**, puis le reste. Tes phrases du jour, plus **10 nouvelles phrases** à chaque fois.
- **100 nouvelles phrases** : 70 pour le voyage (check-in, wifi, consigne, onsen, quai, correspondance, taxi, commander, allergie, payer séparément, détaxe…) et 30 pour discuter (d'où tu viens, depuis quand tu apprends, ton travail, échanger LINE, te faire corriger…). Avec le point clé 💡, la voix de Kurono et la traduction lue.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), rien de nouveau dans la sauvegarde. Copie `kioku:backup:avant-v1.34` à la première ouverture.

## Nouveautés de la version 1.33 — Des nouvelles cartes à chaque séance, vocabulaire N3 complet

- **Le problème** : avec beaucoup de cartes en retard (plus de 300), l'app ne glissait qu'**une nouvelle carte toutes les 14 révisions**. Résultat : 3 ou 4 nouvelles par jour, et les nouvelles phrases n'arrivaient presque jamais.
- **Une nouvelle carte sur 3**, dès le début de la séance : 2 révisions, 1 nouvelle, 2 révisions, 1 nouvelle… Réglable dans **Réglages → Objectifs → Nouvelles cartes dans la séance** (1 sur 2, 1 sur 3, 1 sur 5).
- **Nouvelles phrases par manche** : **1 ou 2** (2 par défaut), le reste des nouvelles cartes, ce sont des mots. Les phrases prioritaires de la 1.32 (N5, puis N4, puis N3) passent toujours en premier.
- **30 nouvelles cartes par jour** au lieu de 15 (réglable jusqu'à 100). Changé une seule fois : si tu remets une autre valeur, elle reste.
- **Vocabulaire N3 complet** : **1 292 mots N3** en plus (liste JLPT ouverte, traduite en français), avec la voix de Kurono et la traduction lue. Ils arrivent **après tes mots N4**, les plus courants d'abord. Ton N5 et ton N4 étaient déjà complets.
- L'accueil affiche maintenant « nouvelles cartes (mots + phrases) » au lieu de « nouveaux mots ».
- **Sécurité** : même format de sauvegarde (`kioku:v1`), deux réglages optionnels en plus, les anciens mots gardent leur numéro. Copie `kioku:backup:avant-v1.33` à la première ouverture.

## Nouveautés de la version 1.32 — 300 phrases naturelles, focus particules

- **300 nouvelles phrases** : **100 en N5, 100 en N4, 100 en N3**, écrites comme un Japonais parle vraiment (le ton des vidéos de Ken et Shun), pas comme un manuel.
- Les thèmes : **« Dans ma tête »** (ce qu'on se dit tout seul : « あれ、鍵がない », « 何曜日だっけ »), **Voyage** (bagages, cabine, correspondances, porte d'embarquement), **Hôtel** (check-in, **wifi** et mot de passe, consigne), **Gare** et directions, **Comparer** (より, のほうが, 一番, ほど〜ない, に比べて, 〜ば〜ほど), **Citer** (と言う, って, らしい, そうです, によると, んだって), la vie de tous les jours et les rencontres.
- **Le point clé au verso** : sous la traduction, une ligne 💡 explique la particule ou la tournure de la phrase (ex. « **より** = « que » : A は B より… »), avec le japonais **en couleur**.
- **Pièges sur les particules** dans les phrases à trous : quand le bloc caché contient une particule (駅で, 鍵がない), l'app propose le même bloc avec une autre particule (駅に, 駅を). Il faut vraiment choisir la bonne. Les échanges qui seraient souvent justes aussi (は ↔ が, に ↔ へ…) ne sont jamais proposés. Ça marche aussi pour les anciennes phrases.
- **En priorité** : les nouvelles phrases passent avant les nouveaux mots du jour, **N5 d'abord, puis N4, puis N3** (en tournant entre les thèmes). Une fois toutes vues, le mélange habituel mot / phrase revient. Le choix **Mots** au départ d'une séance les laisse de côté.
- Toucher un mot d'une nouvelle phrase montre aussi son sens et sa forme de base ; les lectures suivent les kana de la phrase (何 = なに ou なん, 辛い = からい…).
- Voix : traductions françaises enregistrées (Piper), japonais avec la voix de Kurono.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), rien de nouveau dans la sauvegarde (les phrases sont dans l'app ; les anciennes gardent leur numéro). Copie `kioku:backup:avant-v1.32` à la première ouverture.

## Nouveautés de la version 1.31 — Fin de manche « Tes mots »

- Entre deux manches, l'écran montre maintenant **ce que tu sais**, plus d'emoji ni d'XP :
  - un grand compteur **« mots et phrases que tu connais »** qui défile jusqu'au nouveau total, avec **« +N dans cette manche »** ;
  - tes barres **JLPT N5 / N4 / N3** (part des mots de chaque niveau que tu connais), avec **en doré** le morceau gagné pendant la manche ;
  - **« Kanji qui s'allument »** : les kanji des cartes de la manche. Un kanji **s'allume quand tu connais 2 mots qui le contiennent** ; ceux qui viennent de s'allumer brillent en doré, et l'écran dit s'il ne manque plus qu'un mot (« Encore 1 mot avec 案 »).
- La liste **« À revoir »** (mots ratés ou difficiles) reste, en plus compact.
- **« Sans faute ✓ »** ne s'affiche que s'il n'y a vraiment eu ni raté ni « Difficile » (avant, « Aucun raté » s'affichait même avec des « Difficile »).
- « Connu » = la règle habituelle de l'app : carte retenue (révision à 3 jours ou plus).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), rien de nouveau dans la sauvegarde (tout est calculé à partir des cartes). Copie `kioku:backup:avant-v1.31` à la première ouverture.

## Nouveautés de la version 1.30 — Temps total de japonais

- Dans **Réglages → Mon japonais**, une ligne **« Temps total de japonais »** : une **estimation** pour te repérer, à part du temps passé dans l'app.
- **Départ** : du 1er septembre au 9 décembre, 72 jours du lundi au vendredi à 45 min, moins ~10 % de jours sautés → **65 jours × 45 min = 48 h 45**.
- En touchant la ligne : **+15 min · +30 min · +45 min · +1 h** pour ajouter une séance toi-même, et **« Annuler le dernier ajout »** en cas d'erreur. Les ajouts se synchronisent entre le téléphone et le PC.
- Pour info, le **temps passé dans Kioku** est affiché dessous, mais **ne s'ajoute pas** (tes séances de 45 min le comprennent déjà).
- **Sécurité** : même format de sauvegarde (`kioku:v1`) ; le temps est rangé dans l'historique (`ach`, clés `jt:`), comme les écoutes et les défis. Copie `kioku:backup:avant-v1.30` à la première ouverture.

## Nouveautés de la version 1.29 — Tout, Mots ou Phrases

- Quand tu touches **Commencer** et que **Normal** est choisi, une petite barre propose **Tout · Mots · Phrases**, avec le nombre de cartes de chacun. **Tout** = ta séance habituelle (mots et phrases mélangés).
- **Mots** : seulement les mots (à revoir + nouveaux). **Phrases** : seulement les phrases. Les **nouvelles cartes du jour** sont prises dans ce que tu as choisi.
- Ce que tu n'as pas fait **attend** : après une séance « Phrases », les mots à revoir restent sur l'accueil, à faire après ou demain.
- Le choix **revient à « Tout »** à chaque fois. La lecture en boucle garde son propre réglage dans le ＋.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes, rien de nouveau dans la sauvegarde. Copie `kioku:backup:avant-v1.29` à la première ouverture.

## Nouveautés de la version 1.28 — Voix de Kurono, vitesse réglable, accueil épuré

- **Nouvelle voix japonaise : 玄野武宏 (Kurono Takehiro)** de VOICEVOX, plus naturelle, lue **posément** (un peu plus lente, virgules mieux marquées). Tous les mots, phrases et blocs ont été réenregistrés, et elle sert **partout** : séances, écoute en boucle, morceaux qu'on touche. Les anciens sons de Ryūsei déjà sur le téléphone sont effacés et remplacés (téléchargement une fois, en arrière-plan, comme avant).
- **Vitesse de la voix réglable** dans le **＋ de l'écoute en boucle** : un curseur 🐢 → 🐇, de ×0,7 à ×1,3 (normale au milieu). La voix est ralentie ou accélérée **sans devenir grave ou aiguë**. En lâchant le curseur, tu entends un exemple. Le réglage ne vaut que pour l'écoute en boucle.
- **Écoute coupée** (appel, appli quittée) : au retour, 4 choix : **Reprendre** là où tu étais (avec le temps qui restait), **Recommencer** la même liste depuis le début, **Dur** (on réécoute ce qui est passé) ou **Facile** (d'autres mots).
- **Le mode voiture est retiré** : il reste **Normal** et **Lecture en boucle** (mains libres, pour la voiture).
- **Nouveau choix du mode** : deux tuiles façon réglages de l'iPhone, un **livre** pour Normal et une **voiture** pour la lecture en boucle. Le dernier choix reste présélectionné.
- **Accueil épuré** : la bulle de Yuki et la « Mission du jour » laissent place à une carte **« Révisions du jour »** bleu nuit, avec un **anneau** qui se remplit au fil des cartes du jour, le nombre de cartes, le temps estimé et un bouton **Commencer**. « 2 minutes » et « +10 révisions » restent dessous.
- Crédit : « VOICEVOX:玄野武宏 » (affiché dans les réglages de l'écoute).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes, rien de nouveau dans la sauvegarde (la vitesse et l'écoute coupée restent sur le téléphone, à côté). Copie `kioku:backup:avant-v1.28` à la première ouverture.

## Nouveautés de la version 1.27 — Les voix marchent sans réseau

- **Écoute sans Internet** (montagne, tunnels) : au lancement, l'app télécharge **une seule fois** toutes les voix (Ryūsei + voix française, environ 50 Mo) sur le téléphone, en arrière-plan. Si le réseau coupe, ça reprend tout seul plus tard. Réglages → Voix japonaise → **« Voix sans réseau »** montre où ça en est.
- **Plus de blocage** : avant, sans réseau, l'app attendait le son indéfiniment et l'écoute restait figée après une phrase (il fallait toucher l'écran). Maintenant un son introuvable est abandonné au bout de 3,5 s et l'écoute continue toute seule ; le mode voiture aussi.
- **Plus jamais la voix féminine de l'iPhone** pour un mot ou une phrase enregistré par Ryūsei : si son son n'est pas disponible, l'app prend une voix d'homme de l'iPhone s'il y en a une (Otoya, Hattori), sinon elle se tait et le texte reste à l'écran. Seules tes cartes perso gardent la voix choisie dans les réglages.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes, rien de nouveau dans la sauvegarde. Copie `kioku:backup:avant-v1.27` à la première ouverture.

## Nouveautés de la version 1.26 — Ryūsei pour de vrai, partout

- **Nouveau résumé de fin de séance** (maquette validée) : trois **anneaux** façon Apple (objectif du jour, retenues, temps), tes XP, ta série et ton temps total ; la courbe **« Tu retiens de mieux en mieux »** (bonnes réponses semaine par semaine depuis le début) ; tes **mots retenus** avec une **date estimée pour le N4 solide** (1 190 mots) à ton rythme des 14 derniers jours, et si tu accélères ; **« Cette semaine vs ta 1re semaine »** ; les mots qui t'ont résisté, avec un bouton pour les revoir. L'entraînement libre garde son petit bilan.
- La courbe des mots retenus est **reconstituée pour le passé** (l'app ne gardait pas ce chiffre jour après jour) ; à partir de maintenant, il est relevé chaque jour à la fin de ta 1re séance.
- **Ryūsei, style posé (しっとり)** : la voix a été réenregistrée dans un style plus calme et moins robotique, avec un son de meilleure qualité.
- **La voix de Ryūsei se joue enfin sur iPhone** : l'iPhone refusait de lire les sons enregistrés quand ils ne partaient pas directement d'un tap (carte qui se retourne, écoute qui avance seule, mode voiture). L'app prenait alors la voix de secours de l'iPhone (féminine). Les sons passent maintenant par un autre lecteur (Web Audio), que l'iPhone laisse jouer seul une fois qu'on a touché l'écran. Chaque tap le réactive (après un appel, par exemple), et il joue même téléphone en mode silencieux.
- **Plus que Ryūsei, même en mode normal** : les morceaux qu'on touche pour les entendre (blocs des phrases, variantes, mots dans les phrases) ont aussi été enregistrés avec sa voix.
- **Écoute en boucle** : le son suivant est préparé pendant que le précédent joue (pas de blanc entre deux cartes).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes, rien de nouveau dans la sauvegarde. Le relevé quotidien des mots retenus est rangé dans l'historique (`kw:` + date). Copie `kioku:backup:avant-v1.26` à la première ouverture.

## Nouveautés de la version 1.25 — Une vraie voix japonaise

- **Nouvelle voix japonaise** : tous les mots, phrases et blocs ont été enregistrés avec la voix **青山龍星 (Aoyama Ryūsei)** de VOICEVOX, gratuite, posée et bien articulée, un peu ralentie pour bien entendre les particules. Partout dans l'app : séances, écoute en boucle, mode voiture, bibliothèque. La voix de l'appareil ne sert plus que pour tes cartes perso.
- **Lectures vérifiées** : quand la voix lisait un kanji autrement que la carte (ex. 何 lu « nani » au lieu de « nan », 晴れる, 明後日…), elle lit les kana de la carte à la place (71 cas).
- **Phrases et blocs lus 2 fois** dans l'écoute en boucle : tout de suite, puis **4 s plus tard**, avant la fin du décompte. Le décompte s'allonge tout seul pour les longues phrases (jusqu'à 12–15 s). Les mots seuls restent lus une fois.
- **Mode voiture** : pareil, une phrase est relue une 2e fois pendant que tu réfléchis.
- Crédit : « VOICEVOX:青山龍星 » (affiché dans les réglages de l'écoute).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes, rien de nouveau dans la sauvegarde. Copie `kioku:backup:avant-v1.25` à la première ouverture.

## Nouveautés de la version 1.24 — L'écoute tourne vraiment

- **Plus les mêmes mots à chaque écoute** : l'app retient ce qui est déjà passé. Chaque nouvelle écoute commence par ce que tu n'as **jamais entendu**, puis par ce que tu as entendu **il y a le plus longtemps**. Ça marche pour les mots ratés, les mots nouveaux, les phrases et les blocs.
- **Écoute coupée en route** (appel, autre appli, appli fermée) : ce que tu as entendu et le temps passé sont **gardés**. En revenant dans l'écoute, l'app demande : « Ton écoute (6 min) : plutôt **dur** ou **facile** ? ». **Dur** → tu réécoutes une fois chacun ces éléments. **Facile** → un nouveau tour avec d'autres.
- Même question à la fin d'une écoute complète (5, 10, 15, 20 min). Les écoutes longues (30 min et plus, en enchaînant les tours) ont maintenant **plus de 300 éléments différents** avant de repasser par les mêmes.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes. Ce qui est déjà passé dans l'écoute reste sur l'appareil (pas dans la sauvegarde). Copie `kioku:backup:avant-v1.24` à la première ouverture.

## Nouveautés de la version 1.23 — Rōmaji au retournement et réécoute

- **Rōmaji quand la carte se retourne** : dans l'écoute en boucle et le mode voiture, dès que la traduction apparaît, le **rōmaji** s'affiche sous les kana. Avant, rien : on écoute d'abord.
- **« C'était compliqué ? »** à la fin d'une écoute (5, 10, 15, 20 min) : **Oui** → on réécoute **une fois chacun** les mots, phrases et blocs qui viennent de passer, puis la question revient. **Non** → on repart pour un tour normal, à la suite, avec la même durée. L'écoute ne note toujours rien : ta progression ne bouge pas.
- **Le temps d'écoute compte dans « Progrès »** (et pour le défi « Pratiquer 10 minutes ») : chaque minute de lecture, réécoute comprise, s'ajoute à ton temps de pratique. Le mode voiture était déjà compté (comme une séance normale).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes ; le temps d'écoute va dans le compteur de secondes qui existait déjà. Copie `kioku:backup:avant-v1.23` à la première ouverture.

## Nouveautés de la version 1.22 — Blocs de phrases et vraie voix française

- **Blocs de phrases** dans l'écoute en boucle : **149 morceaux tout faits** comme « やっぱりそうか » (c'est bien ce que je pensais), « 寝てるから大丈夫です » (il dort, donc ça va) ou « ちょっと聞きたいんですけど » (j'aurais une petite question). Ils viennent des vidéos de Shun et Ken-san et des phrases de l'app.
- **Chaque bloc est expliqué** sous la traduction : pourquoi から ou ので, ce que change けど en fin de phrase, la différence entre まで et までに, entre おいしそう (ça a l'air bon) et 降るそうです (il paraît que), entre よ et ね…
- **Format d'écoute** dans le **＋** : **Tout** (mots ratés, mots nouveaux, phrases et blocs mélangés), **Mots**, **Phrases** ou **Blocs**. L'ordre des réglages : format, durée, temps pour réfléchir.
- **« Précédent » relit vraiment** le mot d'avant (sur iPhone, le son ne repartait pas toujours). En pause, précédent et suivant font entendre le mot choisi.
- **Voix française naturelle** : toutes les traductions (mots, phrases, blocs) ont été enregistrées avec une voix gratuite et agréable (Piper « siwis »), pour l'écoute et le mode voiture. Les sons se téléchargent au fil de l'écoute et restent sur le téléphone. La voix de l'appareil ne sert plus que pour tes cartes perso.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes, rien de nouveau dans la sauvegarde (le format d'écoute reste sur l'appareil). Copie `kioku:backup:avant-v1.22` à la première ouverture.

## Nouveautés de la version 1.21 — Néon, voiture et écoute

- **Nouveau look des séances** : fond de nuit avec une lueur **bleu néon**, le même pour la séance normale, le mode voiture et l'écoute. Au verso, le mot est dans un **cadre lumineux** avec sa lecture, puis le sens ; le type et le niveau (ex. « Verbe · N4 ») sont en haut.
- **Cinq anneaux néon** pour noter, en bas, sans texte : ✕ Oublié, 〜 Difficile, ? Hésitant, ✓ Bien, ✓✓ Facile.
- **Plus de triche avec le rōmaji** : un mot ou une phrase réussi **2 fois de suite** (Bien ou Facile) s'affiche **seulement en japonais**, sans bouton pour revoir le rōmaji. Une hésitation ou une erreur, et le rōmaji revient.
- **« Dis-la de mémoire »** : **1 phrase sur 3** (déjà vue) arrive ainsi au lieu des trous. Tu lis le français, tu dis la phrase à voix haute, tu affiches : la phrase apparaît en blocs lumineux (touche un bloc pour l'entendre). Tu notes toi-même.
- **Choix du mode** en touchant « Accepter la mission » : **Normal**, **Mode voiture** ou **Écoute en boucle**. Le dernier choix est gardé.
- **Mode voiture** : l'app dit le mot, te laisse répondre à voix haute, dit le sens en français, puis écoute **« bien », « facile », « encore » ou « difficile »**. Deux grosses touches ✕ et ✓ si la voix ne passe pas. L'écran reste allumé.
- **Écoute en boucle** : comme un lecteur de musique (précédent, lecture/pause, suivant). Le japonais, un décompte pour réfléchir, puis la traduction, et ça passe seul au suivant. Elle mélange **tes mots les plus ratés**, **des mots pas encore vus** et **des phrases** ; les mots bien connus n'y sont pas. Touche **＋** pour la durée (5 à 20 min) et le temps pour réfléchir (4 à 15 s). Rien n'est noté. Aussi accessible quand il n'y a plus de cartes à réviser.
- **Vocabulaire vérifié** : 13 corrections, dont 優しい (« gentil », pas « facile » : c'est 易しい), そこ (pas « fond »), 文章 (« texte »), けがする (« se blesser »), ずっと (au lieu de すっと), et les orthographes 落ちる, 楽しむ, 堅い, 下がる, 伯父さん, おかねもち.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes ; un seul champ facultatif ajouté (la série de réussites). Copie `kioku:backup:avant-v1.21` à la première ouverture.

## Nouveautés de la version 1.20 — La manche jusqu'à « Bien »

- **Dans une manche, une carte revient jusqu'à ce que tu dises « Bien »** : Oublié, Difficile ou Hésitant → elle repasse en fin de manche, encore et encore. La manche ne se termine que quand toutes ses cartes sont « Bien » (ou « Facile »). Seule ta première réponse fixe la date de la prochaine révision ; un nouveau raté la rapproche.
- **« Facile » éloigne vraiment la carte** : au moins **2 semaines**, et au moins **le double** de son intervalle d'avant (avant : 7 jours).
- **L'autre sens attend** : la carte français → japonais d'un mot n'arrive qu'**au moins une semaine** après ta dernière révision de ce mot (fini テレビ le lendemain dans l'autre sens).
- **Phrases à trous : le rōmaji en tout petit** sous chaque morceau, entre parenthèses — ex. 漢字が (kanji ga) — pour reconnaître un mot dont tu ne connais pas les kanji.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes. Copie `kioku:backup:avant-v1.20` à la première ouverture.

## Nouveautés de la version 1.19 — Simple et rapide

- **Tes séances ne contiennent plus que deux choses** :
  1. **Les mots**, en cartes classiques à retourner (comme Anki), **dans les deux sens** : japonais → sens, puis sens → japonais quand tu reconnais bien le mot. **Rien à écrire.**
  2. **Les phrases à trous par blocs** : la traduction, la phrase avec **1 trou** (**2** pour les phrases de 4 blocs ou plus), et des blocs à choisir. Tu touches les bons blocs, la carte se retourne toute seule. Les trous changent à chaque révision.
- **Retiré des séances** : les 4 étapes (Découvre, Reconstruis, Change un bloc, Dis-la de mémoire), le micro, les cartes « écris le mot », les cartes à trous de mots, les cartes de forme, l'échauffement, les phrases des vidéos glissées chaque jour et les phrases proposées en fin de séance. Les pages Oral, Écoute, Examens et Conjugaison restent accessibles à part.
- **Les phrases du quotidien commencent par les plus courtes** : 二人です, ここで食べます, これは何ですか, これにします, 何番線ですか…
- Toucher un mot d'une phrase au verso donne toujours son sens. Toujours **une seule fois par jour** par mot ou phrase (v1.18).
- **Réglages** : « Phrases à trous » (désactivé : la phrase en japonais, tu retournes la carte) et « Cartes dans l'autre sens ». Les réglages des exercices retirés ont disparu.
- **Sécurité** : même format de sauvegarde (`kioku:v1`). **Rien n'est effacé** : tes cartes à trous de mots, de forme et de vidéos restent dans ta sauvegarde, simplement plus proposées (un ancien appareil peut toujours les réviser). Copie `kioku:backup:avant-v1.19` à la première ouverture.

## Nouveautés de la version 1.18 — Des révisions qui varient

- **Une seule fois par jour** : un mot ou une phrase ne revient **qu'une fois par jour**, tous exercices confondus (carte, écriture, texte à trous, forme). Fini la même phrase 50 fois avec des exercices différents.
- **Si tu te trompes**, la carte revient **une seule fois en fin de séance**, puis on passe à demain. Une nouvelle carte « Hésitant » revient **demain** (plus de boucle 1 min → 10 min). Une phrase réussie aux 4 étapes revient demain.
- **Toutes tes révisions dues, chaque jour** : la limite de 30 révisions par jour est retirée (tu peux la remettre dans Réglages). Si tu remets une limite, ce sont **les cartes que tu risques le plus d'oublier** qui passent d'abord, souvent **des mots appris il y a longtemps**, plus toujours les mêmes mots difficiles (頼む…).
- **Révisions mélangées** : jamais deux cartes du même thème à la suite quand c'est possible.
- **Texte à trous** : la phrase utilisée **change d'un jour à l'autre**, et une même phrase ne sert jamais à deux mots le même jour.
- **150 nouvelles phrases de la vie quotidienne**, écrites à la main et apprises **en premier** : **commander** (二人です、これを一つお願いします、持ち帰りで…), **demander** (〜てもらえますか、〜が欲しいです、〜たいです), **courses / konbini**, **gare**, **hôtel**, **rencontres**, **maison**, **rendez-vous**. Chacune a ses blocs, ses variantes et le sens de chaque mot. Les sujets plus riches (opinions, émotions, travail) arrivent après.
- **Nouvelles cartes du jour** : un mot, une phrase, un mot, une phrase… et les phrases **tournent entre les thèmes** (resto, puis demandes, puis courses, puis gare…). Les phrases des vidéos tournent aussi entre les vidéos.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), mêmes cartes ; les 150 phrases ont de nouveaux numéros (s159 à s308), les anciennes gardent les leurs. Un repère `m:revisions18` dans les trophées pour ne retirer la limite qu'une fois. Copie `kioku:backup:avant-v1.18` à la première ouverture.

## Nouveautés de la version 1.17 — Les phrases par blocs

- Chaque phrase est découpée en **blocs** qui ont du sens : **今日は / 今から / 買い物に / 行きます**. Les kanji ne sont jamais coupés en deux.
- **Une nouvelle phrase passe par 4 étapes**, dans tes révisions :
  1. **Découvre** : les blocs avec leur lecture et la traduction. Touche un bloc pour l'écouter.
  2. **Reconstruis** : les blocs sont mélangés, tu les remets dans l'ordre à partir du français.
  3. **Change un bloc** : la même phrase avec un bloc différent (ex. **電車で → バスで**), tu choisis le bon bloc.
  4. **Dis-la de mémoire** : tu dis la phrase **au micro**, ou tu l'écris (kanji, kana ou rōmaji) avec **⌨️ Écrire plutôt**.
- **Ensuite, aux révisions** : tant que la phrase est récente, tu la **reconstruis** (avec un bloc intrus en plus) ; quand elle tient **une semaine**, tu la **dis de mémoire**.
- À la fin, la carte se retourne avec **une note proposée** (Bien si c'est juste, Hésitant avec des erreurs) : tu peux toujours en choisir une autre.
- Le micro se trompe parfois sur un mot : à partir de 4 blocs, **un bloc manqué est pardonné**, et un bouton **« En fait, je l'ai bien dite »** est là si besoin.
- **430 phrases** ont une variante écrite à la main pour l'étape « Change un bloc » (phrases du deck et des vidéos). Pour les formules toutes faites (おはようございます…) et quelques bouts de phrases des vidéos, cette étape est sautée.
- **Touche un mot** d'une phrase (verso des cartes, échauffement, phrases des vidéos, bibliothèque, blocs) : une bulle donne **sa forme de base**, sa lecture, **son sens** et **la grammaire**. Ex. **撮って** → forme de base **撮る (とる)** « prendre (une photo) », forme en て, et la tournure **〜てもいいですか : « puis-je… ? »**. Les particules (を, に, は…) sont expliquées aussi.
- **Les 158 phrases du deck ont été relues et corrigées** pour sonner comme du vrai japonais parlé : plus de **私は** à chaque phrase, des formules qu'on entend vraiment (**袋は大丈夫です**, **荷物を預かってもらえますか**, **ご出身はどちらですか**…), et la lecture découpée mot par mot (**とって も**, plus **とっても**). Ta progression sur chaque phrase est gardée. Les phrases des vidéos restent telles qu'elles sont dites.
- Les points de ta pile de livres ne changent pas : **1 phrase retenue = 3 points**. Le nombre de phrases par jour ne change pas non plus.
- **Réglages → Objectifs → Phrases par blocs** : tu peux revenir aux anciennes cartes de phrase.
- **Sécurité** : même format de sauvegarde (`kioku:v1`) et **mêmes cartes de phrase** qu'avant : un ancien appareil peut toujours les réviser. Un seul réglage optionnel ajouté (`sentenceBlocks`). Ton choix micro / clavier reste sur l'appareil (`kioku:blocs:clavier`). Copie `kioku:backup:avant-v1.17` à la première ouverture.

## Nouveautés de la version 1.16 — Une chambre plus grande et plus vivante

- **Nouvelle peinture**, plus large et plus réaliste : on voit **toute la chambre**, le bureau, le lit, la fenêtre et la ville.
- **Elle est là** : allongée sur le lit, son téléphone à la main, **Yuki** blotti contre elle. **La nuit, l'écran éclaire son visage** ; le jour, non. Elle respire, son pouce fait défiler l'écran.
- **Toi, plus vivant** : tu respires, ta main écrit, et de temps en temps **tu lèves la tête pour réfléchir**. **Touche-toi** dans la scène : tu écris plus vite (よし、もう一文！).
- **Yuki** respire, bouge les oreilles et la queue. La nuit, il dort les yeux fermés. **Touche-le** : il lève la tête (にゃあ…).
- **Récompenses : une pile de livres qui grandit** au pied du lit. **1 mot retenu = 1 point, 1 phrase retenue = 3 points** ; **un livre de plus tous les 25 points**, comptés à partir de cette version. Le livre du dessus se soulève et le nouveau se glisse dessous. 6 livres pour l'instant, d'autres arriveront avec les prochains tableaux.
- Toujours **l'heure réelle** (jour, crépuscule, nuit) et **la vraie météo** à Valence, comme en 1.15.
- **Sécurité** : même format de sauvegarde (`kioku:v1`). Un seul repère optionnel ajouté dans les trophées (`m:chambre16`, tes points au premier lancement) ; à la synchro, c'est le plus ancien qui est gardé. Les livres déjà vus sont notés sur l'appareil seulement (`kioku:chambre:vus`). Copie `kioku:backup:avant-v1.16` à la première ouverture.

## Nouveautés de la version 1.15 — Ta chambre d'étude

- **Nouvel accueil** : ta **chambre d'étude**, peinte et **animée**. Tu y travailles à ton bureau avec **Yuki**, ton chat ragdoll. Tu respires, ta tête suit la musique, ta main écrit ; Yuki respire et une oreille tressaille. La lampe, les guirlandes et la bougie vivent, la vapeur monte du café. **Rien n'est posé par-dessus** : c'est la peinture elle-même qui bouge.
- **Une amélioration tous les 50 mots retenus** (16 en tout) : guirlande, plantes, piles de livres, étagère, bougie, **calligraphie 七転八起**, livres au sol, tapis… Chaque objet est **peint dans la scène** et apparaît en fondu. Le bandeau **Ta chambre** montre où tu en es et ce qui arrive ensuite.
- **L'heure réelle** : **jour**, **crépuscule** ou **nuit**, selon le soleil à **Valence**. La nuit, **Yuki dort les yeux fermés** ; le jour, il a les yeux ouverts et cligne.
- **La vraie météo** à Valence (service gratuit **Open-Meteo**, mise à jour toutes les 30 min) : **pluie** sur la vitre seulement quand il pleut, **nuages** quand c'est couvert, **ciel clair** sinon. Hors ligne : pluie par défaut.
- **Mission du jour** : c'est **Yuki** qui te confie tes cartes.
- **Réglages → Affichage** : **Accueil** (**Chambre** ou **Village** : le village et ses trophées sont toujours là), **Ciel** (Auto, Aube, Jour, Nuit) et **Météo de la chambre** (Auto, Pluie, Nuages, Clair).
- La chambre fonctionne **hors ligne** (images gardées sur le téléphone) et **se met en pause** quand l'app est en arrière-plan.
- **Sécurité** : même format de sauvegarde (`kioku:v1`). Deux réglages optionnels ajoutés (`home`, `weather`) ; une ancienne sauvegarde s'ouvre sur la chambre, météo auto. La météo est gardée à part (`kioku:meteo`), hors de ta sauvegarde. Copie `kioku:backup:avant-v1.15` à la première ouverture.

## Nouveautés de la version 1.14 — Les formes des verbes et des adjectifs

- **Toutes les formes** des verbes et des adjectifs de l'app, calculées pour chaque mot : **ます, ません, ました, ない, た, なかった, て, ている** (continu), **たい, ましょう, volitif (よう / おう), ば, たら, potentiel, passif, causatif, causatif-passif, impératif, てもらう, てくれる, てあげる**. Pour les adjectifs : négatif, passé, forme て, adverbe, « devenir », « trop », たら, ば / なら.
- **Cartes de forme** dans tes révisions : un verbe ou un adjectif que tu as **retenu**, une forme à **écrire** (kana, kanji ou rōmaji). La forme **change à chaque révision**. Au début : les formes **N5** ; quand la carte tient **7 jours**, les formes **N4** s'ajoutent ; à **21 jours**, les formes **N3** (causatif-passif). Même planning **FSRS** que les autres cartes.
- Réglage **Cartes de forme / jour** (Réglages → Objectifs) : Aucune, 3, **5** (par défaut), 10 ou 20. Elles ont leur propre quota et ne prennent pas la place des nouveaux mots.
- Au verso des verbes et des adjectifs, un bouton **📖 Formes** ouvre le **tableau complet** du mot ; touche une forme pour l'écouter.
- **Conjugaison 🔀** (*Réviser librement*) : 10 formes à écrire, en choisissant **verbes, adjectifs ou les deux** et les **groupes de formes** (Base, Envie / intention, Potentiel-passif-causatif, Donner / recevoir). **12 XP** par forme juste, combo jusqu'à ×1,6, **+40 XP** si 10/10. Ça ne change pas le planning.
- Les **formes courtes de l'oral** sont acceptées : 食べてる pour 食べている, 見れる pour 見られる. Les verbes d'état (分かる, できる…) et de politesse (いらっしゃる…) n'ont que les formes qui existent vraiment.
- **15 nouveaux mots** tirés de la vidéo à Taïwan (案内する, 地元, 後で, ぐらい, ばかり, こちらこそ, わざわざ, 食べ歩き, 夜明け…), ajoutés comme des mots normaux, avec une phrase d'exemple chacun : ils arrivent **en premier** dans tes nouvelles cartes.
- **3 nouveaux trophées** de conjugaison (10, 100, 500 formes justes).
- **Sécurité** : même format de sauvegarde (`kioku:v1`). Une carte de forme a l'identifiant `<mot>:f` : une ancienne version de l'app ne la montre pas mais la garde. Un réglage (`formsPerDay`) et un compteur du jour (`nf`) optionnels ; les formes sont **calculées**, rien n'est stocké en plus ; l'historique de l'entraînement est dans les trophées (`cj:…`). Copie `kioku:backup:avant-v1.14` à la première ouverture.

## Nouveautés de la version 1.13 — Cartes à trous et tracé des kanji

- **Cartes à trous** dans tes révisions : une vraie phrase (vidéos, phrases du deck, exemples) avec un mot que tu connais caché, et sa traduction. **Tu écris le mot** (kana, kanji ou rōmaji) ; la forme de la phrase (ex. 食べました) est acceptée aussi. Un bouton « Sens du mot » sert d'indice.
- Elles se débloquent quand le mot est **retenu** (3 jours ou plus) et suivent le **même planning FSRS** que les autres cartes. Réglage **Cartes à trous / jour** (Réglages → Objectifs) : Aucune, 3, **5** (par défaut), 10 ou 20. Elles ont leur propre quota et ne prennent pas la place des nouveaux mots.
- **Tracer les kanji** (*Réviser librement* → Tracer les kanji) : l'**ordre des traits s'anime**, puis tu traces au doigt. **Chaque trait est vérifié** (forme, place, sens) ; un trait raté clignote, et après 3 essais il se dessine pour toi. Deux modes : **avec le modèle** en transparence (et un point rouge au départ de chaque trait) ou **de mémoire**.
- Au verso des cartes, un bouton **✍️ Tracer** permet de tracer les kanji du mot tout de suite.
- **12 XP** par kanji, **+6** sans faute. **3 nouveaux trophées** de tracé, rangés avec ceux du parchemin dans une famille **Kanji**.
- Les tracés viennent de **KanjiVG** (gratuit, CC BY-SA 3.0) : les 1 112 kanji des mots de l'app sont **dans l'app**, ils marchent hors ligne.
- **Sécurité** : même format de sauvegarde (`kioku:v1`). Une carte à trous a l'identifiant `<mot>:c` : une ancienne version de l'app ne la montre pas mais la garde. Un réglage (`clozePerDay`) et un compteur du jour (`nc`) optionnels ; l'historique des tracés est dans les trophées (`tk:…`). Copie `kioku:backup:avant-v1.13` à la première ouverture.

## Nouveautés de la version 1.12 — Fêtes de saison, parchemin d'or et Kioku Wrapped

- **Fêtes de saison, aux vraies dates japonaises** : Momiji-gari (15 oct. → 30 nov.), Shōgatsu (26 déc. → 15 janv.), Hanami (15 mars → 30 avril), Tanabata (25 juin → 15 juil.), Natsu matsuri (20 juil. → 31 août) et Tsukimi (10 sept. → 10 oct.). Chaque fête apporte **15 mots** de saison.
- Retiens **12 mots sur 15** pendant la fête : tu gagnes **sa décoration dans ton village** (érables rouges, kadomatsu, cerisier, bambou à vœux, lanternes, dango et herbes de la pampa) et **+100 XP**. La décoration reste pour toujours, et la fête revient chaque année.
- Les mots des fêtes sont dans un deck à part (**Fêtes de saison**, dans *Réviser librement*). Ils ne comptent pas dans ton niveau JLPT.
- **Le parchemin d'or** (onglet Progrès) : chaque kanji d'un mot **solide** (revu à 21 jours ou plus) s'écrit en **encre dorée** ; les autres kanji que tu reconnais sont à l'encre noire. Touche un kanji pour voir un de tes mots qui l'utilise.
- **Kioku Wrapped** (onglet Progrès) : ton mois ou ton année en quelques écrans animés : jours de pratique, cartes révisées, record, nouveaux mots, ta plus belle revanche (le mot le plus raté que tu as fini par retenir), ton kanji de l'année, tes trophées.
- **6 nouveaux trophées** : fêtes (1, 3, les 6) et kanji d'or (25, 100, 300).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), aucun nouveau réglage. Les décorations sont rangées dans les trophées (`fe:<fête>:<année>`) ; le parchemin et le Wrapped sont **calculés à partir de tes cartes**. Copie `kioku:backup:avant-v1.12` à la première ouverture.

## Nouveautés de la version 1.11 — Le village, la mission du jour et les cartes shiny

- **Nouvel accueil** : ton **village vivant** en haut (ciel qui suit l'heure, constellation de ta série, habitants qui se promènent, feuilles qui tombent), puis **ton niveau** avec la **route du JLPT** (N5 → N4 → N3 → N2), la **Mission du jour**, les **3 anneaux** (objectif, défis, série) et les examens. Interface en **verre**, en clair comme en sombre.
- **Mission du jour** : Tama, le chat du village, te confie tes cartes du jour et te montre **ce que tu vas gagner** (XP, feuilles balayées, jour de série) avant de commencer.
- **Le village** grandit avec tes mots retenus : **un bâtiment par thème** (ramen-ya pour la nourriture, sanctuaire pour les verbes, gare, école…), qui passe de **terrain à cabane, maison puis boutique illuminée** (10 %, 40 %, 75 % des mots retenus). Les cartes à revoir sont des **feuilles mortes** : une séance les balaie.
- **Une ville par niveau** : Shirakawa-gō (N5), **Nara (N4)**, Kyoto (N3), Osaka (N2), Tokyo (N1). Une ville s'ouvre quand le niveau d'avant est **solide (80 % des mots retenus)**, et son **monument** (torii, pagode, porte du temple…) se construit avec toi.
- **Enseignes en japonais** : elles s'écrivent avec tes kanji ; un kanji encore inconnu reste un « ？ ».
- **Les habitants parlent** avec une phrase qui reprend tes mots récents : tu la comprends, **+10 XP** (3 par jour).
- **Cartes shiny** : un mot difficile **récupéré** (raté au moins 3 fois, puis réussi 3 fois d'affilée) devient holographique pour toujours, et une carte sur 80 sort en shiny au hasard. **×5 XP** quand elle brille pour la première fois, ×2 ensuite. Elles forment ta **collection**.
- **16 nouveaux trophées** (famille « Village ») : lanternes, feuilles balayées, villes, habitants, shiny.
- **Combo** : **Bien +1**, **Facile +2**, **Hésitant et Difficile le mettent en pause**, **Oublié** le remet à zéro (avant, Hésitant le faisait monter).
- **Boutons de réponse** dans une barre en verre, plus épurée (l'intervalle reste visible en laissant le doigt sur un bouton, sur PC).
- **Progrès** : la route du JLPT, ville par ville, en tête de page. Les mots du N2 arriveront plus tard.
- **Réviser librement** et **Mes points faibles** passent dans l'onglet **Cartes**. Nouveau réglage **Ciel du village** (Auto, Aube, Jour, Nuit).
- **Sécurité** : même format de sauvegarde (`kioku:v1`). Le village est **recalculé à partir de tes cartes**, rien n'est stocké en plus ; la collection shiny et les phrases d'habitants sont rangées dans les trophées (`sh:…`, `h:…`), comme les écoutes. Un seul réglage optionnel ajouté (`sky`). Copie `kioku:backup:avant-v1.11` à la première ouverture.

## Nouveautés de la version 1.10 — FSRS, voix japonaise et oral

- **Nouvel algorithme de révision : FSRS** (celui d'Anki aujourd'hui). Chaque carte a une **mémoire** : combien de temps tu la retiens (stabilité) et à quel point elle te résiste (difficulté). Les cartes faciles s'espacent beaucoup plus vite, les cartes qui te résistent reviennent plus souvent : **moins de révisions inutiles**.
- **Ton historique est repris** : la mémoire de chaque carte déjà apprise est calculée à partir de son intervalle et de sa facilité actuels. Rien n'est réécrit à l'ouverture : chaque carte passe à FSRS à sa prochaine révision.
- Les règles d'avant restent : **Bien** = retenue (au moins 3 jours), **Facile** = au moins 7 jours (souvent plus : FSRS propose 16 jours pour un mot reconnu « Facile » du premier coup), **Difficile** = demi-raté (revient dans la séance, garde au moins la moitié de sa mémoire). **Oublié** fait repartir la carte plus court qu'avant : FSRS la reprogramme selon ce que tu en as vraiment retenu.
- **Mémoire visée** (Réglages → Objectifs) : 85 %, 90 % (par défaut) ou 95 %. À 85 %, les révisions sont nettement plus espacées.
- **Voix japonaise** : le mot est **lu automatiquement quand tu retournes la carte**, avec 🔊 pour réécouter. Nouvelle section *Réglages → Voix japonaise* : lecture au verso, lecture du recto, **vitesse** et **choix de la voix** (sur iPhone, les voix « améliorées » se téléchargent gratuitement).
- **Oral 🗣️** (dans *Réviser librement*) :
  - **Shadowing** : tu écoutes une phrase (ou un mot), tu **t'enregistres** en l'imitant, puis « **Modèle puis moi** » enchaîne les deux pour entendre la différence.
  - **Production orale** : tu vois le sens en français, tu **dis le mot en japonais**, le téléphone vérifie (reconnaissance vocale). S'il se trompe, « En fait, je l'ai bien dit ».
  - Comme l'écoute : **14 XP** (shadowing) ou **18 XP** (production) par réussite, combo jusqu'à ×1,6, +50 XP si 10/10. Ça ne change pas le planning des cartes.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), seulement des champs optionnels ajoutés (mémoire FSRS sur les cartes, réglages de voix) ; l'historique oral est rangé dans les trophées (`o:…`), comme l'écoute. Un appareil pas encore mis à jour continue de fonctionner : si une carte y est révisée, sa mémoire FSRS est recalculée ensuite. Copie `kioku:backup:avant-v1.10` à la première ouverture.

## Nouveautés de la version 1.9.1 — Toute révision réussie compte

- **Bien** ou **Facile** en révision rend la carte **retenue**, même si elle avait été ratée avant : au moins **3 jours** (Facile : 7 jours). Avant, une carte ratée puis réussie repartait à 1-2 jours et ne comptait pas.
- **2e rattrapage** : les cartes réussies en révision mais restées à 1-2 jours (y compris celles de la v1.9) passent en retenues à l'ouverture.
- Rappel : « mots retenus » compte les **mots dans le sens japonais → français**. Les cartes « produire » et les phrases ont leurs propres compteurs.
- Copie de sécurité `kioku:backup:avant-v1.9.1` à la première ouverture.

## Nouveautés de la version 1.9 — Cartes retenues + trophées intermédiaires

- **Reconnue du premier coup = retenue** : une nouvelle carte notée **Bien** est retenue tout de suite et revient dans **3 jours** (**Facile** : 7 jours). Elle ne repasse plus par les étapes de 1 min / 10 min / 1 jour.
- **Rattrapage** : les cartes déjà réussies sans **aucun raté** mais pas encore retenues (en apprentissage, ou à 1-2 jours) passent en **retenues** à l'ouverture (3 jours après leur dernière réponse). Une seule fois, sans toucher aux cartes ratées.
- **49 trophées intermédiaires** : mots tous les 100 jusqu'à 1 000 puis tous les 250 · phrases · révisions tous les 500 jusqu'à 3 000 puis tous les 1 000 · cartes solides · séries · objectifs du jour.
- **Sécurité** : même format de sauvegarde (`kioku:v1`) ; une copie `kioku:backup:avant-v1.9` est faite à la première ouverture. Le rattrapage ne change pas la date de modification des cartes : une vraie réponse plus récente sur un autre appareil gagne toujours à la synchro.

## Nouveautés de la version 1.8 — Onglet « Révision »

- L'onglet **Aujourd'hui** s'appelle maintenant **Révision**.
- Nouvel ordre : **Objectif du jour + Défis du jour** dans un seul bloc tout en haut, puis **À étudier**, puis **Mon niveau**.
- Il ne reste que deux lignes : **Réviser librement** et **Examens**. **Écoute** et **Mes decks** sont dans *Réviser librement*, chacun dans sa page avec un retour « ‹ Réviser librement ».
- **Ajout rapide** passe dans l'onglet **Cartes** : bouton **＋** à côté du titre *Bibliothèque*.
- **Progrès** : le temps de pratique s'affiche en heures (« 12 h 30 », ou « 45 min » sous 1 h).
- **iPhone** : marge du haut agrandie et plus d'effet de rebond en haut de page.
- Aucune modification des données ni de la synchro : seulement l'interface.

## Nouveautés de la version 1.7 — « Difficile » = vague souvenir

- **Difficile** veut maintenant dire : *tu n'avais pas le mot, mais tu en avais un vague souvenir*. **Oublié** reste : *ça ne te dit rien du tout*.
- En révision, une carte « Difficile » **revient dans la séance** (10 min), puis repart à **50 % de son intervalle** (« Oublié » : 25 %).
- Elle compte comme un **raté** dans les points faibles, et pour **35 %** dans le pourcentage de cartes retenues.
- Le **combo** n'est pas cassé, mais ne monte pas.
- Les statistiques des jours passés ne sont pas recalculées. Une copie de sécurité « avant v1.7 » est gardée au premier lancement.

## Nouveautés de la version 1.6 — Récompenses

- **Écoute revalorisée** : 15 XP par bonne réponse (mots), 18 (phrases), 20 (dictée), **combo jusqu'à ×1,6**, **+50 XP** pour un 10/10. Une écoute parfaite rapporte ≈ 260 à 330 XP (contre 20 avant).
- **Combo en direct** : bonnes réponses d'affilée, en écoute comme en cartes (XP bonus sur les cartes à partir de 5 d'affilée). Un « Oublié » le remet à zéro.
- **Défis du jour** : 3 missions par jour (cartes · écoute · bonus), les mêmes sur tous tes appareils, +75 XP si les 3 sont réussies.
- **97 trophées** classés en **bronze, argent, or, platine** (20 à 150 XP), rangés par famille, dont **8 trophées secrets**.
- **Bilan d'écoute animé** : détail de l'XP (réponses, combo, sans-faute) qui défile, et tes défis du jour juste en dessous.
- Sauvegarde et synchro inchangées : tout l'historique passe par les trophées (`ach`), comme les examens. Une copie de sécurité « avant v1.6 » est gardée au premier lancement.

## Nouveautés de la version 1.5

- **Séances en manches** : au lieu de tout d'un coup, la séance est coupée en manches de 10 cartes (réglable : 5, 10, 15, 20 ou tout). Les cartes ratées reviennent dans la manche jusqu'à ce que tu les saches, puis une pause avec un petit bilan : « Continuer » ou « Arrêter pour l'instant » (le reste t'attend à la prochaine séance).
- **Astuce visible dès le recto** : un bouton « 💡 Indice » affiche ton astuce avant de retourner la carte, si tu bloques.
- **Correction** : une astuce ajoutée sur une carte encore jamais notée n'était pas gardée. C'est réglé.
- **Sécurité** : même format de sauvegarde (`kioku:v1`), un seul réglage ajouté ; une copie `kioku:backup:avant-v1.5` est faite à la première ouverture.

## Nouveautés de la version 1.4

- **Compteur de ratés** : chaque carte affiche « 🔥 raté N fois » (avant et après l'avoir retournée), y compris les ratés faits pendant l'apprentissage. Le total est dans *Progrès* et dans la fiche de chaque carte.
- **🔥 Mes points faibles**, juste sous « Commencer » : les cartes ratées 3 fois ou plus, ou ratées très récemment, jusqu'à 3 réussites d'affilée. Classées **par type** (verbes, adjectifs, noms…) et **par thème** (nourriture, météo, couleurs…), avec un bouton pour les travailler à part. Ce deck est séparé de ton « À étudier » normal.
- **Une séance ratée n'est pas perdue** : les cartes oubliées entrent automatiquement dans les points faibles, et l'écran de fin de séance les liste avec « Les revoir maintenant ».
- **L'XP compte partout** : *S'entraîner* (Réviser librement), points faibles, phrases de fin de séance, écoute et examens rapportent de l'expérience. En entraînement, un raté compte comme une vraie révision ; une réussite ne repousse pas la date de révision.
- **Phrases naturelles des vidéos** : 2 par jour (réglable) glissées dans « À étudier », choisies parmi celles dont presque tous les mots te sont déjà connus ; 3 autres à la fin de chaque séance, avec les mots que tu viens de voir (« Compris » / « À revoir » les ajoute à tes révisions).
- **Sécurité** : même format de sauvegarde (`kioku:v1`), seulement des champs optionnels ajoutés ; une copie `kioku:backup:avant-v1.4` est faite à la première ouverture.

## Nouveautés de la version 1.3

- **Quota de révisions par jour** (Réglages, 30 par défaut) : les cartes les plus difficiles passent en premier, le reste est reporté à demain. **« Encore 10 révisions »** et **« ⚡ 2 minutes »** (10 cartes) sur l'accueil.
- **Ton niveau, bien visible** : écran *Progrès* avec une feuille de route (ce que tu as atteint, ce qu'il reste à atteindre pour N5 → N3), la couverture par thème, les cartes difficiles et les **prévisions des 7 prochains jours**.
- **L'aide à la lecture s'efface** quand un mot est bien appris : le rōmaji disparaît à 21 jours d'intervalle, le kana à 60 jours (réglable dans Réglages, jamais enregistré dans la sauvegarde).
- **Mots difficiles (leeches)** : après 4 oublis, un mot est signalé ; tu peux lui écrire une **astuce mémo** et le travailler dans une séance dédiée.
- **Écoute** : *écoute → sens* et *dictée*, avec la voix du téléphone.
- **Mots en contexte** : chaque mot montre jusqu'à deux phrases. Les phrases de vidéos (japonais natif) passent d'abord, puis 364 phrases d'exemple écrites pour les mots N5 qui n'en avaient pas (`src/data/examples.json`).
- **Nouveau deck « Vidéo · Seto »** (235 phrases de la vidéo de Ken) — optionnel, à choisir dans *Réviser librement*.
- **Gestes** : glisser la carte vers la droite (je savais) ou la gauche (à revoir), désactivable.
- **Écran de fin de séance** plus clair, avec la progression des niveaux.
- **Sauvegardes** : copie automatique hebdomadaire sur l'appareil (et dans Supabase si tu exécutes `supabase/snapshots.sql`), avec **restauration** depuis Réglages.
- **Sécurité** : même format (`kioku:v1`, `v: 1`), seulement des champs optionnels ajoutés ; une copie `kioku:backup:avant-v1.3` est faite à la première ouverture.

## Nouveautés de la version 1.2

- **Réviser librement, réparé sur iPhone** : la feuille ne dépasse plus de l'écran (la hauteur s'adapte à la barre Safari), le corps défile jusqu'en bas, le bouton **Commencer** reste toujours visible et la croix **✕** permet de fermer à tout moment.
- **Phrases des deux vidéos** (272 phrases, avec kanji + hiragana + rōmaji) : deux decks « Vidéo · Shopping » et « Vidéo · Loisirs », à choisir dans *Réviser librement*. Ils **n'entrent pas** dans tes nouvelles cartes du jour : tu les révises quand tu veux, avec le planning habituel.
- **Écrire la traduction** (Réviser librement → *Façon de répondre*) : tu écris le sens en français, la carte se retourne, tu compares et tu te notes comme d'habitude. Les cartes classiques ne changent pas.
- **Accueil épuré** : l'objectif du jour est une fine barre tout en haut ; *Réviser librement*, *Examens* et *Mes decks* sont trois lignes avec une flèche (les decks s'ouvrent dans une feuille). Les « phrases avant la séance » se règlent maintenant dans Réglages.
- **Examens façon JLPT** (N5 → N1) : choix multiples, **textes à trous**, **mots à écrire** (kana, kanji ou rōmaji), phrases à remettre **dans l'ordre (★)**, lecture. *Test rapide* (≈ 12 questions) ou *Examen complet* (≈ 30 questions, 70 % pour valider). Aide à la lecture réglable (kana + rōmaji / kana / aucune), correction détaillée, « Refaire mes erreurs », XP bonus et 7 nouveaux trophées (34 au total). Tous les niveaux sont ouverts, un niveau est simplement *conseillé* d'après tes mots retenus.
- **Sécurité** : même format de sauvegarde (clé `kioku:v1`, données `v: 1`). Les résultats d'examen sont rangés dans le champ déjà existant des trophées, donc une ancienne version de l'app ne les efface pas lors de la synchro. Une deuxième copie de sécurité locale est faite à la première ouverture de la 1.2.

> Les examens sont des questions **originales** inspirées du format officiel (pas de copie des sujets JLPT) ; il n'y a pas d'épreuve d'écoute, et le seuil de 70 % est celui de l'app, pas le barème officiel.

## Nouveautés de la version 1.1

- **Accueil** : ton niveau (XP + niveau de japonais estimé) est tout en haut.
- **Réviser librement** : choisis le niveau (N5 / N4 / N3 / phrases / mes cartes), le type de mots (verbes, adjectifs, noms…), un **thème** (météo, nourriture, corps, famille, lieux…) et le nombre de cartes. Trois modes : *Réviser + découvrir*, *Découvrir du nouveau*, *S'entraîner* (cartes déjà vues, **sans toucher au planning ni à l'XP**).
- **Phrases avant la séance** : 0, 1 ou 2 phrases à traduire quand tu appuies sur « Commencer » (réglable dans Réglages).
- **Écrire les réponses** : sur les cartes de production, tape le mot en rōmaji (konnichiwa, konnichiha…) ou en kana/kanji ; l'app vérifie et te suggère « Oublié » ou « Bien ».
- **Sécurité** : la sauvegarde garde exactement le même format (clé `kioku:v1`, données `v: 1`) ; seuls deux réglages optionnels ont été ajoutés. Une copie de sécurité locale est faite automatiquement à la première ouverture (Réglages → Données → *Télécharger la copie de sécurité*).

## Ce qu'elle contient

- **1 995 mots** classés par fréquence : N5 complet (676), N4 complet (637) et les 682 mots N3 les plus fréquents.
- **158 phrases** apprises par blocs (salutations, quotidien, voyage, travail, oral/YouTube…) + **272 phrases de vidéos** (decks optionnels).
- Chaque carte affiche **kanji + hiragana + rōmaji** ; prononciation audio (voix japonaise du téléphone).
- **5 boutons de réponse** : Oublié · Difficile · Hésitant · Bien · Facile ; depuis la 1.21, des anneaux néon sans texte (sur PC, l'intervalle s'affiche au survol).
- **Deux sens** par mot : reconnaissance (JP → FR) puis production (FR → JP, débloquée quand tu reconnais le mot).
- Bouton « **Je connais déjà** » sur les nouvelles cartes, et **Ajout rapide** pour noter un mot vu en vidéo.
- Objectif quotidien, série de jours, XP, niveaux, 34 trophées, niveau estimé (N5 → N3 / A1 → B1), heatmap.
- Mode clair / sombre automatique, export/import de sauvegarde JSON.

### Comment fonctionne la révision (FSRS, comme Anki)

Depuis la v1.10, chaque carte a une **stabilité** (le nombre de jours au bout duquel tu as encore 90 % de chances de t'en souvenir) et une **difficulté** (1 à 10). La carte revient le jour où tes chances de t'en souvenir tombent à ta **mémoire visée** (90 % par défaut).

| Réponse | Effet |
|---|---|
| Nouvelle carte | reconnue du premier coup : **Bien** ≥ 3 jours, **Facile** ≥ 7 jours ; **Hésitant** → demain ; pas encore « Bien » → revient dans la manche jusqu'à « Bien » (v1.20) |
| Hésitant | la stabilité augmente un peu, la carte devient plus difficile |
| Bien | la stabilité augmente (plus la carte est facile et plus tu étais près de l'oublier, plus elle augmente) · au moins 3 jours |
| Facile | grosse hausse de la stabilité, la carte devient plus facile · au moins **14 jours** et le double de l'intervalle d'avant (v1.20) |
| Difficile | demi-raté : réapprentissage (une fois en fin de séance), la carte garde au moins la moitié de sa stabilité |
| Oublié | réapprentissage (une fois en fin de séance, puis demain), la stabilité repart de ce que tu as retenu |

Un mot ou une phrase ne revient **qu'une fois par jour** (v1.18). Le « jour » change à 4 h du matin (comme Anki). Raccourcis clavier sur PC : `Espace` retourne, `1`–`5` notent, `Z` annule.

---

## Mise en ligne en 3 étapes

### Étape 1 — Créer la base de synchronisation (Supabase, gratuit, ~5 min)

1. Va sur <https://supabase.com> → **Start your project** → connecte-toi (GitHub fonctionne).
2. **New project** : nom `kioku`, choisis un mot de passe de base de données (garde-le de côté), région proche (ex. *West EU*). Attends 1–2 minutes.
3. Menu **SQL Editor** → **New query** → colle le contenu de [`supabase/schema.sql`](supabase/schema.sql) → **Run**. (Tu dois voir « Success ».)
4. Pour éviter la confirmation par e-mail : **Authentication → Providers → Email** → désactive **Confirm email** → Save.
5. Menu **Project Settings → API** : note deux valeurs
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key** (longue clé commençant par `eyJ…`)

> La clé « anon » est faite pour être publique : la sécurité vient des règles (RLS) du script SQL, qui limitent chaque compte à ses propres données. **Ne mets jamais la clé `service_role` dans l'app.**

### Étape 2 — Mettre le code sur GitHub

1. Crée un dépôt GitHub (ex. `kioku`), public ou privé.
2. Envoie-y le contenu de ce dossier (sans `node_modules` ni `dist`) :
   ```bash
   git init && git add . && git commit -m "Kioku"
   git branch -M main
   git remote add origin https://github.com/TON-PSEUDO/kioku.git
   git push -u origin main
   ```
3. Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
4. **Settings → Secrets and variables → Actions → onglet Variables → New repository variable** (deux variables) :
   - `VITE_SUPABASE_URL` = ta Project URL
   - `VITE_SUPABASE_ANON_KEY` = ta clé anon public
5. Onglet **Actions** : le workflow « Déploiement sur GitHub Pages » se lance à chaque push (relance-le avec *Run workflow* si besoin). Au bout d'environ 1 minute, ton app est sur `https://TON-PSEUDO.github.io/kioku/`.

> Si tu préfères ne pas utiliser les variables GitHub, tu peux aussi coller l'URL et la clé directement dans l'app : **Réglages → Synchronisation** (à faire sur chaque appareil).

### Étape 3 — L'installer sur ton téléphone

- **iPhone** (Safari) : ouvre l'adresse → bouton Partager → **Sur l'écran d'accueil**.
- **Android** (Chrome) : ouvre l'adresse → menu ⋮ → **Installer l'application**.

Puis dans **Réglages → Synchronisation** : *Créer un compte* (e-mail + mot de passe) sur le téléphone, et *Connexion* avec le même compte sur le PC. La progression se synchronise automatiquement (quelques secondes après chaque séance, et au retour dans l'app).

---

## Développer en local

```bash
npm install
cp .env.example .env.local   # optionnel : clés Supabase
npm run dev                  # http://localhost:5173
npm test                     # tests (répétition espacée, rōmaji, fusion de synchro…)
npm run build                # build de production dans dist/
```

## Structure

```
src/lib/scheduler.ts   moteur de répétition espacée (5 boutons)
src/lib/fsrs.ts        formules FSRS-5 (stabilité, difficulté, intervalle)
src/lib/oral.ts        oral : choix des cartes, vérification de la réponse orale, XP
src/lib/mic.ts         micro : enregistrement et reconnaissance vocale
src/lib/village.ts     village : bâtiments par thème, villes, monuments, enseignes, habitants
src/lib/shiny.ts       cartes shiny (récupérées, chanceuses) et collection
src/lib/festivals.ts   fêtes de saison (dates, mots, décorations) · src/data/festivals.json
src/lib/scroll.ts      parchemin d'or · src/lib/wrapped.ts  Kioku Wrapped
src/lib/cloze.ts       cartes à trous · src/lib/trace.ts  tracé des kanji · src/data/kanjivg.json (KanjiVG)
src/lib/queue.ts       file du jour (limites, mélange nouvelles/révisions)
src/lib/state.ts       état, fusion multi-appareils, XP, séries
src/lib/sync.ts        synchronisation Supabase
src/lib/level.ts       estimation du niveau
src/lib/achievements.ts trophées
src/lib/romaji.ts      kana → rōmaji
src/data/words.json    1 995 mots · sentences.json  158 phrases · themes.json  thèmes des mots
src/components/        écrans (Accueil, Étude, Cartes, Progrès, Réglages)
```

### Comment marche la synchronisation

Chaque appareil garde tout en local (fonctionne hors ligne) et envoie/récupère un JSON dans Supabase. La fusion est sans conflit : pour chaque carte on garde la version la plus récente, les compteurs du jour sont comptés **par appareil** puis additionnés, les trophées gardent leur première date de déblocage.

## Sources et licences

- Listes de vocabulaire JLPT N5/N4/N3 : projet ouvert *jamsinclair/open-anki-jlpt-decks*.
- Tracés des kanji : **KanjiVG** © Ulrich Apel et contributeurs (CC BY-SA 3.0), https://kanjivg.tagaini.net — extraits pour les kanji de l'app (`src/data/kanjivg.json`, même licence).
- Algorithme FSRS-5 : projet ouvert *open-spaced-repetition* (paramètres par défaut).
- Classement par fréquence : données de priorité du dictionnaire **JMdict** © EDRDG (CC BY-SA 4.0).
- Traductions françaises et phrases : rédigées pour ce projet — **relis-les et corrige-les au fil de ta progression** (une carte perso peut toujours être ajoutée ou modifiée).
- Les listes JLPT ne sont pas officielles (le JLPT ne publie pas de liste) : le niveau affiché est une estimation.
