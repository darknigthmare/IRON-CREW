# Architecture technique AAA next-gen — objectifs

## État réel du prototype
Le jeu actuel est une application web. Les sections suivantes décrivent la cible à long terme.

| Domaine | Aujourd'hui | Preuve |
| --- | --- | --- |
| Rendu | Three.js et WebGL 2, trois niveaux de qualité, page autonome hors connexion | `npm run build`, `npm run portable` |
| Simulation | Module JavaScript déterministe, commun au solo et au serveur | `src/sim.js`, `npm test` |
| Réseau | Serveur Node autoritaire, 60 Hz simulés et 20 Hz transmis en différentiel | `tests/server.test.js` |
| Contenu | Géométrie et repères calculés sans tirage variable, modèles par Git LFS | `src/terrain.js`, `src/road-events.js` |
| Intégration continue | Tests, compilation, campagne IA et budgets de rythme à chaque demande de fusion | `.github/workflows/ci.yml` |
| Non mesuré | GPU physique, téléphone réel, latence Internet, charge de plusieurs salons | — |

Un passage à Unreal Engine 5 se décidera sur un banc comparatif. D'ici là, toute règle de jeu reste dans la simulation, sans dépendance au rendu, pour rester transposable et testable.

### Ajouter un système de jeu
1. État minimal en JSON dans la simulation, absent des modes non concernés.
2. Validation à la reprise et compatibilité avec les anciennes sauvegardes.
3. Commandes existantes de préférence, filtrées par poste côté serveur.
4. Comportement de l'équipage IA à chaque poste vacant.
5. Test écrit avant la règle, campagne IA rejouée, puis **capture regardée** : un contrôle d'état ne prouve pas qu'un objet est visible.

## Moteur
Option cible : Unreal Engine 5, à valider après benchmark. Contrats systèmes indépendants du moteur pour permettre un prototype alternatif si nécessaire.

## Principaux modules
CrewSystem : personnages, sièges, interactions, animations, vues.
VehicleSystem : locomotive physique, chenilles et suspensions, instruments, intérieurs, visualisation de dégâts.
InteractionSystem : composants interactifs, usages contextuels, événements répliqués.
WorldStreaming : partitions, provenance terrain, chargement, LOD.
MissionSystem : objectifs, scripts narratifs, environnement dynamique.
AISystem : postes vacants, personnages d'équipage, comportement environnemental.
AudioSystem : spatialisation, obstruction et radio.
Multiplayer : serveur autoritaire, prédiction contrôlée, réconciliation.
Persistence : état véhicule, équipages, campagnes, sauvegardes.
Accessibility : sous-titres, aides à la lecture des instruments, contrôles alternatifs.

## Rendu
**Jouable dans le prototype WebGL 2** : HDR, exposition, occlusion, rebond diffus et reflets en espace écran, faisceaux volumétriques, libération des textures éloignées. Mesures et limites dans le [guide 0.14](LUMIERE_014.md).

**Cible en cas de passage à Unreal** : Nanite (maillages éligibles), Lumen, ombres virtuelles, matériaux PBR, texturing virtuel, éclairage indirect, nuages/brouillard volumétrique. Tests explicites des coûts GPU et limitations selon matériels; simplification possible pour intérieurs complexes.

## Optimisations
Streaming asynchrone, World Partition, Large World Coordinates, HLOD, frustum/occlusion/backface culling, impostors, simulation LOD, batching/instancing, budgets d'animation, profiling CPU/GPU/mémoire, upscaling temporel. L'intérieur utilisé reste toujours prioritaire.

## Physique
Chaos ou modèle adapté, inertie, chenilles/suspensions stylisées crédibles, interactions terrain, boue, neige, eau, collisions, objets, dégâts et débris simulés. Séparer réalisme perceptuel et complexité mécanique excessive. Physique déterministe approximative ou synchronisation serveur pour éviter les divergences.

## Audio
MetaSounds ou équivalent, plusieurs couches moteur/suspension/habitacle/environnement, obstruction des parois, filtration écoutilles ouvertes/fermées, radiocommunications, spatialisation des avatars et priorités de mixage.

## Multijoueur
Serveur dédié autoritaire, séparation état simulé/visuel, réplication delta, intérêt réseau local, ownership par poste, correction des interactions, compteurs de latence et déconnexion/reconnexion. Ne jamais confondre nombre théorique de joueurs avec capacité mesurée.

## Validation
Functional tests des transitions de poste, sauvegarde et réplication; tests manuels du pilotage et de la communication; benchmarks sur profils matériels cibles; vérification distances, géométrie, assets, sources; tests soak multijoueur.

## Données et droits
Traçabilité des références, attribution/licences de données cartographiques, absence de composants ou plans confidentiels, placeholders identifiés, catalogue documentaire séparé des assets commerciaux. Références ouvertes autorisées dans la mesure de leurs licences.
