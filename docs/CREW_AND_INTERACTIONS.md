# Équipage, postes et interactions

## Règle structurante
Chaque rôle correspond à une place physique identifiable, une vue subjective, un ensemble d'instruments et des tâches de gameplay. Les plans internes sont spécifiques à chaque version de véhicule et validés contre des sources publiques. Aucune procédure militaire réelle détaillée n'est nécessaire : les interactions tactiques et balistiques sont abstraites et équilibrées pour le jeu.

## Conducteur
- Vue intérieure limitée; instruments diégétiques, leviers ou commandes adaptés au véhicule.
- Démarrage et arrêt simplifiés, déplacement, franchissement, stationnement et navigation.
- Ressenti de la masse, vibrations, visibilité, conditions du terrain et état du véhicule.
- Échanges vocaux avec le chef de char, notamment lorsque la vue extérieure est limitée.

## Tireur
- Siège, organes de visée virtuels, commandes de tourelle et retour sonore/visuel.
- Interaction de visée et de tir simulée à des fins ludiques, avec délai, animation et effets; modèle de combat configurable sans reproduire les performances classifiées ou des procédures opérationnelles.
- Coopération explicite avec chargeur et chef de char.

## Chargeur
- Prise, transport et rangement physiques de munitions *virtuelles*.
- Animations IK, collisions simplifiées, variantes de munitions et état d'inventaire.
- Éviter les schémas de manipulation réelle à valeur instructive; conception orientée animation et défi coopératif.
- Poste absent sur les véhicules avec système automatique; mécanique correspondante intégrée au véhicule.

## Chef de char
- Observation, carte, jumelles, communication interphone/radio et gestion de la mission.
- Ouverture/fermeture d'écoutille, passage tête sortie/tête rentrée, reconnaissance visuelle, désignation d'éléments par communication humaine.
- Vulnérabilité et conditions environnementales représentées comme paramètres de jeu.

## Opérateur radio et postes complémentaires
- Postes séparés sur certains modèles; postes combinés sur d'autres.
- Réception des messages, canal d'équipage, canal inter-véhicules, radio à portée simulée.
- Équipage de certains véhicules blindés peut inclure opérateurs spécialisés ou fantassins transportés.

## États partagés
- Statut d'occupation de siège, accès à l'écoutille, animation synchronisée, équipements embarqués, inventaire simulé, état des systèmes, collisions et dommages abstraits.
- Sortie du véhicule, circulation autour du blindé, inspection, petits objets manipulables.
- Événements et transitions autoritaires en multijoueur.

## IA équipage
- Machine à états : repos/observation/tâche/déplacement/interruption/incident.
- Commandes haut niveau (suivre l'objectif, observer secteur, attendre, rejoindre poste) limitées au jeu.
- Priorités contextuelles : sécurité de circulation, occupation des postes, coopération, possibilité d'interrompre une tâche.
- Dialogue optionnel et sous-titres, personnalité/voix différenciées, paramètres d'accessibilité.
- Transfert IA↔humain transparent au moyen d'une file de commandes réconciliée.

## Critères d'acceptation du prototype
- Quatre avatars indépendants occupent leurs postes dans un char fictif de validation.
- Conducteur et chef de char voient des angles réellement différents.
- Un joueur ouvre une écoutille, la même animation/position apparaît dehors.
- Le tireur reçoit l'état de sa simulation d'instrument; le chargeur manipule des objets factices répliqués.
- Déconnexion d'un rôle : remplacement IA sans perte de contrôle des autres.
- Solo : mission réalisable depuis n'importe quel poste avec IA.

## Dégager un arbre à quatre
Le chef arrête et désigne, le chargeur prépare l'explosif, le tireur ouvre la route, le conducteur la franchit. Chaque poste vacant est tenu par l'IA. Règles dans le [guide 0.15](ROUTE_015.md).

## Veille et arrimage
En route, le tireur relève les fanions à l'optique et le chargeur arrime les obus avant les ornières. Règles dans le [guide 0.16](VEILLE_016.md).
