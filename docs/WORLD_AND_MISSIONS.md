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

## Composer une liaison
1. Mesurer la route en mètres parcourus, pas à vol d'oiseau. À 8 m/s, 1 300 m représentent environ 2 min 40.
2. Placer un imprévu au moins tous les 1 700 m de route principale, hors de l'académie.
3. Garder 250 m libres autour des haltes, des champs de tir et des autres événements.
4. Alterner une lecture du sol, une ressource et un état mécanique. Ne pas répéter deux fois la même situation de suite.
5. Attacher l'événement à un lieu visible sur les deux voies, réutilisable au retour.
6. Placer une ressource là où elle manque. Une réserve juste avant un atelier ne sert à rien.
7. Mesurer la branche la plus longue et la fin la plus rapide, puis faire jouer le trajet.

L'application de ces règles et les mesures sont dans le [guide 0.13](ROUTE_013.md).

## Narration et variété
Éléments cinématiques diégétiques, radio, briefings, incidents imprévus, effets persistants, missions multistades, choix de l'équipage et conséquences fictionnelles. Pas de génération aveugle d'objectifs incohérents.

## Earth Centralisation
Socle potentiel : https://github.com/darknigthmare/earth-centralisations .
Découplage entre données géographiques géoréférencées, couche historique reconstruite, génération procédurale de population/décor et direction artistique. Les données modernes ne constituent pas une preuve d'état historique.

## Construction du terrain
Streaming par cellules, terrain haute résolution à proximité, végétation instanciée, HLOD à distance, collision variable suivant zone, ornières/décalcomanies et déformation locale avec budgets mémoire. Une cellule n'est pas chargée uniquement selon la distance : utiliser visibilité, vitesse, trajectoire et activités réseau.

## Procédural standardisé
Assemblage de bâtiments, routes, fermes, ponts et infrastructures à partir de bibliothèques régionales et par époque; logique topologique plutôt qu'aléatoire; validation de l'accessibilité et des chemins d'IA; éléments persistants et reproductibles par seed/version.

## Lieux-dits et obstacles
Depuis la 0.15, chaque secteur comporte de neuf à vingt et un lieux-dits nommés et d'un à sept arbres couchés. Un lieu-dit reste à l'écart de la chaussée, de l'eau et des haltes. Un arbre se place au milieu d'un long intervalle, avec une ligne de tir dégagée dans les deux sens. Détails dans le [guide 0.15](ROUTE_015.md).

Depuis la 0.16, un ou deux troupeaux occupent au retour les intervalles vidés de leurs arbres, avec un pré dégagé de chaque côté. Les fanions de veille restent à 190 m au moins de tout imprévu. Détails dans le [guide 0.16](VEILLE_016.md).
