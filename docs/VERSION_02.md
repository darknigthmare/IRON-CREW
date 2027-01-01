# IRON CREW 0.2 · Le Val d’Orne

Ce prototype français met à l’essai la boucle de la [bible du jeu](GAME_BIBLE.md) sur une carte d’académie de **2 km × 2 km**. Pour lancer la première opération ou rejoindre un groupe, consultez le [guide de démarrage](../README.md).

![Bélier 04 en livrée olive et éclairage du hangar](images/hangar-02.jpg)

## Du garage au débriefing

Le choix de véhicule modifie les gestes à effectuer. Le **Bélier 04** dispose d’un poste de chargeur et d’un râtelier. Dans le **04 A**, un convoyeur occupe cet espace et le tireur choisit la prochaine munition. Le mécanisme reste synchronisé avec le cycle de 1,8 seconde de la simulation. Les deux variantes partagent un châssis fictif de 7 × 3,6 m. Les dimensions et les comportements ont été choisis pour le jeu.

| Étape | Ce qui se joue dans cette version |
| --- | --- |
| Préparer | Marcher autour du char dans le garage, inspecter trois systèmes, provoquer une panne, la réparer au bon endroit, choisir le modèle et la peinture. |
| Partir | Lire le briefing et la carte, choisir son poste et prendre le départ. Les sièges libres reviennent à l’IA, y compris en cours de mission. |
| Accomplir | **Iris** demande une évacuation. **Relais Écho** ajoute la reconnaissance, une radio à rétablir et un trajet retour. **Bastion** impose deux défenses chronométrées et un choix entre réparer la chenille ou conserver une mobilité réduite. |
| Revenir | Consulter les résultats, le journal des 24 dernières sorties et six distinctions. Le poste occupé le plus longtemps pendant une victoire de campagne reçoit une qualification sans bonus mécanique. La progression reste dans le navigateur. |
| Rejouer | Choisir les haltes dans l’ordre et régler l’exercice, le délai, les cibles mobiles ou fixes, l’incident et le retour. Le mode photo et le replay proposent des caméras de poste ou une vue orbitale. La mémoire du replay contient 1 201 échantillons, soit environ deux minutes en solo. |

Les [opérations](OPERATIONS.md) détaillent le trajet, les choix et les commandes. Les durées de 12 ou 18 minutes sont des limites. En simulation sous la pluie avec des réactions immédiates aux pannes, les trois itinéraires prennent entre 159 et 286 secondes. Le parcours de reconnaissance revient à la Carrière puis au pas de tir et couvre environ 3,29 km. La durée d’une découverte par des joueurs humains reste à mesurer.

![Poste du conducteur et instrumentation pendant le trajet](images/driver-02.jpg)

## Équipages et réseau

Le serveur Node exécute la simulation à 60 Hz. Il contrôle les postes, les entrées et les objectifs. La saisie du code interroge la disponibilité des sièges dans chaque camp. L’embarquement vérifie à nouveau la place. Une déconnexion rend le poste à l’IA.

En duel, chaque camp dispose de son propre terrain. Seule la progression adverse est comparée. L’interphone écrit est privé à l’équipage. Le serveur envoie les états à 20 Hz. Les clients récents reçoivent des différences entre deux états complets et interpolent les poses. Le serveur renvoie un état complet après saturation du tampon ou changement de poste.

Sur Relais Écho, les **6 221** états reçus et décodés dans le [test de réplication](../tests/net.test.js) correspondent aux originaux. Le volume JSON passe de 21 225 634 à 3 129 596 octets, soit environ **85 % de moins** sur ce parcours, hors en-têtes et transport. Le [duel automatisé](../tests/duel-network.test.js) a abouti avec huit connexions locales, une relève IA et une reconnexion. La charge de plusieurs salons distants avec rendu et joueurs humains reste inconnue.

![Briefing d’un exercice de défense personnalisé à trois places](images/briefing-02.jpg)

## Modélisation et rendu

