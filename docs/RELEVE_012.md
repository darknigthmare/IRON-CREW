# Desserte et accompagnement au refuge · 0.12

Les exercices 13 et 14 de la [liste 0.11](PRIORITES_011.md) prolongent deux séquences existantes.

## Charger Aurore dans l’atelier

1. Rejoindre à pied la desserte jaune, à droite du Bélier. Avec **R**, libérer la butée à la poignée puis demander à Lina de retenir la charge. Laisser de la place à Lina, côté poignée.
2. Appuyer sur **R** près de chaque pédale rouge, face à la porte du hangar. Après le second blocage, attendre le retrait de Lina. Le pupitre du palan est jaune et porte la mention **PALAN**.
3. Utiliser **R** au pupitre pour lancer le cycle. Accrochage, levée, centrage, déplacement vers le camion, descente et retrait du crochet durent neuf secondes. Une présence dans l’allée suspend la charge. Sortir de l’allée pour reprendre. Le témoin rouge signale le verrouillage ou l’arrêt du palan, le jaune son déplacement.
4. Après dépose, faire le tour d’Aurore. Utiliser **R** près de chacun des deux tendeurs jaunes. Chaque verrou passe au vert avec sa sangle. Le second contrôle termine l’exercice. **R** au pupitre permet de repartir du début.

La sauvegarde locale est propre à chaque Bélier. Elle conserve le déplacement, les freins, la phase de manutention et chaque sangle. Les anciennes sauvegardes de desserte restent lisibles. Le plateau reste stationné dans le hangar. L’exercice se termine après la vérification de l’arrimage sans lancer un convoi.

## Marcher avec Iris ou Atlas

Dans **Relève après la crue** en solo, à la halte d’évacuation, ouvrir la carte et choisir **accompagner à pied** pour le binôme disponible. L’autre option laisse les secouristes assurer la suite. La priorité de la rotation précédente est respectée.

1. Attendre la montée, l’installation des deux voyageurs et le stationnement d’Aurore. Les voyageurs quittent leur banc après le freinage. Une annonce radio confirme que la manœuvre est terminée.
2. Descendre du Bélier avec **E**. Aller à pied au camion. Actionner le verrou jaune à l’arrière droit avec **R** en restant sur le côté. Le hayon pivote puis la rampe s’allonge. Garder la pente libre.
3. Au pied de la rampe, attendre les voyageurs puis presser **R** pour leur proposer de l’aide. Ils se soutiennent par l’avant-bras. Rester à moins de 3,15 m du binôme. Ils marchent à 0,84 m/s, attendent si on s’éloigne et repartent quand on revient.
4. La porte du refuge coulisse à leur approche. Les laisser passer le seuil. Revenir au Bélier et remonter pour libérer le départ. On peut aussi confier la suite de l’accompagnement au chauffeur par la carte.

La prise de l’avant-bras relie les personnages du binôme. Le joueur les accompagne par sa présence, sans animation de sa propre main. L’ouverture du hayon, la descente, la marche et la porte sont pilotées par l’état de mission. La vérification des sauvegardes contrôle la cohérence de la phase et de la distance.

## Contrôles automatisés

```sh
node --test tests/relief-arrival.test.js tests/relief-flood.test.js tests/intervention-actors.test.js
```
