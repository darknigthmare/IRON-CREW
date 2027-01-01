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

## État

**Préproduction documentaire.** Aucune fonctionnalité jouable, asset 3D final, build ou serveur n'est prétendu exister dans ce dépôt à ce stade. Moteur préféré : Unreal Engine 5, à valider. Les variantes web peuvent être explorées séparément.

## Développement

Créer d'abord un vertical slice avec un véhicule à quatre postes, un garage, un terrain d'essai et une mission coopérative/solo. Développer de façon incrémentale en gardant les responsabilités de chaque rôle et la fidélité de la simulation.
