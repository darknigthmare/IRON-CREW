# Mondes, cartes et missions

## Biomes
Normandie bocagère, Ardennes enneigées, plaines d'Europe centrale, désert nord-africain, montagnes alpines, régions industrielles, tropiques humides, toundra arctique et zones urbaines. Mélanges météo/heure/saisons cohérents, visibilité variable, routes et infrastructures crédibles.

## Formats envisagés (à mesurer)
- Académie : 4 km², séance libre.
- Escarmouche : 16 km², 20–40 min.
- Opération : 64 km², 45–90 min.
- Grande opération : 256 km², 1–3 h.
- Théâtre persistant : 1 024 km² et plus, plusieurs sessions.
Ces surfaces et durées sont des hypothèses de design et doivent être testées pour éviter le vide comme la surdensité.

## Types de mission
Déplacement de convoi, reconnaissance, aide à une équipe isolée, évacuation/assistance, récupération de blindés, traversée difficile, défense de point, patrouille, objectifs narratifs à événements dynamiques, entraînement mécanique, missions historiques sourcées. Le joueur doit prendre des décisions d'équipage intéressantes; éviter les tâches FedEx triviales sans justification.

## Narration et variété
Éléments cinématiques diégétiques, radio, briefings, incidents imprévus, effets persistants, missions multistades, choix de l'équipage et conséquences fictionnelles. Pas de génération aveugle d'objectifs incohérents.

## Earth Centralisation
Socle potentiel : https://github.com/darknigthmare/earth-centralisations .
Découplage entre données géographiques géoréférencées, couche historique reconstruite, génération procédurale de population/décor et direction artistique. Les données modernes ne constituent pas une preuve d'état historique.

## Construction du terrain
Streaming par cellules, terrain haute résolution à proximité, végétation instanciée, HLOD à distance, collision variable suivant zone, ornières/décalcomanies et déformation locale avec budgets mémoire. Une cellule n'est pas chargée uniquement selon la distance : utiliser visibilité, vitesse, trajectoire et activités réseau.

## Procédural standardisé
Assemblage de bâtiments, routes, fermes, ponts et infrastructures à partir de bibliothèques régionales et par époque; logique topologique plutôt qu'aléatoire; validation de l'accessibilité et des chemins d'IA; éléments persistants et reproductibles par seed/version.
