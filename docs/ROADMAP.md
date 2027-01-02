# Roadmap et critères de sortie

## Phase 0 — fondations
Bible, nomenclature, schéma de véhicule, matrices de rôles, standards d'assets, contrats réseau et règles de fidélité.
Livrable : revue des documents et backlog priorisé.

## Phase 1 — prototype d'équipage
Un char *de validation fictif*, intérieur praticable, quatre postes, interactions d'écoutilles, corps des avatars, instruments factices, poste conducteur.
Sortie : quatre rôles accessibles et animations synchronisées.

## Phase 2 — conduite et monde
Terrain d'essai, physique chenilles/suspension, caméras internes/externes cohérentes, sons spatialisés et effets de sol.
Sortie : déplacement fiable sur différentes surfaces et profil de performance.

## Phase 3 — vertical slice solo/coop
Garage explorable, briefing, une mission riche, quatre rôles en coop, IA remplaçante, reconnexion.
Sortie : mission complète de début à fin en solo et coopération avec journal de bugs.

## Phase 4 — systèmes immersifs
Météo, nuit, maintenance interactive, états du véhicule, événements, persistance, audio avancé.
Sortie : tests de continuité et d'incidents réussis.

## Phase 5 — bibliothèque véhicules
Architecture multi-configurations et un premier modèle historique documenté, plus variantes et véhicules spécialisés.
Sortie : audit de conformité des références par variante.

## Phase 6 — cartes vastes
Earth Centralisation selon compatibilité, streaming, PCG standardisé, destruction et simulation hors écran.
Sortie : benchmarks et critères de densité/longueur satisfaits.

## Phase 7 — multijoueur étendu
Pelotons, opérations PvP/PvE, synchronisation d'IA, persistance et serveur.
Sortie : tests de charge mesurés.

## Phase 8 — campagne et finition
Campagnes, carrière, replays, éditeur, accessibilité, VR exploratoire, optimisation.
Sortie : checklist de sortie commerciale.

## Où en est-on
| Phase | État | Ce qui manque pour la clore |
| --- | --- | --- |
| 1 · Équipage | Jouable | Essais de confort avec des joueurs |
| 2 · Conduite et monde | Jouable | Profil de performance sur GPU physique |
| 3 · Solo et coopération | Jouable | Journal de bugs issu de vraies parties |
| 4 · Systèmes immersifs | Partiel | Tâches de route du tireur et du chargeur hors des arbres couchés |
| 5 · Véhicules | Partiel | Audit de conformité par variante |
| 6 · Cartes vastes | Partiel | Densité mesurée, intérêt à valider avec des joueurs |
| 7 · Multijoueur étendu | Partiel | Latence Internet et charge de plusieurs salons |
| 8 · Finition | Partiel | Accessibilité auditée, VR non commencée |

« Jouable » ne signifie pas « terminé » au sens de la définition ci-dessous. Prochaine étape proposée : faire jouer *La Traversée* à cinq équipages avant d'ajouter du contenu.

## Principaux risques
- Intérieurs historiquement mal documentés → confidence levels, ne pas inventer.
- Trop de chars trop tôt → prioriser la profondeur d'un seul.
- Réplication de nombreux objets manipulables → intérêt réseau, agrégation, autorité serveur.
- Coût visuel et physique → budgets mesurés, LOD de simulation.
- Cartes gigantesques peu engageantes → budgets de rythme contrôlés par `scripts/check-rhythm.mjs`, puis essais avec des joueurs.

## Définition de « terminé »
Implémentation vérifiable, documentation, tests, preuves de performance et capture in-game. Une liste d'idées ou un placeholder ne suffit jamais.
