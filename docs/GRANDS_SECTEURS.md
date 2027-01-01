# Grandes distances · IRON CREW 0.7

![Itinéraires et douze étapes de Longue Veille dans les Cimes](images/routes-07.jpg)

## Prendre la route

- **Jouer en solo → La Traversée** pour découvrir un secteur du sud au nord. Le Bélier croise six haltes. Après les deux vagues de défense, la radio annonce une chaussée dégradée. Les panneaux et les cônes signalent la zone. La voie secondaire épargne les chenilles. Le choix dépend de la voie réellement empruntée.
- **Jouer en solo → Longue Veille** pour un aller-retour en douze étapes. Laissez le pilote IA conduire à 29 km/h en croisière ou conduisez vous-même. La patrouille compte 24 disques pour 19 obus au départ. Arrêtez-vous huit secondes à l’atelier mobile pour compléter le stock et réviser moteur et chenilles. Au nord, réparez la radio et faites demi-tour. Le ciel, les lumières, les précipitations et l’ambiance sonore évoluent sur 90 secondes de simulation. Le retour se fait au crépuscule ou par temps clair si vous êtes parti au crépuscule.
- **Terrain d’essai → Chef de char → M → Itinéraire libre** pour sélectionner une des huit haltes ou le pas de tir. Appuyez sur **Départ**. Le pilote IA prend la route. Utilisez **O** pour lui faire marquer une pause. Descendez avec **E** quand le char est à l’arrêt. À pied ou à l’arrêt, restez trois secondes à moins de 25 m de chaque repère pour l’inscrire au carnet. La distinction *Veilleur* demande les 21 relevés. *Grand Nord* récompense les cinq opérations dans chacun des trois secteurs.
- **M** ouvre la carte de bord. Cliquez sur la carte pour passer du secteur de 8 km au détail de 2 km. En mission, lisez la distance restante par la route et le nom de la prochaine bifurcation. Les longueurs au départ permettent de comparer les deux parcours complets.
- **B** change la préférence de voie. Le pilote finit la courbe déjà engagée. La nouvelle consigne vaut à partir de la prochaine bifurcation, dans les deux sens. Le chef humain garde la priorité pour les ordres. Si vous conduisez, choisissez votre voie au volant et démarrez avec **F**. À bord, l’IA annonce le côté de la bifurcation, la distance et les erreurs de direction. Elle tient compte des lacets, de la pluie et de la neige.
- **Jouer en solo → Reprise auto** récupère la dernière mission longue. Quand la route inclut une halte au nord de l’académie, le jeu enregistre à bord aux changements d’étape et après deux minutes en jeu sans enregistrement automatique. La sauvegarde manuelle garde sa propre place. Une victoire après reprise remplace le bilan d’échec de la même sortie. Le stockage est local au navigateur.

