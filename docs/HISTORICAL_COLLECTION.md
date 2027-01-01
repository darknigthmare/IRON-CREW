# Collection historique · 30 études 3D

Cette livraison contient trente maillages extérieurs distincts, leurs fichiers Blender éditables et des volumes d’étude pour les compartiments et les postes. Les variantes proviennent du catalogue de la bible. Les modèles restent **des reconstructions approximatives**. La demande de fidélité 1:1 de l’extérieur et de l’intérieur n’est pas encore satisfaite.

Le musée s’ouvre depuis **Musée des blindés** dans le menu. Il permet de rechercher une variante, filtrer par pays ou époque, examiner les vues de face, de profil, de dessus et de dos, afficher une coupe et prendre la position d’un poste. Les sources et les inconnues sont consultables sur chaque fiche. Les trente modèles roulent sur une [piste de vitesse avec instruments et relevés](MOBILITE_012.md). Les missions continuent d’utiliser les deux Bélier fictifs.

## Visite à bord · version 0.4

Le build `npm run portable:collection` génère `build/IRON-CREW-MUSEE.html` avec le solo et les 30 GLB intégrés. L’ouverture demande davantage de mémoire que le jeu sur serveur. Le script de vérification `node scripts/vehicles/offline.cjs` utilise Playwright en mode hors connexion, lui fournit le document initial en mémoire et compare chaque GLB décompressé au fichier d’origine. La page autonome ne crée pas de serveur de coopération.

