# IRON CREW

**Tank Warfare Crew Simulator — bible de conception v1.0**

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

## Prototype jouable 0.1.0

Dans cette version web en français, prenez place à bord du **Bélier 04**. L’académie comprend un garage explorable à pied, un terrain d’essai de 4 km² et une mission de sauvetage. Choisissez parmi quatre postes. L’IA occupe chaque siège libre. Les conditions disponibles sont le temps clair, la pluie et le crépuscule.

![Poste du conducteur en jeu](docs/images/conduite.jpg)

### Lancer le jeu

Avec Node.js 22.12 ou plus récent et un navigateur compatible WebGL 2, lancez depuis la racine du dépôt les commandes suivantes.

```sh
npm ci
npm run build
npm start
```

Ouvrez le port HTTP **3000** de la machine. En développement, utilisez `npm run dev` après installation. La variable `PORT` permet de changer de port. Pour générer une page autonome qui regroupe le jeu solo et tous ses éléments, lancez `npm run portable` puis ouvrez `build/IRON-CREW.html` dans le navigateur. La coopération demande le serveur Node.

### Première sortie

Choisissez **Jouer en solo → Conducteur → Embarquer**. Démarrez avec **F**. Suivez la route vers le nord, puis freinez à proximité des panneaux **HALTE**. L’écran vert indique la direction et la distance de l’étape. La radio annonce la suite. Restez à l’arrêt pendant les actions de vos coéquipiers.

| Poste | Commandes |
| --- | --- |
| Conducteur | F démarre ou coupe le moteur. ZQSD, WASD ou les flèches pilotent le char. Espace freine jusqu’à l’arrêt. |
| Tireur | V active la lunette. Visez par glissement ou avec les flèches. Espace ou un clic court tire. |
| Chargeur | A prend une cartouche AP, D une HE. Espace lance le cycle lorsque la culasse est vide. |
| Chef de char | F manœuvre l’écoutille. V active les jumelles. O donne l’ordre de marche ou de halte à l’IA. Espace confirme la liaison, désigne un disque ou demande le transfert des rescapés selon l’étape. |

**M** ouvre la carte et le journal radio. **1 à 4** change de siège. **R** lance la réparation après l’incident. **H** affiche ou masque le guide. Maintenez le clic et glissez pour regarder autour de vous, puis appuyez sur **C** pour recentrer la vue. Les cadrans sont interactifs. Touchez par exemple l’écran de navigation du conducteur pour consulter la carte. **Échap** ouvre le menu. En mission solo, **Sauvegarder** enregistre un point de reprise local accessible depuis **Jouer en solo**.

En essai libre, le conducteur IA attend l’ordre **O**. **T** réarme les trois disques. Pour l’inspection à pied, arrêtez le char, appuyez sur **E**, puis marchez avec ZQSD ou WASD et courez avec Maj. Revenez près du véhicule et appuyez sur **E** pour remonter. En coopération, seul le conducteur peut descendre pour cette inspection locale.

Sur écran tactile, faites glisser la vue et utilisez le joystick et les boutons de votre poste. Le format paysage laisse plus de place aux instruments.

### Coopération

Chaque joueur doit pouvoir accéder au même serveur HTTP et à sa route WebSocket `/crew`. Créez un groupe depuis **Coopération**, choisissez la mission ou l’académie, puis partagez le code à cinq caractères indiqué dans le menu d’équipage. Les autres joueurs choisissent **Rejoindre** et un poste libre. Saisissez les messages d’interphone dans le menu d’équipage ou la carte. Le temps continue pendant leur consultation.

Le serveur conserve en mémoire un salon vide pendant 15 minutes. Un joueur déconnecté peut revenir avec le code et choisir un siège libre. Le redémarrage du serveur supprime les salons. Ce prototype est prévu pour un groupe de confiance. Il ne contient ni comptes ni modération de serveur public.

### Vérification et périmètre

`npm test` exécute les tests de jeu, géométrie, réseau et reprise. Voir [le parcours, les mesures et les limites](docs/PROTOTYPE.md). La bible et la feuille de route décrivent l’objectif de production. Les véhicules historiques, les grandes opérations, le PvP, la campagne complète et le portage Unreal Engine restent à réaliser.
