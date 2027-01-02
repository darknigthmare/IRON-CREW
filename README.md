# IRON CREW

**Tank Warfare Crew Simulator — bible de conception v1.2**

> On ne joue pas un tank : on vit à l'intérieur d'un blindé avec son équipage.

Jeu de simulation blindée réaliste, FPS, coopératif et solo, avec équipages à postes distincts, interfaces diégétiques, intérieurs et extérieurs à l'échelle, grandes cartes, météo, simulation physique et missions narratives et dynamiques.

## Documents

- [Bible principale](docs/GAME_BIBLE.md)
- [Équipages et postes](docs/CREW_AND_INTERACTIONS.md)
- [Catalogue des véhicules](docs/VEHICLE_CATALOG.md)
- [Cartes et missions](docs/WORLD_AND_MISSIONS.md)
- [Architecture et techniques next-gen](docs/TECHNICAL_DESIGN.md)
- [Production et jalons](docs/ROADMAP.md)
- [Instructions pour les agents](AGENTS.md)

## Principes non négociables

1. Pas de HUD artificiel en jeu, informations transmises par instruments, son, voix et environnement; aides d'accessibilité facultatives.
2. Chaque poste a des responsabilités et interactions significatives. Le nombre de postes est spécifique au véhicule; l'IA remplace les absents en solo ou coopératif.
3. Les modèles et environnements prétendant à la fidélité historique utilisent des références sourcées et distinguent hypothèses et mesures vérifiées.
4. Interiors/exteriors synchronisés, géométrie à l'échelle, animation des interactions à bord et à l'extérieur.
5. Qualité AAA comme standard de conception à atteindre, jamais comme qualité déjà obtenue.
6. Fonctionnalités et performances validées par des tests, pas seulement annoncées.

## À chacun sa tâche · 0.16.0

En route, le tireur relève des fanions de veille qui annoncent le prochain imprévu, et le chargeur arrime les obus avant les ornières. Au retour de **Longue Veille**, un troupeau traverse la chaussée. Les éoliennes tournent et les oiseaux s'envolent au passage du char.

[Règles, mesures et limites](docs/VEILLE_016.md) · [Vingt prochaines propositions](docs/PRIORITES_016.md)

![Troupeau arrêté sur la route](docs/images/troupeau-016.jpg)

## Route vivante · 0.15.0

Un arbre couché demande une décision aux quatre postes : arrêt, désignation, obus explosif et tir, ou passage au pas. Cinquante lieux-dits bordent les routes et figurent sur la carte. Le sol se détrempe, la brume remplit les creux et l'orage éclaire la route.

[Règles, mesures et limites](docs/ROUTE_015.md) · [Vingt prochaines propositions](docs/PRIORITES_015.md)

![Arbre en travers de la route, puis dégagé](docs/images/arbre-015.jpg)

## Lumière et streaming · 0.14.0

En rendu **Cinéma**, les phares percent la brume, le char se reflète dans les flaques et les surfaces éclairées renvoient leur lumière. Les textures des lieux quittés sont libérées pendant la route. L’option **Lumière avancée** coupe ces effets.

[Fonctionnement, mesures et limites](docs/LUMIERE_014.md) · [Vingt prochaines propositions](docs/PRIORITES_014.md)

![Phares du Bélier de nuit, sans puis avec la lumière avancée](docs/images/lumiere-nuit-014.jpg)

## Décider en route · 0.13.0

Dans **La Traversée** et **Longue Veille**, des ornières, des réserves et des bruits mécaniques demandent une décision entre les haltes. Le chef ralentit avec **L**, s’arrête avec **O** et fait réparer avec **R**. Les lieux reconnus à l’aller restent sur la carte pour le retour.

[Guide, mesures et limites](docs/ROUTE_013.md) · [Vingt prochaines propositions](docs/PRIORITES_013.md)

![Panneau d’ornières sur la route du Val d’Orne](docs/images/ornieres-013.jpg)

## Piloter à l’interphone · 0.12.0

En **Simulation**, la route se lit sur le terrain et sur une carte papier. Le conducteur appelle le pisteur avec **U**. Le chef de char observe aux jumelles avec **V**, choisit un grossissement ×4 ou ×7 et répond avec **U**. **T** conserve la photographie dans le carnet. Activez le **mode Débutant** pour afficher la direction et suivre le véhicule sur la carte.

Les **30 blindés du musée** disposent d’un essai de vitesse et de fiches sourcées. Les opérations utilisent les deux Bélier fictifs. Essayez **Les Feux du col** en solo ou **Crue · Deux équipages** en réseau.