Ouvrir [le poste de conduite du FT](https://iron-crew-tau.vercel.app/#musee/renault-ft/driver) ou [le Tiger I](https://iron-crew-tau.vercel.app/#musee/tiger-i). Le bouton **Visiter** donne accès aux 153 positions d’équipage. Le glissement à la souris ou au doigt, les touches fléchées et le bouton **Souris** orientent le regard. **Page ↑ / ↓** passe à la place précédente ou suivante. Les touches **1 à 9** choisissent directement les neuf premières places. La molette ou le pincement change le champ de vision. **Lampe** bascule l’éclairage de visite. **Extérieur** permet de revenir en orbite.

La **Coupe** laisse la coque en transparence autour des sièges. Sur 25 blindés, le réglage de tourelle entraîne les places montées sur son pivot. Les angles servent à inspecter la maquette. Les butées et les collisions ne sont pas simulées. Sur la piste, chaque modèle reçoit des instruments d’essai fonctionnels. Les commandes historiques d’origine restent des représentations visuelles. Leur emploi en mission reste à réaliser.

![Poste du conducteur du Renault FT](images/collection-ft-inside.jpg)

## Livrables et unités

- `public/models/<identifiant>.glb` contient l’extérieur, les repères des postes et les volumes d’étude. Chaque GLB embarque ses textures et se charge indépendamment. Les trente fichiers sont suivis par Git LFS.
- `build/vehicles/<identifiant>.blend` est le fichier natif généré avec Blender 4.3.2. L’archive de livraison regroupe les trente fichiers. Les objets et matériaux sont nommés, les coques et les intérieurs sont séparés.
- `assets/vehicles/catalog.json` regroupe les trente variantes. Les fichiers `catalog-early.json` et `catalog-late.json` conservent les deux groupes de recherche. Les valeurs inconnues restent nulles et chaque entrée décrit les limites des sources.
- `scripts/vehicles/build.py` reconstruit les fichiers natifs et les exports. `scripts/vehicles/verify.mjs` relit les sommets réellement exportés. Les rapports par modèle se trouvent dans `build/vehicles`, le bilan global dans [le rapport de vérification](vehicle-verification.json).

Dans Blender, une unité représente un mètre. Les axes sont X vers la droite, Y vers l’avant et Z vers le haut. En GLB, Y est la verticale et l’avant correspond à −Z. Les nœuds `EXTERIOR_HULL`, `EXTERIOR_TURRET`, `INTERIOR_LAYOUT`, `INTERIOR_TURRET` et `SOCKET_<poste>` permettent d’examiner les différentes couches. Certains véhicules à casemates n’ont pas de tourelle.

Les deux études spécifiques du Renault FT et du Tiger I atteignent les dimensions hors tout retenues sans redimensionnement global, à la précision des flottants de l’export. Pour les 28 autres véhicules, l’enveloppe extérieure est ajustée indépendamment sur les axes documentés. Les limites exportées correspondent donc aux largeur, hauteur et longueur hors tout retenues, avec les jupes quand leur largeur est renseignée. **Cet ajustement affine ne valide pas les surfaces intermédiaires, les angles de blindage, les épaisseurs, la longueur de caisse ni les proportions de chaque pièce.** Le rapport conserve les facteurs appliqués. La longueur de caisse sert de référence de construction et reste à contrôler séparément.

## Fidélité restant à établir

Les dimensions générales, le nombre de membres d’équipage et certaines caractéristiques de construction ont des références publiques. Les positions exactes XYZ des postes, les dégagements, les attaches, les instruments, les câbles, les matériaux et les aménagements cachés n’ont pas de relevés complets dans les sources consultées. Les sièges et compartiments visibles en coupe sont des hypothèses de travail. Leur teinte et leur nom les distinguent de la coque.

Les petites pièces extérieures et les teintes sont aussi estimées. Les schémas de chenilles, les roues, les tourelles et les équipements sont construits avec des fonctions communes et des paramètres propres aux variantes. L’affectation des matériaux et les silhouettes demandent un travail supplémentaire par exemplaire. Aucun modèle n’est certifié comme asset historique AAA.

Les sources comprennent des fiches de musées, des tableaux de caractéristiques, des articles techniques et des encyclopédies. Certaines tables décrivent une famille, certaines photographies une variante voisine. Ces cas sont signalés dans chaque entrée. Les scans de manuels et les photographies consultés restent hors de l’archive. La collection n’intègre aucun modèle 3D provenant d’un tiers.

Les intérieurs sont désormais construits autour des places de l’équipage. Le Renault FT possède des panneaux creux avec des ouvertures réelles. Sur les 29 autres maquettes, les nœuds `LINER_HULL` et, le cas échéant, `LINER_TURRET` remplacent la coque pleine lors des vues à bord. Ces parois d’étude entourent les assises, les cadrans, la radio, les supports, les rangements et les volumes mécaniques selon les fonctions de chaque poste. Les modèles de cette famille partagent de nombreux sous-ensembles. Leurs dégagements et leurs champs de vision restent approximatifs.

La passe 0.4 précise deux modèles dans des modules Blender dédiés.

- Le *Manuel pratique du char Renault* de Goutay décrit la version canon de 6,7 t, la voie de 1,40 m, l’empattement de 2,80 m, les patins de 340 mm et la garde au sol de 500 mm. Les planches décrivent aussi 32 patins par côté, six rouleaux supérieurs et neuf galets. Les coordonnées des sièges n’y sont pas cotées. Le module `renault.py` reprend la tourelle conique Girod, les ensembles de bogies, les portes et la queue amovible. Deux rayons traversent les fentes depuis les yeux des deux occupants, en position neutre.
- Les données techniques secondaires du Tiger I ont conduit à corriger la hauteur de caisse, l’axe du canon et le décalage de tourelle vers l’arrière. Le module `tiger.py` s’appuie aussi sur les vues de Bovington pour le glacis, la visière, les galets imbriqués, la tourelle courbe et le masque. Les 96 patins par côté et quatre groupes doubles et quatre triples suivent le tableau d’Alan Hamby. Ces valeurs demandent encore une confrontation à un exemplaire ou à des plans constructeur.

![Profil trois quarts de l’étude Tiger I](images/collection-tiger.jpg)

![Vue du conducteur du Tiger I](images/collection-tiger-inside.jpg)

Le Mark IV illustre un désaccord qui reste ouvert. Fuller, en 1920, donne un gabarit impérial qui converti vaut environ 8,052 × 4,115 × 2,489 m. Les tables métriques retenues dans cette étude donnent 8,05 × 4,11 × 2,46 m. La fiche conserve les deux références.

## Reproduire et vérifier

Après un clonage, installer Git LFS et récupérer les maillages avant la compilation.

```sh
git lfs pull
npm ci
npm test
npm run build
npm start
```

Pour régénérer les trente modèles à partir du catalogue avec Blender 4.3.2 installé, lancer les commandes suivantes depuis la racine.

```sh
blender --background --threads 2 --python scripts/vehicles/build.py
node scripts/vehicles/verify.mjs
blender --background --threads 2 --python-exit-code 1 --python scripts/vehicles/verify_native.py
```

L’option `--ids` sélectionne des variantes. Les options `--output` et `--blend` choisissent les dossiers. `--render` ajoute une scène de studio et calcule une vue de contrôle, en plus de l’export GLB effectué au préalable.

```sh
blender --background --python scripts/vehicles/build.py -- --ids renault-ft,tiger-i --render
```

Les contrôles automatiques vérifient les ressources embarquées, la validité des sommets, les enveloppes en mètres et les 153 repères de postes. Ils ne constituent pas une comparaison géométrique à des plans complets. La revue de la galerie a porté sur les trente silhouettes, puis sur le FT, le Mark IV, le Tiger I et le B1 bis en vue extérieure, de profil et en coupe. Les corrections ont traité notamment des roues hors chenilles, l’échappement du Mark IV, les côtés des postes, les matériaux exportés et les dimensions avec jupes du Panzer IV H.

Le musée charge un seul modèle à la fois et libère les ressources lors du changement de variante. Il dessine à la demande. Les essais Chromium incluent recherche, filtres, changements rapides, erreur de chargement, retour au menu et affichage tactile simulé. Les profils GPU, le comportement sur téléphone physique et une session de travail prolongée dans Blender restent à mesurer.

Les **104 tests** du dépôt passent. Les trente exports totalisent 200 819 308 octets et 3 233 066 triangles. Le navigateur en charge un seul à la fois. Les contrôles de rotation évaluent les 153 postes sous huit angles. Parmi eux, 66 suivent une tourelle. Le script `verify_native.py` rouvre les trente fichiers Blender. Il vérifie plusieurs cotes du FT et du Tiger I ainsi que les vues avant des autres véhicules sur douze rayons par place dans l’habitacle. Ces sondages ne couvrent pas tous les angles de caméra ni toutes les intersections possibles.

Pour reproduire le contrôle du musée dans Chromium, installer Playwright séparément, démarrer le serveur de jeu compilé puis lancer `node scripts/vehicles/browser.cjs`. La variable `CHROMIUM` peut indiquer le chemin du navigateur. Les captures sont produites dans `build/vehicles/browser`.

![Étude du Renault FT dans le musée compilé](images/collection-ft.jpg)

![Coupe d’étude et postes du Tiger I](images/collection-tiger-cut.jpg)

## Provenance

Les maillages et la texture de peinture d’étude ont été produits par le script Blender du projet. Les liens de référence servent à documenter les objets et les chiffres. Ils n’accordent pas de droits supplémentaires sur les documents ou photos liés. Le code du visualiseur utilise Three.js r180 et ses modules sous licence MIT. Les autres crédits du jeu restent dans [TEXTURES.txt](TEXTURES.txt) et la distribution compilée.

La méthode de contrôle a suivi le guide externe Fidelity Followers, révision `d17dbafeec650bfee740110265e6a9d135242ed2`, avec une revue indépendante des sources et des premiers exports. Le guide lui-même n’est pas redistribué.

## Variantes livrées

| Modèle | Année retenue | Équipage |
| --- | ---: | ---: |
| Renault FT canon · 37 mm SA 18 | 1918 | 2 |
| Mark IV Male | 1917 | 8 |
| Mark V Male | 1918 | 8 |
| Sturmpanzerwagen A7V · 57 mm | 1918 | 18 |
| Schneider CA1 · 75 mm Blockhaus | 1917 | 6 |
| Saint-Chamond M2 · 75 mm modèle 1897 | 1918 | 8 |
| Tiger I Ausf. E · tourelleau haut | 1943 | 5 |
| Tiger II Ausf. B · tourelle de série | 1944 | 5 |
| Panther Ausf. G · série 1944 | 1944 | 5 |
| Panzer III Ausf. J · 5 cm KwK 39 L/60 | 1942 | 5 |
| Panzer IV Ausf. H · 7,5 cm KwK 40 L/48 | 1943 | 5 |
| M4A3(75)W Sherman · 75 mm M3, VVSS | 1944 | 5 |
| Churchill Mk VII · A22F | 1944 | 5 |
| Cromwell Mk IV · A27M | 1944 | 5 |
| T-34-85 · modèle 1944, ZiS-S-53 | 1944 | 5 |
| KV-1 · fin 1941, ZiS-5 | 1941 | 5 |
| IS-2 · modèle 1944, glacis redressé | 1944 | 4 |
| Char B1 bis · APX 4 | 1940 | 4 |
| SOMUA S35 · APX 1 CE | 1940 | 3 |
| Type 97 Chi-Ha · canon de 57 mm | 1939 | 4 |
| Centurion Mk 3 | 1948 | 4 |
| Chieftain Mk 5 | 1970 | 4 |
| M48A3 Patton | 1963 | 4 |
| M60A1 | 1962 | 4 |
| T-54 modèle 1951 · T-54-3 | 1951 | 4 |
| T-55A | 1961 | 4 |
| T-62 modèle 1972 | 1972 | 4 |
| T-72M1 | 1982 | 3 |
| AMX-13/75 modèle 1951 · FL 10 | 1951 | 3 |
| AMX-30 B2 | 1982 | 4 |
