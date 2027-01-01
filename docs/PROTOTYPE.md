# Académie du Val d’Orne · prototype web 0.1.0

> Ce document conserve les résultats de la version 0.1.0. Consultez aussi [le bilan de la version 0.2](VERSION_02.md).

## Périmètre du jalon

Cette version met à l’essai les quatre métiers à bord d’un même véhicule et leur coopération. Elle reprend la priorité immédiate de [la feuille de route](ROADMAP.md). L’école fictive occupe un carré de deux kilomètres de côté. Le temps de mission est plafonné à douze minutes. L’exercice libre n'a pas de limite de temps.

Le Bélier 04 est un modèle **P0 fictif**. Son châssis de 7 × 3,6 m, ses quatre sièges, son écoutille, ses optiques et son système de chargement sont des choix de conception. Les indications de vitesse, de visée et de tir n’ont aucune valeur de référence militaire. Toutes les cibles sont des disques d’exercice.

![Inspection dans le garage](images/garage.jpg)

## Opération Iris

Le joueur découvre son poste au garage, puis une consigne radio lui demande de secourir deux mécaniciens. Le conducteur se fie au cap, à la flèche et au compteur de distance de son pupitre. Il dispose de panneaux d’approche et de fanions aux arrêts. Le chef de char effectue les confirmations avec la radio. Le tireur identifie les disques à l’œil ou à la lunette. Le chargeur peut préparer la munition suivante avant le tir. Changer de siège rend le précédent à l’IA.

Les coordonnées suivantes utilisent le mètre et l’axe Z décroissant vers le nord. La distance suit la route en trois dimensions entre les centres des zones, échantillonnée chaque mètre dans [le test du parcours](../tests/course.test.js). La carte de bord schématise l’axe de la mission.

| Étape | X, Z et altitude en m | Liaison | Action et conséquence |
| --- | --- | ---: | --- |
| Garage | 0, 820, 0 | Départ | Démarrer ou ordonner la mise en route. Sortir du hangar. |
| Belvédère | 0, 450, 5,3 | 370 m | Reconnaître la tour et confirmer la liaison radio. |
| La Carrière | 85, 80, 4,1 | 385 m | Immobiliser le char et valider deux disques. |
| Convoi Iris | −55, −360, −4,6 | 472 m | Valider trois disques, réparer la transmission et faire monter les deux rescapés. |
| Poste de secours | 45, −820, 8,9 | 476 m | S’arrêter à proximité des tentes et terminer le transfert. |

Une halte demande une distance inférieure à 30 m du centre et une vitesse inférieure à 0,5 m/s. Le transfert final exige quatre secondes d’immobilité continue. La réparation dure cinq secondes. Si une place est vacante, un coéquipier prend l’initiative après 25 secondes d’attente. Le conducteur humain doit ensuite redémarrer le moteur. En cas de dépassement du délai ou d’épuisement du stock avant validation des disques, un débriefing explique l’échec.

L’académie concentre ses trois disques sur un autre pas de tir à 100 m de la sortie du poste initial. Le réarmement et les munitions illimitées permettent de reprendre une manœuvre sans relancer la mission. Les hameaux de la carte comptent 67 bâtiments issus de la liste de placement de `src/terrain.js`.

![Le parcours depuis l’écoutille en temps de pluie](images/iris.jpg)

## Vérification

Guide de conception consulté, Level Design Master, révision `d7aea1a06c07bd7a9562013546d61f9b35fba638`. Les contrôles automatisés utilisent la géométrie et les règles réelles du jeu. Avant cette version, la branche comportait la bible et les consignes, sans carte exécutable ni mesure de référence.

| Contrôle | Cible | Résultat et source |
| --- | --- | --- |
| Carte | Académie de 4 km² | 2 000 × 2 000 m dans `terrain.js`, marge de collision au pourtour |
| Circulation | Passage du châssis à chaque étape | Centre de la route libre avec une marge de 3,8 m sur 1 703 m mesurés |
| Trajet direct | Fin avant 720 secondes de simulation | Environ 1 695 m, 147,5 s par temps clair ou au crépuscule et 148,9 s sous la pluie avec les commandes scriptées du chef et les trois autres postes IA |
| Pilotage | Accélération et freinage sensibles au sol | Plafonds de 17 m/s sur route, 10 m/s hors route. Test de freinage comparé sur sol sec et mouillé |
| Rôles | Mission réalisable depuis chaque poste | Quatre parcours solo et un parcours combiné en simulation. Reprise JSON testée en plein incident pour les trois météos |
| Réseau | Partage d’un char entre quatre clients | Quatre clients WebSocket de test, changement de rôle, refus d’un siège occupé, interphone, reprise IA, reconnexion |
| Animation | Cohérence des caméras et de l’écoutille | Matrices Three.js contrôlées sur 96 orientations de la lunette et 60 positions d’écoutille, textures neutralisées dans ce test |
| Rendu | Contrôle visuel du prototype | Captures de Chromium sur le serveur de développement cloud avec rendu logiciel, format bureau et émulation tactile paysage |

