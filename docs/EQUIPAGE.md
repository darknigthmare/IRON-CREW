# Les quatre membres du Bélier

![Les quatre postes du Bélier vus avec les caméras Portrait en profil Cinéma](images/equipage-05.jpg)

## Les retrouver en jeu

Dans le briefing, sélectionnez un visage puis embarquez. Les autres places libres sont confiées à [l’IA](CREW_AI.md). Sur le Bélier 04 A, le convoyeur remplace le chargeur. En solo, **Échap → Photo → Caméra → Portraits** permet de voir chacun à son poste. En **Replay**, faites défiler le chargement ou le mouvement de l’écoutille. En jeu, la caméra subjective masque uniquement la tête du personnage incarné. Le menu de pause récapitule la tâche en cours de chaque équipier IA.

| Membre fictif | Poste | Stature de référence | Hauteur des yeux à pied |
| --- | --- | ---: | ---: |
| Malik Fall | Conducteur | 1,81 m | 1,70 m |
| Lina Tran | Tireur | 1,64 m | 1,53 m |
| Jules Perrin | Chargeur | 1,75 m | 1,64 m |
| Éric Vallet | Chef de char | 1,73 m | 1,62 m |

**L** règle l’allure du conducteur IA. **X** suspend ou autorise le tir du tireur IA. Sur manette standard, ces commandes correspondent aux boutons d’épaule gauche et droit, au poste du chef. Le pupitre indique la consigne. Les confirmations passent par la radio. La lecture vocale facultative emploie les voix françaises locales disponibles sur l’appareil.

## Échelle et mouvements

- L’unité Three.js et glTF est le mètre. Les tailles ci-dessus servent à calibrer les modèles debout avant la pose. La hauteur de la caméra à pied est arrondie au centimètre. À bord, chaque paire d’yeux se place à l’origine du siège réglé pour ses instruments.
- Les visages ont des formes distinctes. Les paupières se ferment suivant un cycle individuel. La bouche s’ouvre pendant la réplique en cours. L’animation est calée sur l’instant et la durée estimée du texte. Il n’y a pas de reconnaissance de phonèmes.
- La combinaison a quatre déformations, pour la position debout du chef, la flexion du conducteur et les deux côtés du panier. Le conducteur pose ses bottes sur les appuis du puits de conduite. Le chef monte de 71,5 cm avec la trappe. Les gants restent aux commandes par cinématique inverse. La main droite du chargeur s’ouvre, suit le berceau puis revient sur sa poignée.
- Le comportement du corps reste conçu pour les postes du Bélier. Les bras partagent un patron, le gilet et les bottes sont des pièces rapportées et les collisions ne constituent pas une simulation biomécanique. De petits croisements de tissu et de sangle restent possibles dans les poses extrêmes. La marche à pied est subjective. Ces personnages ne peuplent pas les 30 études historiques du musée.

## Données et droits

Le jeu embarque cinq GLB compacts et les portraits WebP dans `src/crew/`. Les références graphiques proviennent des [données MakeHuman](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) et des [ressources système](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), sous [CC0 1.0, section C](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/license.txt). Les références détaillées sont dans `scripts/crew/sources.py`. Le jeu utilise uniquement des données graphiques de MakeHuman. Le code du logiciel est sous une licence distincte.

L’atelier applique les formes adultes au maillage de base, conserve les îlots UV de la tête, adapte yeux et sourcils, puis encode les expressions en cibles de morphing glTF. Il ajuste la tenue de travail `male_worksuit01`, découpe les emmanchures, combine albédo et occlusion et conserve les normales en profil détaillé. Les casques radio, lunettes, gilets, bottes, gants, manches et accessoires sont construits dans le moteur. Les portraits du briefing sont rendus depuis ces mêmes modèles.

## Reproduire les exports

Les composants compilés sont suivis par Git. Aucune récupération de ressources n’est nécessaire pour jouer. Pour reconstruire les composants depuis les données originales, utiliser Python 3.11 ou ultérieur avec NumPy et Pillow. Prévoir environ 300 Mo pour le paquet système et ses fichiers de travail.

```sh
python3 scripts/crew/sources.py build/makehuman
python3 scripts/crew/export.py build/makehuman
npm run dev
```

Dans un autre terminal avec Playwright, Chromium et Blender 4.3.2 disponibles, exécuter les commandes suivantes. Le premier script utilise le serveur Vite de développement. Le chemin de Chromium peut être adapté ou la variable omise avec le navigateur de Playwright.

```sh
CHROMIUM=/usr/bin/chromium node scripts/crew/portraits.cjs http://127.0.0.1:3000/ --export
blender -b -t 2 --python-exit-code 1 -P scripts/crew/blender.py
```

Les quatre scènes de `build/crew/` sont des instantanés au poste avec poignées et sièges. Les fichiers Blender contiennent les textures et les clés de forme, dont `Blink`, `Speech`, `Stand` et `Pedals`. Les bras, bottes, trappe, ordres et réactions sont animés par le code du jeu. Il n’y a pas de clip complet ni de squelette humanoïde universel dans les instantanés.

## Contrôles de la version 0.5

```sh
npm test
node scripts/check-crew.mjs
CHROMIUM=/usr/bin/chromium node scripts/check-optics.cjs
npm run portable:collection
CHROMIUM=/usr/bin/chromium node scripts/crew/browser.cjs
CHROMIUM=/usr/bin/chromium node scripts/crew/profile.cjs
```

- Les tests vérifient les mensurations des GLB, les cibles de déformation, les contacts de la main, l’optique, les passages de jambes, le changement de poste et la reprise d’une partie. Blender a rouvert les quatre fichiers et retrouvé 15 images intégrées par scène.
- L’essai navigateur charge la page autonome, réseau coupé, contrôle les deux variantes, les quatre portraits, les ordres **L**, **X**, **O**, le relais au tireur et le journal. Le rendu mobile est vérifié sur une fenêtre de 375 × 750. Un smartphone physique reste à tester.
- Les cinq composants GLB totalisent 2 184 348 octets. L’uniforme est décodé une fois par atelier de rendu et cloné avec ses tampons partagés. En profil économique, les personnages emploient des matériaux Lambert et des manches simplifiées. Si le décodage échoue, la doublure et la cagoule restent visibles.

### Profil indicatif du rendu logiciel

Trois embarquements au poste tireur, graine 444, édition autonome, Chromium sur SwiftShader, 720 × 405. Le script relève 12 intervalles après les premières images à chaque essai. Les mesures portent sur les soumissions de rendu, avec contrôle de la file GPU. Le tas est celui de JavaScript à la fin de chaque séquence.

| Mesure | 0.4 | 0.5 |
| --- | ---: | ---: |
| Médiane des 36 intervalles | 707 ms | 596 ms |
| 95ᵉ centile | 1 429 ms | 1 133 ms |
| Tas JS maximal échantillonné | 46 Mio | 49 Mio |
| Première soumission à froid | 3,97 s | 17,52 s |

L’essai 0.4 utilisait le rendu logiciel choisi automatiquement. Pour la 0.5 le script impose SwiftShader. Les temps à froid et les intervalles fluctuent avec la charge du serveur et les compilations de shaders. Ces chiffres ne permettent pas de conclure à un gain de performances. Le démarrage à froid reste un point de vigilance. Les temps GPU, la mémoire vidéo et la fluidité sur GPU physique restent à mesurer.
