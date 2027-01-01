# Intégrations centralisées

Les skills restent dans leurs dépôts sources. Ne pas copier des snapshots sans raison; préférer un consommateur outillé qui récupère un commit/tag épinglé, avec revue de sécurité/licence.

Dépôts candidats : FidelityFollowers, LevelDesignMaster, Earth Centralisation, GameFactory-3A, img2threejs et agent-sprite-forge. Tous n'ont pas forcément un usage dans le runtime Unreal; s'en servir uniquement selon les tâches de production.

La liste est une spécification de dépendances potentielles, non une preuve d'installation.

## Révisions consultées pour les équipiers 0.5

- [NextGen Contextual Tech](https://github.com/darknigthmare/Skills-NextGenContextualTech/tree/a3d02bd331637ce381d37bbee59404560ca46e3a/nextgen-contextual-tech) à la révision validée sur la branche principale. La revue a porté sur les profils de rendu, le coût des ressources et le protocole de comparaison des scènes.
- [Fidelity Followers](https://github.com/darknigthmare/Skills-FidelityFollowers/tree/dab2eab42e1611a0aaac1d1614e5de4688501c33) via le relais existant. Accès restreint. Seule la référence est conservée.
- [Techniques des autres projets](../docs/TECHNIQUES_RENDU.md) avec sources publiques épinglées et périmètre des adaptations.

Ces guides n’ajoutent aucune dépendance au jeu. Les tests de maillage, de pose et de réplication sont locaux. Les scripts de l’atelier sont documentés dans [Équipage](../docs/EQUIPAGE.md).

## Révisions consultées pour les cartes 0.6

- [Level Design Master](https://github.com/darknigthmare/Skills-LevelDesignMaster/tree/027a64122f07f68fec7fc7a672990c8b4e0202de/.agents/skills/level-design-master) pour les distances, le freinage, les embranchements, les repères et le contrôle des variantes.
- [NextGen Contextual Tech](https://github.com/darknigthmare/Skills-NextGenContextualTech/tree/a3d02bd331637ce381d37bbee59404560ca46e3a/nextgen-contextual-tech) pour les profils Web, mobile, multijoueur, monde ouvert et vue subjective. Le [bilan](../docs/SECTEURS.md) précise les techniques retenues, les vérifications et leurs limites.

Les références sont des outils de production. Le jeu reste autonome et ne contacte aucun dépôt de skill.

## Secteurs de 64 km² · 0.7

Les révisions de [Level Design Master](https://github.com/darknigthmare/Skills-LevelDesignMaster/tree/027a64122f07f68fec7fc7a672990c8b4e0202de/.agents/skills/level-design-master) et de [NextGen Contextual Tech](https://github.com/darknigthmare/Skills-NextGenContextualTech/tree/a3d02bd331637ce381d37bbee59404560ca46e3a/nextgen-contextual-tech) ont été revérifiées pour la passe sur les grandes distances. Le [bilan de la 0.7](../docs/GRANDS_SECTEURS.md) documente la durée des trajets, les choix d’itinéraire, la visibilité, les cellules de végétation et le profil WebGL.