Les vues 3D de ce document proviennent du moteur du jeu sous Chromium en mode Cinéma à 1 440 × 810. Le banc de capture place le véhicule, la caméra et la météo pour rendre des vues reproductibles sans interface. La page d’accueil utilise une illustration indépendante.

- **Modèles.** La caisse et la tourelle utilisent des sections profilées. Les galets, trappes, protections, faisceaux de câbles, optiques et tableaux de bord sont assemblés en géométrie 3D. Chaque chenille possède 84 patins animés. La rotation sur place les fait avancer en sens opposés. Les mains et les corps utilisent des articulations simplifiées.
- **Matières.** Les peintures olive, sable et ardoise gardent leur patine lorsque les pièces bougent. La pluie modifie la rugosité. La boue dépend de la hauteur sur la caisse et de la distance parcourue. Les treize images WebP de 1 024 × 1 024 pixels proviennent de textures CC0 [identifiées et créditées](TEXTURES.txt). Les cartes de normales restent en espace linéaire.
- **Décor.** Le garage comporte un pont roulant et un atelier. Le relief, les maisons, le convoi, les accotements et le couvert végétal partagent les mêmes repères que la simulation. La végétation utilise des cellules et des instances avec plusieurs niveaux de détail. Les traces de chenilles épousent la pente et s’effacent progressivement.
- **Éclairage.** Une sonde d’environnement statique filtrée par PMREM fournit les reflets. Son intensité suit la météo et la position dans le hangar. Le mode Cinéma peut ajouter un tampon HDR en demi-précision, une occlusion ambiante calculée à partir de la profondeur, un halo des hautes lumières et l’anticrénelage FXAA. Sans `EXT_color_buffer_float`, le jeu passe au rendu direct.
- **Coût.** Le profil Économie allège la géométrie, le filtrage et les matières, et désactive la sonde, les ombres dynamiques et la passe HDR. Sur GPU, la résolution adaptative agit sur le tampon de rendu uniquement. Elle descend par pas de 8 points jusqu’à 68 % après deux secondes au-dessus de 28 ms par image et remonte par pas de 4 points après six secondes en dessous de 19 ms. Les commandes et la simulation conservent leurs propres horloges.

![Variante automatique en livrée ardoise au crépuscule](images/auto-02.jpg)

## Contrôles et coût constaté

Avec Node 24.22.3, `npm test` a réussi **68 tests**. Ils couvrent notamment les missions par poste, le freinage, les incidents, les objectifs, la relève IA, la migration d’une sauvegarde 0.1, la géométrie des sabords et des chenilles, 96 poses de la lunette, les manettes simulées, le replay et les salons. Les compilations `npm run build` et `npm run portable` ont abouti.

Sous Chromium 156, la page autonome a reçu uniquement les octets du fichier HTML, sans accès réseau. Une partie automatisée à horloge contrôlée a réparé une chenille à pied, puis sauvegardé et repris Bastion sur le 04 A. Le débriefing affiche 1 695 m, 11 cibles en 11 tirs, une réparation et 2 min 49 s simulées. La carrière a enregistré le résultat. Le test a aussi téléchargé un PNG du replay et vérifié sa signature. Le navigateur administré du cloud interdit la navigation directe vers `file:`. L’essai utilise donc une interception locale de la requête initiale. Un essai séparé du serveur compilé a couvert le choix de siège, l’éditeur et le départ de deux camps en duel.

### Comparaison du garage à rendu logiciel

Trois visites consécutives du même garage par version dans Chromium et SwiftShader, 720 × 405, profil Équilibré avec repli logiciel, graine fixe. Pour chaque visite, on écarte trois images puis on retient douze intervalles entre soumissions WebGL. Le tas JavaScript est relevé à la fin de chaque visite. Le chargement initial est mesuré depuis le clic jusqu’à la première soumission.