Pour une sortie en réseau de cette durée, utilisez le [serveur Node persistant](../README.md#mise-en-ligne-sur-vercel). Le serveur arbitre les ordres de trajet et retrouve les coordonnées à partir de l’identifiant de la halte. Le mode en réseau repose sur l’état du salon. La reprise automatique est réservée au solo.

## Dimensions et tracés

Le format **Opération** de la [bible](WORLD_AND_MISSIONS.md) vise 64 km² et 45 à 90 minutes. Chacun des trois terrains mesure **8 000 × 8 000 m**. La 0.6 mesurait 2 000 × 2 000 m. L’origine du garage et les quatre premières haltes restent en place. Le relief s’étend entre −4 000 et +4 000 m en X, entre −7 000 et +1 000 m en Z. Les villages, les ouvrages et les routes se concentrent sur un axe de progression sud-nord. Les trois exercices courts restent dans le secteur initial.

Les longueurs du briefing suivent la ligne centrale en plan, mesurée tous les mètres en Z. La première valeur emprunte la route principale et la seconde toutes les voies secondaires. Le compteur de bord mesure le déplacement effectif. Les virages coupés et la tolérance d’arrêt expliquent les quelques mètres d’écart.

| Secteur | Haltes ajoutées, du sud au nord | La Traversée | Longue Veille |
| --- | --- | ---: | ---: |
| Val d’Orne | Château d’eau, Scierie, Séchoir, Abbaye | 10 170 / 11 502 m | 20 240 / 22 904 m |
| Cimes de Sagne | Réservoir, Dépôt des bois, Relais météo, Observatoire | 10 468 / 12 074 m | 20 836 / 24 048 m |
| Delta des Forges | Pompage, Cale sèche, Raffinerie, Sémaphore | 10 119 / 11 908 m | 20 139 / 23 717 m |

La surface inclut l’eau et le relief accidenté. Dans le Delta, 82 145 points sur un quadrillage de 160 000 centres de carrés de 20 m se trouvent sous la ligne d’eau, soit environ 51 %. Les chenaux sont infranchissables. Les deux voies sur digue sont praticables. Chaque secteur compte cinq bifurcations et huit haltes. L’éditeur permet d’en choisir jusqu’à quatre par exercice et adapte le délai au trajet. Les terrains et les deux Bélier sont fictifs. L’adhérence, les pannes et le ravitaillement restent des mécanismes d’entraînement simplifiés.

## Essais de conduite

Durées du Bélier 04 sous précipitations, avec équipage IA et horloge simulée à 60 Hz. Chaque colonne compare le parcours principal au secondaire. La limite est de 25 minutes pour La Traversée et 65 minutes pour Longue Veille.

| Secteur | La Traversée | Longue Veille |
| --- | ---: | ---: |
| Val d’Orne | 12 min 51 s / 14 min 08 s | 45 min 04 s / 50 min 46 s |
| Cimes de Sagne | 13 min 17 s / 14 min 55 s | 46 min 28 s / 53 min 18 s |
| Delta des Forges | 12 min 50 s / 14 min 39 s | 44 min 58 s / 52 min 33 s |

Les 60 sorties de campagne et les 192 exercices échantillonnés se sont terminés avec succès. Les deux variantes du Bélier suivent les cinq opérations dans les trois secteurs sur chaque itinéraire. Le contrôle automatique vérifie à chaque pas la chaussée, les collisions, la hauteur et le stock de munitions. L’éditeur est échantillonné à 20 Hz sur quatre séquences de haltes et quatre types d’exercice par variante et par secteur. Un aller-retour de l’échantillon atteint 41,9 km. Ces essais mesurent le temps du jeu. La durée d’une première sortie humaine variera.

## Paysage et performances

Les arbres poussent à partir de graines propres aux cellules de 96 m. En approchant d’une frontière, le moteur conserve les cellules encore visibles et libère les anciennes. Les arbres proches ont des troncs et des branches en volume. Au loin, des silhouettes découpées réduisent le coût du dessin. Les emprises du bâti, les routes et les champs de tir réservent les dégagements. La carte d’ombre au pied des arbres utilise une fenêtre locale R8 de 512 × 512 texels, soit 256 Kio bruts contre 4 Mio en RGBA 1 024 × 1 024 dans la 0.6.

Sur les deux voies des quinze bifurcations, un échantillonnage tous les 72 m en Z a donné 430 positions. Pour une portée de 525 m, le maximum observé est de 123 cellules simultanées et de 3 181 arbres en mémoire dans les cellules. Le brouillard limite la portée du feuillage par paliers de 12 m. Le décor statique tient compte de la profondeur dans la direction de la caméra pour éviter une disparition prématurée sur les bords de l’image.

La [revue des techniques](../skills/README.md) utilise Level Design Master à la révision `027a641` et NextGen Contextual Tech à la révision `a3d02bd`. L’examen statique a parcouru 211 règles. Les [mesures WebGL](profil-07.json) comparent les deux pages autonomes en série dans Chromium avec SwiftShader sur quatre processeurs logiques, à 720 × 405. Le tireur observe le départ d’Iris en Val d’Orne, le conducteur IA démarre, la graine vaut 444. Le réglage Équilibré utilise la géométrie légère en rendu logiciel. Chaque version effectue trois départs dans le même onglet. Après trois intervalles de chauffe, douze intervalles séparent les soumissions WebGL. Les trois premières lignes comparent la médiane des trois mesures par version.

| Mesure | 0.6 | 0.7 | Seuil de hausse |
| --- | ---: | ---: | ---: |
| Intervalle médian | 712,3 ms | 853,4 ms | 15 % dépassé (+19,8 %) |
| 95ᵉ centile, ici le maximum par série | 1 014,3 ms | 1 277,1 ms | 20 % dépassé (+25,9 %) |
| Appels de dessin médians | 96 | 95,5 | 10 % respecté |
| Première soumission à froid | 13,57 s | 11,26 s | indicatif |
| Plus grand tas JavaScript observé en fin de série | 45 Mio | 76 Mio | indicatif |

Le rendu logiciel reste très lent. La médiane et les retards de soumission dépassent les budgets malgré la stabilité du nombre d’appels de dessin. Les séries courtes sont sensibles à la charge de la machine, au ramasse-miettes et à la position à chaque image. Le tas JavaScript exclut la mémoire vidéo. Il reste à mesurer la fluidité sur GPU physique, la consommation mobile et la latence de la coopération à distance.

## Reproduire les contrôles

Depuis la racine, avec Node 22.12 ou ultérieur et les dépendances installées, exécutez les commandes suivantes. Les contrôles de navigateur utilisent Playwright et Chromium disponibles séparément sur le poste de test.

```sh
npm test
node scripts/check-crew.mjs
node scripts/check-crew.mjs --branch
npm run portable:collection
CHROMIUM=/usr/bin/chromium node scripts/check-sectors.cjs
CHROMIUM=/usr/bin/chromium node scripts/check-patrol.cjs
IRON_PROFILE_DIR=build/profile CHROMIUM=/usr/bin/chromium node scripts/crew/profile.cjs
npm run build:vercel
npm run build
```

[Commandes des cinq opérations](OPERATIONS.md) · [Mesures de la 0.6](SECTEURS.md)
