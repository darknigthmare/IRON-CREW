# IRON CREW 0.6 · Trois terrains d’académie

Chaque terrain couvre un carré de 2 km de côté. Le garage et le pas de tir à 100 m servent de repères communs. Les haltes, la topographie, les virages, les obstacles, les bâtiments et les embranchements changent après cette sortie. Les trois opérations gardent leurs objectifs et leurs règles. Les neuf cases de la carrière correspondent aux trois opérations sur les trois terrains.

![Sélection d’un secteur et d’un itinéraire dans la page autonome](images/secteurs-06.jpg)

## Préparer une sortie

Dans **Jouer en solo**, cliquez sur une des trois vues puis sur le sélecteur d’itinéraire. Le tracé rouge indique le choix actif. Les deux distances mesurent les chaussées en plan, depuis le garage, retours compris. En jeu, le compteur mesure la distance effectivement parcourue. Sur téléphone, **Voir la carte** déplie le plan. La grille représente 250 m dans chaque direction. Dans le menu **M**, les coordonnées sont comptées en mètres à partir du coin sud-ouest.

| Secteur | Haltes du sud au nord | Route principale sur Iris | Voie secondaire sur Iris |
| --- | --- | ---: | ---: |
| Val d’Orne | Belvédère, La Carrière, Convoi Iris, Poste de secours | 1 701 m | Chemin du moulin · 1 731 m |
| Cimes de Sagne | Col Blanc, La Mine, Convoi des Pins, Refuge | 1 994 m | Corniche ouest · 2 050 m |
| Delta des Forges | Écluse, Les Docks, Convoi du Phare, Capitainerie | 2 002 m | Digue est · 2 064 m |

**Le conducteur humain choisit sa trajectoire.** En mission, le chef de char indique la prochaine route au conducteur IA avec **B**, la croix directionnelle bas ou le bouton de la carte. Si personne n’occupe le poste de chef, un équipier peut passer la consigne. Après la séparation des voies, le changement s’applique au passage suivant. Si le conducteur rend son siège à l’IA dans cette zone, elle reprend la voie effectivement engagée. Les jalons bleus balisent la seconde voie.

Les panneaux de virage et les annonces des haltes permettent de préparer le freinage. La distance d’annonce des haltes est mesurée sur la route à 60 m et celle de la bifurcation à 37 m, dans les deux sens. La chaussée reste praticable aux intersections. La voie secondaire offre un détour pour la reconnaissance. La principale économise du temps, notamment sur le double passage d’Écho. Les chenaux du Delta bloquent le franchissement et la neige des Cimes réduit l’adhérence.

## Carnet de terrain

Dans **Terrain d’essai**, les relevés se font dans n’importe quel ordre. Restez trois secondes dans un rayon de 25 m, à pied ou à l’arrêt avec le char. Chaque site exige de quitter la chaussée principale. Ouvrez **M** pour consulter les distances et les points déjà reconnus. Le carnet est personnel et local au navigateur, y compris en groupe.

| Val d’Orne | Cimes de Sagne | Delta des Forges |
| --- | --- | --- |
| ![Moulin](../src/textures/orne.webp) | ![Gare aval](../src/textures/cimes.webp) | ![Phare](../src/textures/delta.webp) |
| Moulin, Chemin du moulin, Silos | Téléphérique, Corniche ouest, Vigie | Portique, Digue est, Phare |

La **Carrière** affiche les relevés, les records locaux et les qualifications communes. Les anciens chronos sont conservés au Val d’Orne. Les nouvelles distinctions sont **Éclaireur** pour les neuf relevés, **Tout-terrain** pour une victoire par carte et **Cartographe** pour les neuf victoires distinctes. En solo, **Échap → Photo → Vue aérienne** permet de voir le relief, les repères animés et les deux routes. Cette caméra est également disponible dans les relectures.

## Vérification des parcours

Le test de simulation utilise les deux Bélier avec équipage IA et précipitations. La durée correspond à l’horloge du jeu. Les trois opérations tournent à 60 Hz. Les parcours personnalisés tournent à 20 Hz avec quatre disques par étape, panne moteur, retour et demande du délai minimal. Les temps de découverte par un joueur humain, la lisibilité à l’aveugle et le comportement de novices restent à mesurer.

