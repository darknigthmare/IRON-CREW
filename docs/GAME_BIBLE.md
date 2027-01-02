# IRON CREW — Bible de conception v1.2

## Vision
Simulation blindée FPS réaliste, sans interface artificielle, où chaque joueur incarne un membre d'équipage à l'intérieur d'un véhicule blindé réellement explorable. La coopération, la communication, les instruments, les sensations mécaniques, la gestion des situations et l'attachement à l'équipage définissent le jeu.

## Promesse
> Personne ne voit tout. Personne ne fait tout. Le char n'avance que si l'équipage se parle.

- **Ce que le joueur raconte après une partie** : une décision prise à plusieurs avec une information incomplète, et ce qu'elle a coûté.
- **Ce qui distingue le jeu** : la route compte autant que le tir. Le blindé est un lieu de travail partagé, pas une arme pilotée par une seule personne.
- **Public visé** : groupes de deux à quatre amis, puis joueurs solo attirés par la simulation et l'ambiance. Hypothèse à confirmer par des essais.
- **Anti-objectifs** : course au score, collection de statistiques, omniscience, attente vide, mini-jeu sans effet sur la mission.

## Identité
- Modes : campagne solo, coopération jusqu'au nombre réel de postes, batailles PvP/PvE/PvPvE, opérations prolongées, entraînement, éditeur de missions et bac à sable.
- Époques : Première Guerre mondiale, Seconde Guerre mondiale, guerre froide, époque contemporaine et prototypes, séparées par modes et serveurs cohérents.
- Direction : photoréalisme, 1:1 pour les dimensions vérifiables, audio spatial, animations corporelles, destruction crédible, météo et cycle diurne.
- Expérience : joueur incarné, déplacements à pied et dans le char, postes occupés physiquement, écoutilles, optiques, radio, composants et matériel.
- Chaque véhicule reste un lieu vécu : trajet, observation, ambiance, maintenance et incidents importent autant que les engagements.

## Piliers
1. Équipage plutôt qu'avatar-véhicule.
2. Informations diégétiques : instruments, interphone, cartes papier ou écrans embarqués, observations; aides d'accessibilité configurables.
3. Postes distincts et adaptables aux architectures documentées, notamment chargeurs automatiques et postes combinés.
4. Traversée de vastes environnements à l'échelle crédible, densité et durée de jeu suffisantes.
5. Solo viable par équipage IA et coopératif robuste aux déconnexions.
6. Fidélité documentée sans affirmer que chaque caractéristique est connue.
7. Maintenance, personnalisation, progression de carrière sans statistiques irréalistes de puissance.

## Boucle
Base/garage → briefing → sélection et inspection du char → attribution des postes → embarquement → déplacement → mission et événements → incidents, assistance ou évacuation → retour/débriefing → entretien et progression.

### Trois échelles de jeu
| Échelle | Durée visée | Question posée à l'équipage |
| --- | --- | --- |
| Geste | 2 à 20 s | Qui agit, et l'a-t-il annoncé ? |
| Situation | 1 à 4 min | Que risque-t-on à continuer, à ralentir ou à s'arrêter ? |
| Sortie | 10 min à 2 h | Dans quel état rentrons-nous, et qu'avons-nous appris du terrain ? |

Chaque situation modifie une ressource de la sortie : temps, munitions, mécanique, information ou confiance. Sinon, elle relève de l'ambiance et ne doit pas interrompre les joueurs.

### Règles d'une bonne décision
1. **Perçue avant d'être subie.** Un panneau, un bruit ou un équipier l'annonce assez tôt pour réagir.
2. **Au moins deux réponses défendables.** Aucune n'est toujours la meilleure.
3. **Une conséquence lisible et récupérable.** Pas d'échec immédiat pour un imprévu de route.
4. **Une parole entre deux postes.** Celui qui sait n'est pas toujours celui qui agit.
5. **Une mémoire du lieu.** Un endroit reconnu à l'aller sert au retour.

### Responsabilités en route
| Poste | Il sait | Il décide | Il dépend de |
| --- | --- | --- | --- |
| Conducteur | Sol proche, bruit, vitesse | Trajectoire et freinage | Chef pour anticiper |
| Chef de char | Horizon, carte, mission | Allure, halte, itinéraire | Conducteur pour l'état du char |
| Tireur | Détail lointain dans l'axe de l'optique, fanions de veille | Moment du tir | Chef pour la désignation |
| Chargeur | Stock et soute | Munition préparée, arrimage | Tireur pour le besoin |

