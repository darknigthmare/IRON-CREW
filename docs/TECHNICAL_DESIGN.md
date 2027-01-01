# Architecture technique AAA next-gen — objectifs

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
Nanite (maillages éligibles), Lumen, ombres virtuelles, matériaux PBR, texturing virtuel, éclairage indirect, nuages/brouillard volumétrique. Tests explicites des coûts GPU et limitations selon matériels; simplification possible pour intérieurs complexes.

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
