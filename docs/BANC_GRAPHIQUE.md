# Banc graphique du Bélier 04

Depuis le menu principal, ouvrez **Paramètres → Banc graphique**. Saisissez une étiquette qui identifie votre configuration, choisissez 120 ou 300 images par réglage et lancez la série. La vérification de six images est réservée au contrôle des fichiers. L’essai court de 30 images permet de vérifier rapidement que les trois niveaux fonctionnent. Avec 30 échantillons, le P99 est le maximum.

Le banc affiche successivement **Économie**, **Équilibré** et **Cinéma**. Gardez la même taille de fenêtre et laissez l’onglet actif. Un changement de taille, une perte du contexte WebGL ou un passage à un autre onglet interrompt la mesure. La fermeture du banc libère les contextes de rendu et les liens de téléchargement. Téléchargez le rapport JSON et les neuf captures PNG avant de le fermer ou de relancer une série.

## Ce que le trajet mesure

La version `orne-04-v1` rejoue 30 secondes simulées dans le Val d’Orne. Le conducteur démarre au garage, sort au pas et roule vers le champ de tir avant de s’arrêter à environ 228 m du départ. Le banc précalcule les positions avec le simulateur au pas fixe de 1/60 s. Une vue extérieure suit le départ, puis la caméra passe dans la cabine et revient au-dessus de la route. Chaque réglage reçoit les mêmes positions et angles de vue aux mêmes indices. La résolution adaptative est coupée pour cet essai. Les limites de résolution et les effets compatibles restent ceux du jeu. Le rapport indique les dimensions et le pipeline effectifs.

| Champ JSON | Lecture |
| --- | --- |
| `label`, `viewport`, `pixelRatio`, `agent` | Étiquette saisie, fenêtre CSS, densité et navigateur. Le rapport reste sur votre machine. |
| `adapter` | Informations publiées par WebGL. SwiftShader et les autres moteurs logiciels détectés sont signalés. Si le navigateur masque la puce, la configuration reste inconnue. |
| `startupMs` | Démarrage de la scène, de la création du contexte à la lecture du premier pixel, première compilation incluse. Le chargement de la page et du code est exclu. Des textures peuvent encore se charger ensuite. |
| `framesMs`, `frameMs` | Intervalles entre soumissions WebGL réussies après l’amorçage des caméras. L’attente du navigateur et les retards de rendu en font partie. `retries` compte les tentatives reportées par le moteur. |
| `gpu` | Durées GPU en ms lorsque `EXT_disjoint_timer_query_webgl2` est disponible. Un désaccord d’horloge invalide la série GPU. Les intervalles entre images restent utilisables. |
| `drawCalls`, `triangles`, `textures` | Appels de dessin et triangles du moteur par image, puis nombre de textures à la fin de la série. |
| `buffers` | Capacité estimée des tampons, textures et tampons de rendu alloués via WebGL, en octets. `peakBytes` indique le pic observé depuis le début de la scène. Les formats inconnus comptent 4 octets par texel et sont dénombrés. Le framebuffer par défaut, le stockage interne du pilote, la compression, la résidence physique et ses surcoûts restent inconnus. |
| `captures` | Fichier, indice d’image et taille. Les captures sont rendues après la série pour exclure le coût de lecture et d’encodage PNG des intervalles. |

Les percentiles utilisent le rang supérieur dans la série triée. Sur 120 images, P50 désigne la 60ᵉ valeur, P95 la 114ᵉ et P99 la 119ᵉ. Plus ces temps sont faibles, plus le rendu est fluide. La synchronisation verticale peut limiter la fréquence de présentation. Les compteurs de mémoire restent des estimations partielles, même sur une machine dédiée.

## Comparer plusieurs ordinateurs

1. Utiliser la même version du jeu, le même navigateur si possible, la même fenêtre et le même nombre d’images. Garder les machines sur secteur et fermer les autres applications lourdes.
2. Saisir une étiquette distincte pour chaque machine. Effectuer un premier passage de préparation avant de conserver trois séries complètes.
3. Vérifier `adapter.kind`, les dimensions, le pipeline et les ombres dans chaque fichier. Sur un moteur logiciel, deux niveaux peuvent emprunter le même pipeline avec des résolutions différentes.
4. Archiver les rapports et PNG dans un répertoire par machine et par répétition. Pour chaque niveau, comparer les médianes des trois répétitions des P50, P95, P99 et temps de démarrage. Documenter séparément les mesures logicielles.

## Vérification automatisée facultative

Les tests de calcul s’exécutent avec `node --test tests/benchmark.test.js`. Pour vérifier les téléchargements et le nettoyage du banc en Chromium, Playwright doit être disponible. Depuis la racine du dépôt, exécuter `CHROMIUM=/usr/bin/chromium node scripts/check-benchmark.cjs build/benchmark`. La variable `CHROMIUM` est facultative si Playwright possède déjà son navigateur. La variable `SAMPLES` accepte 6, 30, 120 ou 300. Le script utilise une fenêtre de 384 × 216 pixels pour la vérification rapide par défaut de six images, ou de 720 × 405 pixels pour les autres séries, et sauvegarde un rapport et neuf captures dans le répertoire choisi.

Ce contrôle local ne certifie aucune carte graphique physique. Les essais sur plusieurs configurations matérielles restent à réaliser et à publier avec leurs paramètres.
