# IRON CREW · 20 propositions après l’audit des bots et des animations

Ces propositions décrivent la suite du travail. Le [bilan de la 0.9.1](AUDIT_091.md) recense séparément les corrections livrées. Chaque ligne indique comment juger le résultat en jeu, dans l’esprit de la [bible](GAME_BIBLE.md) et du [guide des postes](CREW_AND_INTERACTIONS.md).

## Priorité 1 · Débloquer l’équipage sans rompre la mission

| N° | Amélioration proposée | Essai décisif |
| --- | --- | --- |
| 1 | Le pilote demande une décision si le passage reste bloqué. | Immobiliser le deuxième Bélier dans une voie étroite. Après dix secondes, entendre une seule demande et pouvoir répondre « Attends » ou « Cherche un passage ». |
| 2 | Les deux pilotes négocient la priorité sur un pont. | Arriver face à face au pont de l’Écluse. Un seul véhicule s’engage, l’autre attend au dernier élargissement puis repart. |
| 3 | Le pilote contrôle les flancs et l’arrière avant une manœuvre. | Placer le guide sur la trajectoire du coin arrière. Le pilote interrompt le pivot et demande au guide de se décaler. |
| 4 | Un équipier à pied recalcule son chemin devant un obstacle mobile. | Déplacer un véhicule entre le tireur et Aurore. Le tireur attend ou contourne le nouvel obstacle et reprend son travail sans revenir au départ. |
| 5 | Le chef peut rappeler le tireur en cours d’inspection. | Rappeler Lina à mi-chemin puis pendant le serrage. Elle sécurise son outil, rentre par sa trappe et annonce ce qui reste à faire. |

## Priorité 2 · Rendre les décisions des bots lisibles de l’intérieur

| N° | Amélioration proposée | Essai décisif |
| --- | --- | --- |
| 6 | Les ordres urgents interrompent les messages de routine. | Donner un arrêt pendant une annonce de kilométrage. Le pilote accuse réception immédiatement et la radio abandonne le message périmé. |
| 7 | Le chef vérifie chaque poste avant le départ. | Démarrer avec le chargeur occupé et une trappe ouverte. Le chef nomme la cause de l’attente et recueille la réponse de chaque poste présent. |
| 8 | Le bot qui cède sa place résume son action en cours. | Reprendre le poste de Jules au milieu du chargement. Entendre où se trouve l’obus et poursuivre le même geste sans dupliquer la munition. |
| 9 | Les équipiers gardent la dernière observation utile avec son heure. | Masquer un fanion derrière une crête. Le chef distingue un repère vu à l’instant d’une position mémorisée et demande une nouvelle observation. |
| 10 | Le guide et le pilote confirment les gestes par le regard et la radio. | Cacher le guide derrière Aurore. Le pilote attend une nouvelle confirmation visible avant de reprendre, même si le dernier signal indiquait d’avancer. |

## Priorité 3 · Supprimer les gestes dans le vide

| N° | Amélioration proposée | Essai décisif |
| --- | --- | --- |
| 11 | Les doigts se referment sur la poignée avant que le verrou bouge. | Revoir une ouverture au ralenti, côté extérieur et côté intérieur. Le poignet reste aligné avec la poignée jusqu’au lâcher. |
| 12 | Les épaules et le casque évitent le bord de la trappe. | Tester les quatre tailles de personnage. De profil, vérifier que le casque s’incline avant le passage sous la lèvre métallique. |
| 13 | La même pose accompagne le passage des jambes sous le tableau de bord. | Suivre Malik depuis le toit jusqu’au siège. Les deux genoux passent sous les commandes et chaque pied rejoint sa pédale sans changement instantané de modèle. |
| 14 | Les passagers s’installent réellement sous la bâche d’Aurore. | Regarder par le hayon. Chaque évacué saisit la rampe, gagne un siège distinct et reste visible quand le camion démarre. |
| 15 | Le mécanicien appuie la clé sur la pièce à réparer. | Alterner entre moteur, chenille et capot. La main libre prend appui et l’autre entraîne l’outil autour du bon axe. |

## Priorité 4 · Préserver les appuis, même en coopération

| N° | Amélioration proposée | Essai décisif |
| --- | --- | --- |
| 16 | Adapter la durée de l’évacuation à la distance restante. | S’arrêter à plusieurs distances du fanion d’Iris. Les deux mécaniciens gardent une allure crédible et le départ attend le dernier arrivant. |
| 17 | Animer les pas chassés et la marche arrière sans retourner tout le corps. | Garder les yeux sur le chef tout en reculant puis en longeant la caisse. Comparer ce que voient les deux joueurs. |
| 18 | Déclencher les sons de semelle et les traces au même contact. | Passer du béton à la boue puis sur le métal. Une seule empreinte et un seul impact par appui, aucun pendant un pas bloqué. |
| 19 | Rattraper une coupure réseau au début de la foulée suivante. | Introduire 150 ms de latence et des pertes de paquets. Le pied en appui reste fixe, la jambe libre absorbe l’écart sans traverser la coque. |
| 20 | Ajouter une relecture des incidents dans le garage. | Après un blocage, revoir les quinze dernières secondes au quart de la vitesse, avec l’ordre reçu, le motif d’attente et les points d’appui en option. |

Pour la prochaine passe, commencer par **1, 4, 11, 13 et 16**. Ce sont les cas où un joueur risque le plus de confondre une attente prévue avec un blocage ou de voir un contact se rompre à courte distance.