| Mesure locale | 0.1.0 | 0.2.0 |
| --- | ---: | ---: |
| Première soumission à froid | 2 490 ms | 4 036 ms |
| Appels de dessin en fin de visite | 126 | 101 |
| Médiane des 36 intervalles | 440,5 ms | 410 ms |
| 95e centile | 923 ms | 662 ms |
| Maximum | 968 ms | 712 ms |
| Tas JavaScript médian | 18 Mio | 37 Mio |

Le chargement initial et la mémoire augmentent. Les 13 fichiers de texture pèsent ensemble 2 807 640 octets. Une copie RGBA8 décompressée de chaque image occuperait 52 Mio avant les niveaux de détail. Cette estimation exclut la géométrie, les tampons, les duplications et les autres textures. Le tas JavaScript ne mesure pas la mémoire vidéo.

Une deuxième série de 36 intervalles en 0.2 avec `scripts/profile.cjs` donne une médiane de 636 ms et un 95e centile de 1 143 ms, pour les mêmes 101 appels de dessin. La première soumission a pris 2 768 ms et le tas médian atteint 34 Mio. La charge du cloud varie fortement. Ces échantillons courts ne permettent de conclure ni à un gain de vitesse ni à une fluidité donnée sur GPU. Les dix captures en mode Cinéma ont été calculées sans erreur de programme graphique. Il reste à mesurer les temps CPU et GPU sur PC et téléphone en mouvement et pendant une session prolongée, puis à vérifier les commandes avec une manette physique.

Pour répéter les contrôles facultatifs avec Playwright et Chromium installés séparément, lancer `node scripts/offline.cjs` et `node scripts/profile.cjs` après `npm run portable`. La variable `CHROMIUM` accepte le chemin de l’exécutable. Les deux scripts prennent en argument un autre fichier autonome. L’option `--file` de l’essai hors ligne demande une ouverture directe si le navigateur l’autorise. Le profil logiciel utilise les marqueurs WebGL de SwiftShader.

![Poste du chef à l’approche du Belvédère sous la pluie](images/echo-02.jpg)

## Écart avec la bible de production

La [feuille de route](ROADMAP.md) vise une production bien plus large. Les éléments livrés ici restent un prototype WebGL 2 sur une seule carte. Les cibles sont des disques d’exercice. L’atelier et le garage ne couvrent qu’une partie de la base. Les déplacements à pied restent locaux, les changements de siège instantanés, les collisions simplifiées et les ambiances météo choisies au départ. Le replay reconstruit les poses en mémoire et ne conserve ni les voix ni un film de la partie.

Les véhicules historiques sourcés, les autres époques et biomes, les grandes opérations avec streaming, les combats entre pelotons, la destruction physique, la voix de proximité en réseau, l’animation corporelle complète par cinématique inverse, le cycle jour-nuit, les campagnes longues et la VR restent à développer. Le jeu utilise Three.js. Le choix d’Unreal Engine 5 et une qualité visuelle AAA nécessitent encore un travail de production et des mesures matérielles.

## Références et droits

Le jeu utilise [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) sous licence MIT, notamment [PMREMGenerator](https://github.com/mrdoob/three.js/blob/r180/src/extras/PMREMGenerator.js), [RoomEnvironment](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/environments/RoomEnvironment.js) et [FXAAShader](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/shaders/FXAAShader.js). Les licences des polices et du moteur, ainsi que les crédits des textures, sont intégrés aux deux distributions. Le serveur inclut `ws` sous licence MIT. Le [bilan initial](PROTOTYPE.md) précise la provenance de l’illustration d’accueil et des sons.

Les contrôles de parcours s’appuient sur [Level Design Master, révision 10eeed0](https://github.com/darknigthmare/Skills-LevelDesignMaster/tree/10eeed02355b00aeb6ab9f89afc2367a3abc646f). Les choix de rendu et les vérifications de ressources s’appuient sur [NextGen Contextual Tech 3.0.0-rc.1, révision a3d02bd](https://github.com/darknigthmare/Skills-NextGenContextualTech/tree/a3d02bd331637ce381d37bbee59404560ca46e3a). Ces guides restent des références externes.