| Cas | Cible | 0.5 | 0.6 | Source |
| --- | --- | ---: | ---: | --- |
| Étendue par secteur | 4 km² | 1 secteur | 3 secteurs indépendants | `terrain.js`, limites à 998 m pour les collisions |
| Haltes principales | 4 par secteur | 4 | 12 | `terrain.js` |
| Bâtiments de villages | Préserver le Val d’Orne | 67 | 67 + 19 + 14 | `terrain.js`, `world-sites.test.js` |
| Campagne, deux Bélier | Terminer sans blocage | 6/6 | 36/36 | `check-crew.mjs` |
| Éditeur, deux Bélier | Terminer avant l’échéance | 512/512 | 3 072/3 072 | `check-crew.mjs` |
| Iris, 04, Orne principal | Préserver le rythme | 174,32 s | 173,73 s | `CREW_AI.md`, `check-crew.mjs` |
| Écho, 04, Orne principal | Préserver le rythme | 308,63 s | 307,52 s | Même protocole |
| Bastion, 04, Orne principal | Préserver le rythme | 210,13 s | 209,55 s | Même protocole |

| Trajet du Bélier 04 | Iris | Écho | Bastion | Éditeur, essai le plus long |
| --- | ---: | ---: | ---: | ---: |
| Orne, principal | 173,73 s | 307,52 s | 209,55 s | 450,00 s |
| Orne, moulin | 176,35 s | 312,62 s | 212,17 s | 460,45 s |
| Cimes, principal | 196,12 s | 351,48 s | 231,97 s | 519,70 s |
| Cimes, corniche | 200,37 s | 360,17 s | 236,22 s | 536,90 s |
| Delta, principal | 195,65 s | 351,33 s | 231,50 s | 520,85 s |
| Delta, digue | 200,27 s | 360,32 s | 236,12 s | 539,35 s |

Les 64 ordres possibles d’une à quatre haltes, les quatre exercices, les deux variantes, les trois secteurs et les deux choix de route forment les 3 072 essais. Certaines missions courtes s’arrêtent avant la bifurcation. Les variantes d’un même exercice partagent donc parfois le même trajet. À Bastion, les deux vagues restent limitées à 75 s par site. Dans l’éditeur, huit minutes rendaient certains allers-retours impossibles pour le pilote IA. Le délai plancher est calculé sur la plus longue liaison possible par étape à 11 m/s, arrondie à la minute supérieure. Le plus long essai sur la digue couvre 6 200 m en 539,35 s sur 600 s disponibles.

## Techniques vérifiées

- **Relief et lisibilité.** Le simulateur, le serveur, la météo, la carte, les appareils et les décors utilisent le même secteur. Les emprises statiques sont indexées par bandes de 50 m. Le sol réutilise sa grille à pas variable, actualisée par déplacement de 12 m. Les normales utilisent les sommets voisins. Le plan papier réutilise le fond de chaque secteur. Les repères actifs, les visites multiples et la position du joueur sont redessinés par-dessus.
- **Paysage.** Les arbres proches emploient des branches en volume et des feuillages détourés. Les arbres lointains basculent sur des silhouettes instanciées. La portée suit la densité du brouillard. Les premiers matériaux ont une teinte de secours pendant le décodage. La neige, les roseaux, les berges et les traces diffèrent selon le secteur. L’eau simule les reflets du ciel et du soleil. Le moulin, les cabines, le portique et le phare suivent l’heure de simulation. Les bâtiments sont des décors extérieurs.
- **Cadence.** En rendu matériel, la résolution adaptative tient compte de la moyenne et des retards répétés sur deux fenêtres de deux secondes. Elle peut descendre à 68 % et remonte par paliers après six secondes stables. L’horloge du jeu reste indépendante. Le détail **Performances** en pause affiche les derniers appels de dessin et les intervalles entre soumissions WebGL sur 240 échantillons au plus, hors pause et photo.
- **Réseau.** Le serveur arbitre les commandes et garde les choix du duel privés. Le client lisse les écarts entre six instantanés au maximum sans extrapoler. Le test fait varier l’intervalle entre paquets de 20 à 80 ms. Sur Écho, 6 151 états décodés sont identiques aux originaux. Les données JSON passent de 23 165 013 à 3 273 872 octets avec les différentiels. Les essais restent locaux, hors latence Internet.