[Guide et état des vingt demandes](docs/PISTEUR_012.md) · [Vitesses et sources](docs/MOBILITE_012.md) · [Échelle de l’équipage](docs/ECHELLE_012.md) · [Éclairage](docs/LUMIERES_ET_COL_012.md) · [Vingt prochaines propositions](docs/PRIORITES_012.md)

![Conduite du Bélier de nuit sur le Delta](docs/images/pilote-nuit-012.jpg)

## Relève après la crue · 0.11.0

Dans **Solo**, ouvrez **Relève après la crue** sur le Delta. Regardez la montée à bord avec **V**, puis répartissez le balisage et le transport avec Aurore. Le chef donne le départ avec **O** et consulte la carte avec **M**.

Le terrain d’essai propose un banc de freinage de nuit ou sous la pluie et une panne d’interphone. Le carnet de traversée permet de conserver un incident et de comparer deux caméras. En peloton, les deux chars peuvent partager une scène de dix secondes.

[Guide des vingt changements et limites](docs/RELEVE_011.md) · [Vingt pistes pour la suite](docs/PRIORITES_011.md)

![L’angle du conducteur et celui du guide au même instant](docs/images/double-vue-011.jpg)

## Guidage et vie à bord · 0.10.0

Dans **Terrain d’essai**, prenez la conduite puis ouvrez **Échap → Guidage avec passage d’Aurore**. Le pilote freine dès que le camion masque le guide. Relâchez puis reprenez l’accélérateur après confirmation. **Échap → Revoir les 15 dernières secondes** affiche les appuis et la cause de l’arrêt au ralenti en solo.

**I** appelle les postes et **U** vérifie le fanion. En peloton, si le pilote demande une décision, **J** le fait patienter et **K** lui fait chercher un passage. Dans **Secours Aurore**, la carte **M** permet de rappeler Lina pendant son inspection. L’embarquement, le travail à la clé, la marche réseau et le transfert des évacués ont été retravaillés.

[Les 20 changements et leurs essais](docs/EQUIPAGE_010.md) · [20 nouvelles propositions](docs/PRIORITES_010.md)

## Bots et animations · 0.9.1

Le pilote IA freine devant le deuxième char et les bots suspendent le tir pendant une inspection à pied. Dans **Secours Aurore**, le tireur passe désormais par sa trappe, contourne la caisse puis rejoint le capot. Les appuis sur les marches, les bottes, les gestes des mécaniciens et la marche en coopération ont été revus.

[Audit et essais à reproduire](docs/AUDIT_091.md) · [Plan de travail de la 0.10](docs/PRIORITES_091.md)

## Embarquement · 0.9.0

Dans **Jouer en solo**, choisissez votre poste puis **Embarquer**. L’équipage grimpe sur le Bélier et rejoint ses sièges. **Espace** passe la scène. L’option **Embarquement animé** dans Paramètres règle les départs suivants.

[![Le chef s’installe dans le Bélier, image prise en jeu](docs/images/embarquement-09.jpg)](docs/EMBARQUEMENT.md)

- **Secours Aurore** propose dépannage, choix de passage, observation aux jumelles, évacuation et remorquage dans le Delta. Prenez le poste du chef et donnez le départ avec **O**. Utilisez **M** pour les ordres.
- **Grande traversée** ouvre la Chaîne des Marches sur 256 km². Comptez plus de 42 km pour l’aller-retour. **B** modifie le choix à la prochaine bifurcation.
- Le **Garage** accueille les salles de briefing et de radio, l’instructeur, le diagnostic et les exercices de guidage au sol. **Carrière → Archives** permet de revoir les séquences conservées en solo.
- **Musée → Renault FT → Essai sur piste** donne accès aux postes pilote et chef en alternance. **Paramètres → Banc graphique** mesure les trois réglages de rendu sur la machine locale.

[Guide des vingt chantiers et limites](docs/EMBARQUEMENT.md) · [Vingt propositions pour la suite](docs/PRIORITES_09.md)

## Convoi Aurore · 0.8.0

Dans **Jouer en solo → Convoi Aurore**, escortez le camion jusqu’au dépôt. Au volant, utilisez **V** pour surveiller l’arrière et **M** pour vérifier l’écart. À la place du chef, ouvrez l’écoutille pour le relevé, puis confirmez chaque livraison avec **Espace** quand le camion s’est arrêté. Attendez huit secondes avant de repartir.