L'[arbre couché](ROUTE_015.md) fait travailler les quatre postes ensemble. Depuis la [0.16](VEILLE_016.md), le tireur lit la route à venir et le chargeur protège la soute. Ces tâches informent ou préparent une décision, elles ne remplacent pas celle du chef.

### Un monde qui se nomme et qui change
1. **Un lieu a un nom.** L'équipage dit « après le lavoir », pas « dans 400 mètres ». Le nom figure au bord de la route, à la radio et sur la carte.
2. **Le temps laisse une trace.** La pluie remplit les flaques, le sol sèche, une route dégagée le reste au retour.
3. **Le décor ne ment pas.** Une matière qui paraît glissante l'est. La brume ne cache ni une cible ni un obstacle sans annonce.
4. **Les effets forts se coupent.** Lueurs, secousses et lumière avancée ont chacune leur réglage.

### Rythme
Budget maximal **sans halte ni imprévu**, mesuré avec équipage IA et vérifié par `scripts/check-rhythm.mjs` :

| Format | Budget |
| --- | ---: |
| Opération courte, *La Traversée* | 150 s |
| Opération longue, *Longue Veille* | 270 s |
| Grande opération, Chaîne des Marches | 320 s |

Les temps calmes sont voulus : regarder, parler, écouter le moteur. Après un pic de tension, laisser au moins une minute de roulage. Ne jamais allonger une mission par une attente, une marche ralentie ou des vagues copiées. Le budget évite les vides et ne prouve pas l'intérêt d'un trajet. Seuls des essais avec des joueurs le peuvent.

## Interface
Aucun radar flottant, aucune barre de vie ou marqueur omniscient. Vitesse via tableau de bord; état via bruits, alarmes, inspections; cartographie via carte ou terminal; objectifs via briefing/radio; ressources via équipements physiques ou indicateurs intégrés. Prévoir réglages d'accessibilité, sous-titres radio et entraînement guidé.

## Personnage
Corps complet avec animations IK, posture, regards, mains, collision, transition siège/debout/écoutille/extérieur, fatigue et stress de gameplay non punitifs; personnalisation d'époque, équipements adaptés et petits objets personnels.

## Jeu solo
Compagnons IA pour tous les postes vacants, conversations contextuelles, exécution de consignes de jeu simples, intervention en cas d'incident, changement de poste sous conditions, profils persistants, comportements audités.

## Multijoueur
Équipage partagé, voix de proximité et interphone, attribution de rôle, passage de relais, reconnexion, remplacement IA, serveur autoritaire, réplication sélective des instruments et animations. Le nombre de joueurs par serveur est un objectif à mesurer, pas une promesse.

## Base explorable
Hangar, maintenance, salle de briefing, dortoir, centre radio, académie, terrain d'essai, musée, archives, armurerie/équipements de personnage. Menus diégétiques avec alternatives d'accessibilité.

## Carrière
Spécialisations conducteur, tireur, chargeur, chef de char et fonctions additionnelles, qualifications, instructeur, réputation d'équipage, distinctions et historique des véhicules. Aucun système pay-to-win.

## Personnalisation
Peintures, numéros, marquages, usure, équipements extérieurs, objets à bord, uniformes, détails personnalisés. Les options historiques doivent être compatibles avec le contexte choisi.

## Standards de qualité
Pas d'intérieur copié sans raison, pas de véhicule aux proportions approximatives cachées, pas de niveaux microscopiques, pas de poste décoratif, pas de système affiché comme réalisé sans preuve, pas d'assets finaux simplistes. Audit design/technique/performance à chaque jalon.

## Références ludiques (inspirations, pas des assets)
Steel Crew, Gunner HEAT PC!, War Thunder, IL-2 Tank Crew, Squad, Hell Let Loose, Arma Reforger, Alien Isolation.

## Statut
Document de design : les éléments décrits sont des **exigences et pistes**, non des implémentations déjà existantes. Les guides [0.13](ROUTE_013.md), [0.14](LUMIERE_014.md), [0.15](ROUTE_015.md) et [0.16](VEILLE_016.md) et le [README](../README.md) décrivent ce qui est jouable.

## Historique
- **v1.2** : tâche commune aux quatre postes en route, règles d'un monde nommé et changeant.
- **v1.1** : promesse, anti-objectifs, trois échelles de jeu, règles de décision, responsabilités en route et budgets de rythme.
- **v1.0** : vision, piliers et périmètre initiaux, conservés sans retrait.