Les durées simulées sont obtenues avec des décisions immédiates et des arrêts au plus près des points de passage. La durée d’une première partie humaine à l’aveugle et les détours libres restent inconnus. Les captures illustrent des sessions de test. L’image du menu est une illustration distincte du rendu 3D.

### Essais de la page autonome

Chromium a reçu uniquement le HTML compilé, sans accès réseau. Une commande automatisée a visité le garage, embarqué à pied, démarré le moteur, puis lancé une mission depuis le poste du chef de char. Au crépuscule, après une sauvegarde et une reprise par le menu, le débriefing indique 1 695 m, cinq cibles en cinq tirs et 2 min 30 s de jeu. Cet essai utilise une horloge de navigateur contrôlée.

Le premier parcours sous la pluie en temps réel a atteint la dernière liaison mais dépassé le délai de 390 secondes du banc de test. Le rendu logiciel SwiftShader de cet environnement est trop lent pour évaluer la jouabilité à vitesse normale. Un nouvel essai sous la pluie à horloge contrôlée a validé le débriefing en 2 min 31 s de jeu après une reprise. Le client sépare l’horloge de simulation du rendu et limite le nombre d’images en attente sur ce type de machine.

![Débriefing au crépuscule](images/debriefing.jpg)

### Coût du modèle

Sous Node 24, trente missions scriptées alternant les trois ambiances ont exécuté 266 280 pas en 2,57 s. L’état sérialisé tous les trois pas pesait en moyenne 1 721 octets. Le tas JavaScript après ramasse-miettes est passé de 4,36 à 4,79 Mo. Ce relevé local inclut la sérialisation JSON, sans serveur, transport WebSocket ni rendu. Il ne permet pas de déduire une capacité réseau ou un budget GPU.

## Architecture et contraintes

- `src/sim.js` partage l’état entre le solo et le serveur Node, avec un pas de 1/60 s. `server.js` attribue les rôles et diffuse les instantanés à 20 Hz. L’inspection extérieure est locale. La vue à pied des autres joueurs n’est pas répliquée.
- `src/play.js` pilote les entrées, la vue et le rendu. Le mode logiciel réduit les textures filtrées, le nombre de triangles et la résolution, puis limite les images envoyées au GPU. Le rendu CPU sur le serveur de test reste lent. L’accélération graphique est recommandée. Aucun débit d’images cible sur PC ou téléphone physique n’a été validé.
- `src/armor.js`, `src/tank.js` et `src/dashboard.js` animent des pièces solidaires de la caisse et de la tourelle. Les mains utilisent des transformations articulées simples. Les transitions entre postes sont instantanées. Les dégâts sont limités à l’incident scénarisé.
- `src/world*.js` et `src/terrain.js` partagent les hauteurs et les positions. Les bâtiments, camions du convoi, tentes, tour et parois du garage possèdent des volumes de collision simplifiés. La végétation et les clôtures légères sont traversables. La pluie est une simulation visuelle avec un coefficient d’adhérence. L’heure est choisie au lancement.
- `src/audio.js` synthétise les bruitages localement. La lecture des messages requiert une voix française locale fournie par le navigateur. Les sous-titres restent disponibles sans voix.
- Les raccourcis H, M et Échap donnent accès au guide, à la carte et aux options. Les réglages, le meilleur temps et un point de sauvegarde solo manuel sont conservés dans le stockage local quand le navigateur l’autorise. Aucun transfert entre appareils n’est prévu.

## Provenance

Géométrie, signalisation, textures procédurales, dessin du titre, icônes et sons ont été réalisés pour ce prototype. Le décor est imaginaire. Aucune carte réelle ni maquette industrielle n’a été importée. L’illustration d’accueil `public/belier.webp` a été générée pour IRON CREW avec l’outil de création d’images d’OpenAI. Les captures de cette fiche proviennent du jeu.

La distribution web contient Three.js (MIT), Barlow et Barlow Condensed (SIL OFL) et IBM Plex Mono (SIL OFL) fournis par Fontsource. Les licences sont reprises dans `dist/licences.txt` et intégrées à la page autonome. Le serveur utilise `ws` (MIT). Les dépendances et leurs versions résolues figurent dans `package-lock.json`.