## Mesures du rendu logiciel

Le [relevé complet des six essais](profil-06.json) compare deux pages autonomes, sur la même machine Linux avec Chromium 156, SwiftShader, 720 × 405, profil Équilibré et graine 444. Le poste tireur embarque pour Iris, dans le Val d’Orne, et laisse conduire l’IA. Les trois premiers intervalles sont exclus, puis les douze suivants sont mesurés. Le compteur est placé à la soumission de chaque image WebGL. Les trois essais de chaque version se succèdent dans le même onglet. La première sortie inclut l’initialisation, les deux autres réutilisent la scène.

| Indicateur | Seuil de régression retenu avant les essais | 0.5 | 0.6 |
| --- | ---: | ---: | ---: |
| Médiane des médianes de chaque essai | +15 % | 860,6 ms | 863,0 ms |
| Médiane des 95ᵉ centiles de chaque essai | +20 % | 1 670,4 ms | 1 402,9 ms |
| Médiane des appels de dessin par essai | +10 % | 88,5 | 95,5 |
| Première soumission à froid | Observation | 17,34 s | 18,01 s |
| Plus haut relevé du tas JavaScript en fin de séquence | Observation | 46 Mio | 57 Mio |

Avant le dernier réglage, les appels de dessin atteignaient 98,5 en médiane, soit +11,3 %. Les panneaux à face unique tournés à l’opposé de la caméra et les lots dont la boîte est hors champ sont désormais écartés avant soumission. Les vitres double face et les objets qui peuvent projeter une ombre restent traités. Le nouvel écart est de +7,9 %. Le contrôle de géométrie se trouve dans `tests/world-clipping.test.js`.

La comparaison utilise les scripts de capture et d’évaluation du guide NextGen avec les mêmes seuils et paramètres pour les deux versions. Ces petits échantillons, notamment le 95ᵉ centile qui correspond ici au maximum de chaque série, varient avec la charge. L’IA avance sur le temps écoulé et la position exacte peut varier d’une soumission à l’autre. Ce profil reste très lent en rendu logiciel. Le démarrage et le tas JavaScript sont à surveiller. Le temps GPU, la mémoire vidéo, la latence à l’écran et les performances d’un appareil mobile physique demeurent inconnus.

## Sources et démarche

Les [deux guides versionnés](../skills/README.md) servent à la revue. L’audit statique NextGen a examiné 211 règles pendant le développement. Le choix des techniques tient compte de la vue subjective, de la conduite, des salons et des appareils WebGL 2. Le rendu conserve les profils Économie, Équilibré et Cinéma. Le jeu reste utilisable sans WebGPU. Les cartes tiennent dans des coordonnées locales de deux kilomètres. Un changement de moteur, des données géographiques distantes ou une simulation réseau prédictive des tirs auraient modifié les contraintes de fonctionnement hors ligne et de validation serveur.

Deux principes du corpus Level Design Master ont guidé la mise en scène. Les repères de chaussée doivent rester lisibles malgré les changements d’adhérence, comme dans les études de spéciales de rallye. La forme de la côte et la silhouette du phare doivent permettre de reconnaître une zone depuis la cabine, comme dans les études de navigation. Les tracés, les textures procédurales, les haltes et les décors ont été composés pour le jeu. Aucun niveau tiers n’est importé.

```sh
npm test
node scripts/check-crew.mjs
node scripts/check-crew.mjs --branch
npm run build:vercel
npm run build
npm run portable:collection
CHROMIUM=/usr/bin/chromium node scripts/check-sectors.cjs
CHROMIUM=/usr/bin/chromium node scripts/crew/browser.cjs
CHROMIUM=/usr/bin/chromium node scripts/vehicles/offline.cjs
IRON_PROFILE_DIR=build/profile CHROMIUM=/usr/bin/chromium node scripts/crew/profile.cjs
```

Les essais navigateur utilisent Playwright disponible dans l’environnement de validation. Les fichiers de la collection nécessitent Git LFS. Les trois cartes fictives restent au format Académie de la bible. Les grandes opérations persistantes, la physique complète de l’eau, les intérieurs historiques certifiés et la validation sur GPU physique restent ouverts.
