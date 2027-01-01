# IRON CREW — Instructions Codex / Claude Code et autres agents

Lire docs/GAME_BIBLE.md, docs/CREW_AND_INTERACTIONS.md, docs/TECHNICAL_DESIGN.md et docs/ROADMAP.md avant toute nouvelle fonctionnalité.

## Principes
- À chaque bilan d’évolution du jeu, proposer vingt améliorations concrètes liées à la bible et les distinguer des fonctionnalités déjà jouables.
- Réaliser du gameplay tangible, ne jamais présenter une proposition comme un système jouable.
- Garder FPS incarné, équipages à postes propres à chaque véhicule, pas de HUD artificiel hors aides optionnelles.
- Ne pas comprimer les cartes/niveaux en micro-espaces; respecter les espaces, densités et durées cibles documentées.
- Prioriser dimensions documentées, intérieur/extérieur cohérents, provenance et licence des assets.
- Préserver l'existant; isoler les changements, tester, ouvrir PR.
- Mener tests de gameplay, rendu, animations, réplication, budget mémoire et profiling.
- À chaque ajout de skill partagé, utiliser références GitHub versionnées, ne pas copier aveuglément son contenu dans le dépôt.

## Bibliothèques et skills externes à considérer
- https://github.com/darknigthmare/Skills-FidelityFollowers
- https://github.com/darknigthmare/Skills-LevelDesignMaster
- https://github.com/darknigthmare/earth-centralisations
- https://github.com/OpenDCAI/GameFactory-3A
- https://github.com/img2threejs/img2threejs
- https://github.com/0x0funky/agent-sprite-forge

Examiner les licences/README et l'applicabilité réelle avant intégration. Les systèmes Next-Gen et Quest/StoryMakers peuvent être reliés ensuite par manifeste versionné lorsqu'une URL de dépôt vérifiée est disponible.

## Priorité immédiate
Prototype à quatre postes, cockpit intégral, terrain d'essai, mission solo/coop et relais IA. Pas d'annonce de résultat sans build et test.