[![Le conducteur surveille Aurore dans les Cimes de Sagne](docs/images/aurore-08.jpg)](docs/CONVOI_AURORE.md)

Après le débriefing, **Carrière → Parc → Inspecter à pied** permet de réviser chaque véhicule. Dans **Paramètres**, activez la conservation de l’usure pour repartir avec la mécanique dans l’état où vous l’avez laissée. La 0.8 ajoute aussi la suspension animée, les sons spatialisés, la priorité aux messages radio, le mode mono et la reprise de poste après une coupure réseau.

[Guide et mesures de la 0.8](docs/CONVOI_AURORE.md) · [Vingt améliorations proposées](docs/PRIORITES_08.md)

## Trois secteurs de 64 km²

Dans **Jouer en solo**, lancez **La Traversée** pour franchir les cols, le bocage ou les digues sur 10 à 12 km. **Longue Veille** vous ramène au pas de tir après 20 à 24 km de route, une halte de ravitaillement et un changement de lumière. Laissez le siège du conducteur à l’IA pour observer le trajet depuis la tourelle.

[![Carte de Longue Veille dans les Cimes de Sagne](docs/images/routes-07.jpg)](docs/GRANDS_SECTEURS.md)

[Guide des grandes cartes, contrôles et mesures](docs/GRANDS_SECTEURS.md)

| Val d’Orne | Cimes de Sagne | Delta des Forges |
| --- | --- | --- |
| ![Route du moulin](src/textures/orne.webp) | ![Gare du téléphérique](src/textures/cimes.webp) | ![Digue du phare](src/textures/delta.webp) |
| Chemin du moulin | Corniche ouest | Digue est |

Choisissez le paysage dans **Jouer en solo**, **Coopération**, **Carrière** ou **Terrain d’essai**. Les six opérations se jouent dans chaque secteur. La carte affiche les haltes, les distances et la route en rouge. Touchez le sélecteur d’itinéraire pour changer la route de départ. Le chef de char peut encore donner l’ordre **B** avant la prochaine bifurcation.

[Guide des trois secteurs et mesures de la 0.6](docs/SECTEURS.md) · [Opérations et éditeur](docs/OPERATIONS.md)

## Équipage 0.5.0

| Conducteur | Tireur | Chargeur | Chef de char |
| --- | --- | --- | --- |
| ![Malik Fall](src/crew/driver.webp) | ![Lina Tran](src/crew/gunner.webp) | ![Jules Perrin](src/crew/loader.webp) | ![Éric Vallet](src/crew/commander.webp) |
| Malik Fall · 1,81 m | Lina Tran · 1,64 m | Jules Perrin · 1,75 m | Éric Vallet · 1,73 m |

Les équipiers du Bélier bougent avec leurs commandes, reprennent les postes libres et se coordonnent en cas de panne. Pour voir les visages dans le char, ouvrez **Échap → Photo → Caméra → Portraits** en solo. La pause indique la tâche de chaque coéquipier. Les commandes du chef permettent de régler l’allure et de suspendre le tir des équipiers IA.

[Personnages et atelier Blender](docs/EQUIPAGE.md) · [Conduite et ordres IA](docs/CREW_AI.md) · [Éclairage, rendu et portraits](docs/TECHNIQUES_RENDU.md)

## Collection historique 0.4.0

