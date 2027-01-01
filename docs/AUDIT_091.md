# IRON CREW 0.9.1 · Audit des bots et des animations

[Essayer la version en ligne](https://iron-crew-tau.vercel.app/) · [Voir les 20 propositions de suivi](PRIORITES_091.md)

## Ce qui a changé

| Scène | Défaut reproduit en 0.9.0 | Comportement en 0.9.1 |
| --- | --- | --- |
| Départ du garage | Les pieds glissaient au démarrage et revenaient brusquement à la verticale devant le char. | Cinq pas couvrent les 2,15 m d’approche. La semelle en appui reste fixe dans le hangar. Les sons suivent les contacts. |
| Montée sur le Bélier | Le tissu était décalé d’environ 6 cm au bas de la jambe. La tige de la botte restait verticale en flexion. Le pied du bas pouvait quitter le barreau. | La tige suit le tibia et le bassin descend pour garder l’appui. Les mains visent les prises successives. Les deux dernières foulées placent les bottes de part et d’autre de l’ouverture. |
| À bord | Le regard revenait brusquement au centre à chaque changement de tâche. | Les nouvelles consignes partent des angles atteints. La relecture conserve ces transitions. |
| Peloton | Le conducteur IA continuait de pousser contre le second blindé à l’arrêt. | Le conducteur ralentit, attend en annonçant l’obstacle et repart quand le passage est libre. Cela vaut aussi pour un équipier à pied du deuxième char. |
| Exercice de tir | Les bots pouvaient finir la série pendant la visite à pied. Après une relève, le chargeur pouvait ne recevoir aucune demande de munition. | Les automatismes de désignation et de tir attendent le retour à bord. Le tireur relance le chargeur. Si la vue est obstruée, la consigne indique qui peut recentrer le char. |
| Secours Aurore | Le tireur apparaissait à l’extérieur et pouvait traverser la coque en allant au camion. | Après alignement de la tourelle, il franchit sa propre trappe, descend les marches, contourne le char, travaille au capot et rentre par le même accès. Le poste reste réservé pendant son absence. |
| Évacuation | Le second passager pouvait rester visible derrière le camion. Une position d’attente d’Iris tombait sur son trajet. | Iris et Atlas ont des points d’attente séparés. Les deux passagers désignés montent en file sur trois marches avant la manœuvre. |
| Convoi classique | Les mécaniciens d’Iris marchaient sur place en attendant leur tour. Une partie des lunettes et du gilet suivait le mouvement de la jambe. | Les genoux se plient, les appuis suivent le terrain et le transfert utilise la même horloge en réseau et en relecture. |
| Coopération | Les pieds bougeaient dans le mauvais axe. Un joueur déconnecté à pied pouvait aussi avoir un bot à son poste. L’outil persistait après réparation. | Le corps suit le mouvement accepté, le regard reste indépendant et la cadence varie avec l’allure. Le poste réservé ne travaille plus en double, le comptage du duel reste correct et la clé est rangée dès la fin des travaux. |

![Comparaison en jeu pendant la montée du conducteur](images/appuis-091.jpg)

## Trois essais à refaire en jeu

1. **Garage**. Dans Jouer en solo, activer l’embarquement animé puis lancer le Bélier 04. Observer les pieds de Malik entre la troisième et la sixième seconde. Refaire la scène avec le 04 A, à trois équipiers.
2. **Secours Aurore**. Choisir le chef, donner le départ avec **O**, puis envoyer le tireur depuis **M** au premier arrêt. Ouvrir la trappe du chef avec **F**. La refermer pendant le trajet interrompt la progression. La rouvrir permet de reprendre. Le véhicule attend le retour du tireur.
3. **Peloton**. Immobiliser le deuxième char dans la voie du premier, piloté par l’IA. Après l’annonce d’attente, dégager la voie. Descendre à pied une fois à l’arrêt et vérifier la reprise de son poste après une coupure brève.

## Vérifications reproductibles

- `npm test` couvre les cas ci-dessus. Les tests de mouvement échantillonnent les poses des quatre équipiers à 60 Hz. Les parcours du tireur couvrent 72 configurations du blindé. Les deux exercices complets de secours sont détaillés dans [Secours Aurore](INTERVENTIONS.md).
- `node scripts/check-boarding.cjs` charge le GLB livré dans Chromium. Sur neuf poses du conducteur, le rayon maximal mesuré sur 1 476 échantillons de sommets en bas du pantalon était de 46,1 mm pour une limite de 69 mm. Ce contrôle concerne le raccord de la cheville, pas toutes les collisions du personnage.
- `node scripts/check-interventions.cjs` passe par les commandes du jeu dans le navigateur. `node scripts/check-crew.mjs` rejoue les parcours avec les bots. Les tests navigateur nécessitent Playwright et Chromium. La variable `CHROMIUM` permet d’indiquer le chemin de l’exécutable.

## Limites observables

L’embarquement utilise des trajectoires réglées pour les deux Bélier. Des contacts imparfaits restent possibles aux doigts, au casque et pendant la transition vers la pose assise. En mission, l’entrée et la sortie du joueur restent rapides. L’inspecteur IA dispose de sa propre animation. Les évacués cessent d’être affichés une fois sous la bâche. La durée du transfert des mécaniciens d’Iris reste fixe et leur vitesse dépend donc du point d’arrêt. Les mesures sur le rendu logiciel du cloud ne permettent pas de prédire la fluidité sur une carte graphique de joueur.