[Jouer sur Vercel](https://iron-crew-tau.vercel.app/) · [Monter à bord du Renault FT](https://iron-crew-tau.vercel.app/#musee/renault-ft/driver) · [Examiner le Tiger I](https://iron-crew-tau.vercel.app/#musee/tiger-i)

Les liens directs vers les véhicules nécessitent la version 0.4.0 en production. Choisissez **Visiter** pour prendre place à bord. Regardez autour de vous par glissement, avec les flèches ou avec **Souris**. Changez de poste avec **Page ↑ / ↓**. La **Lampe** éclaire les détails. Le bouton **Tourelle** permet de faire pivoter les postes mobiles sur les 25 modèles concernés. **Extérieur** revient à la vue d’ensemble. Pour partager un modèle ou une place, copiez l’adresse affichée par le navigateur.

Le **Musée des blindés** présente trente études 3D de variantes réelles, avec vues extérieures, coupe, postes et références. Les enveloppes sont calées en mètres. Les intérieurs et les surfaces restent approximatifs. Consultez [le périmètre, la liste et les contrôles de la collection](docs/HISTORICAL_COLLECTION.md).

Les GLB du musée utilisent Git LFS. Après clonage, lancez `git lfs pull` avant la compilation. Avec Blender 4.3.2, `blender --background --python scripts/vehicles/build.py` régénère les trente fichiers natifs dans `build/vehicles`. Ils sont aussi fournis dans l’archive de livraison.

## Jouer à IRON CREW 0.12.0

L’académie propose **six opérations, un terrain d’essai, un atelier et un éditeur** sur trois cartes distinctes de 64 km² chacune. Deux opérations spéciales complètent la campagne, dont une sur une quatrième carte de 256 km². Le Bélier 04 embarque quatre personnes. Sur le 04 A, le chargement automatique ramène l’équipage à trois. Les deux véhicules sont fictifs. L’IA occupe chaque siège libre.

![Bélier 04 dans le hangar de l’académie, rendu du jeu en mode Cinéma](docs/images/hangar-02.jpg)

### Installation

Il faut Node.js 22.12 ou une version ultérieure et un navigateur avec WebGL 2. Depuis la racine du dépôt, lancez les commandes suivantes.

```sh
npm ci
npm run build
npm start
```

Ouvrez [le jeu sur cet ordinateur](http://localhost:3000). La variable `PORT` permet de changer de port. Pour le développement, utilisez `npm run dev` après installation. Pour le solo hors ligne, lancez `npm run portable` et ouvrez **build/IRON-CREW.html**. Pour inclure les trente blindés dans une seule page hors ligne, utilisez `npm run portable:collection` et ouvrez **build/IRON-CREW-MUSEE.html**. La coopération et le duel nécessitent un serveur.

Utilisez un navigateur avec accélération graphique. Sous **Paramètres → Rendu 3D**, choisissez **Cinéma** pour les matériaux détaillés, les ombres et le traitement HDR sur matériel compatible. Préférez **Économie** sur appareil modeste.

### Mise en ligne sur Vercel

Le projet Vite se compile avec `npm run build:vercel`. Le dossier `dist` contient le jeu et les trente GLB compressés individuellement sans perte. Chaque fichier porte une empreinte de son contenu. Le musée requiert WebGL 2 et un navigateur avec `DecompressionStream`. Le build sait récupérer un pointeur Git LFS du dépôt public à la révision Git de Vercel et vérifie son empreinte avant de publier.

Le projet Vercel `iron-crew` est relié au dépôt GitHub. Les envois sur `codex/iron-crew-prototype` déclenchent la production. Pour déployer manuellement depuis une copie locale complète, utilisez `vercel link`, puis `vercel deploy --prod --archive=tgz`. La commande `vercel git connect` active les déploiements du dépôt si l’intégration GitHub a accès au projet. La branche de production doit contenir le jeu et son fichier `vercel.json`.

Pour les essais courts, la fonction WebSocket `/api/crew` partage la simulation du serveur Node. Sur Vercel, les salons restent locaux à une instance Fluid et la connexion est limitée à cinq minutes. Des joueurs envoyés sur des instances différentes ne partagent pas leur salon. Pour une mission en réseau complète, utilisez le serveur Node persistant avec `npm run build` puis `npm start`. Le solo et le musée sont indépendants du serveur de partie.

### Première sortie

Choisissez **Jouer en solo → Conducteur → Embarquer**. Démarrez avec **F**. Demandez votre chemin au pisteur avec **U**, repérez les panneaux et freinez à la halte. La flèche de navigation est réservée au mode Débutant. Restez à l’arrêt pendant les actions de vos coéquipiers. La radio annonce la suite.

| Poste | Commandes |
| --- | --- |
| Conducteur | **F** démarre ou coupe le moteur. **ZQSD**, **WASD** ou les flèches pilotent le char. **Espace** freine. **V** bascule sur la caméra arrière. |
| Tireur | **V** active la lunette. Visez par glissement ou avec les flèches. **Espace** ou un clic court tire. Sur le 04 A, **A** ou **D** sélectionne le prochain AP ou HE. |
| Chargeur du 04 | **A** prend une cartouche AP, **D** une HE. **Espace** lance le cycle lorsque la culasse est vide. |
| Chef de char | **F** manœuvre l’écoutille. **V** active les jumelles. La molette ou **+ / −** règle le grossissement. **U** transmet un relevé et **T** prend une photo aux jumelles. **O** donne l’ordre de marche ou de halte à l’IA. **L** bascule l’allure du conducteur IA et **X** suspend ou autorise le tir IA. À la manette, utilisez les boutons d’épaule gauche et droit. **Espace** permet de confirmer par radio, de désigner un disque ou de demander le transfert des rescapés ou des cargaisons. |

**M** affiche la carte, le diagnostic et le journal radio. **1, 2, 3 et 4** changent de poste, sauf le **3** sur le 04 A. **R** lance la réparation à l’arrêt. **H** rappelle les touches en simulation ou affiche le guide en mode Débutant. Maintenez le clic et glissez pour regarder autour de vous. **C** recentre la vue. Les cadrans sont interactifs. Le compteur du conducteur indique la distance parcourue depuis le départ.

Sur écran tactile, faites glisser la vue et utilisez le joystick et les boutons de votre poste. Le format paysage laisse plus de place aux instruments. Une manette standard peut aussi commander le véhicule. Le stick gauche pilote, le droit regarde ou vise, la croix gauche/droite change de siège.

### Explorer l’académie

- **Garage** démarre à pied. Marchez avec ZQSD ou WASD et courez avec Maj. Ouvrez **Échap → Atelier mécanique** et choisissez une panne. Approchez de l’arrière pour le moteur, d’un flanc pour les chenilles ou de l’avant pour la radio, puis appuyez sur **R**. **E** permet de monter près du véhicule ou de descendre à l’arrêt.
- **Terrain d’essai** permet de conduire et de tirer librement. Pour envoyer le conducteur IA à une des huit haltes ou au pas de tir, choisissez **M → Itinéraire libre → Départ**. **O** commande la marche ou la halte. **T** réarme les trois disques. Pour les relevés, consultez **M** et restez trois secondes à moins de 25 m du repère à pied ou à l’arrêt.
- **Carrière** conserve séparément les records des six opérations de chaque secteur, les qualifications, les distinctions et le journal. **Éditeur** permet d’ordonner les haltes, de choisir un exercice, des cibles, un délai, une panne et un trajet de retour. Consultez [le guide des opérations](docs/OPERATIONS.md).
- **Échap** ouvre le menu. En mission solo, **Sauvegarder** crée un point de reprise accessible depuis **Jouer en solo**. Au-delà de l’académie, **Reprise auto** utilise un emplacement distinct à chaque étape et après deux minutes de trajet. Un échec préserve les points de reprise. Une victoire libère ceux de cette sortie. Le stockage est local au navigateur. Les modes **Photo** et **Replay** permettent de choisir la caméra, y compris la vue aérienne, le zoom et d’enregistrer un PNG. Le replay en mémoire couvre environ les deux dernières minutes de jeu.

### Coopération, duel et peloton

Chaque participant doit pouvoir atteindre le même serveur HTTP et sa route WebSocket `/crew`. Réservez ce serveur à un groupe de confiance.

1. L’hôte ouvre **Coopération → Créer**, choisit le secteur, l’opération ou l’académie, le véhicule et le poste, puis partage le code à cinq caractères du menu d’équipage.
2. Chaque autre joueur choisit **Rejoindre**, saisit le code et choisit un poste libre. Le serveur vérifie la disponibilité à l’embarquement. Pour écrire sur l’interphone, ouvrez le menu d’équipage ou la carte. La partie continue pendant leur consultation.
3. En **Duel chronométré**, l’hôte pilote avec l’équipe A. Un adversaire choisit **Duel · B**. Le décompte démarre à partir d’une personne par équipe. Les deux chars effectuent le même parcours sur des terrains séparés. Le premier équipage à terminer gagne.

4. En **Peloton**, deux chars partagent le terrain d’essai. L’interphone vocal est facultatif. Maintenez **P** pour émettre après activation du micro.

Lors d’une coupure, le poste reste réservé vingt secondes et le même onglet tente de le reprendre automatiquement sur la même instance. L’IA assure le relais tant que la partie avance. Quitter volontairement libère la place. Au-delà du délai, revenez avec le code et un siège libre. Chaque équipier peut descendre. Les autres voient ses déplacements et ses interventions. Voir [Peloton et interphone](docs/PELOTON.md). Le serveur suspend un salon vide pendant quinze minutes. Son redémarrage efface les salons.

### Vérification et périmètre

`npm test` exécute les tests de jeu, géométrie, réseau et reprise. Lancez `git lfs pull` avant, sinon les contrôles du musée échouent. `node scripts/check-rhythm.mjs` mesure le rythme des longues missions. GitHub rejoue ces contrôles à chaque demande de fusion. Le [bilan illustré de la version 0.2](docs/VERSION_02.md) compare les résultats à la bible et indique les limites du rendu web. Le [bilan de la version 0.1](docs/PROTOTYPE.md) reste disponible pour comparaison.
