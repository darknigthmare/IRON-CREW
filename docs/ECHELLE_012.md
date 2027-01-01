# Échelle et embarquement du Bélier 04

Une unité de scène vaut un mètre. Les quatre profils sont fictifs. Le Bélier 04 A reprend les trois postes sans chargeur. Aucune de ces cotes ne valide l’intérieur d’un blindé historique.

## Taille debout

Mesure au départ de la montée, semelle au sol, sur les sommets transformés des bottes et du casque et sur l’axe des yeux. Les valeurs sont en millimètres. La taille de profil est donnée sans casque.

| Personnage | Profil | Yeux prévus | Yeux mesurés | Sommet du casque | Avec housse |
| --- | ---: | ---: | ---: | ---: | ---: |
| Malik Fall | 1 810 | 1 700 | 1 704 | 1 831 | 1 846 |
| Lina Tran | 1 640 | 1 530 | 1 533 | 1 660 | 1 675 |
| Jules Perrin | 1 750 | 1 640 | 1 639 | 1 768 | 1 783 |
| Éric Vallet | 1 730 | 1 620 | 1 622 | 1 749 | 1 765 |

Le mouvement de tête et la respiration sont actifs. La tête garde sa taille entre la marche et la position assise. Le patron de la combinaison, les membres, les gants et les bottes suivent la morphologie du personnage. Le siège, les genoux et les pieds s’alignent sur les appuis du poste. La console gauche du conducteur pivote et les commandes de tourelle coulissent pendant le passage.

## Contrôle à 60 images par seconde

Le relevé couvre 4 180 poses du Bélier 04 avec housse, de 0 à 17,4 secondes incluses. Aucun contact détecté pour les yeux, les lunettes, les écouteurs, le micro, le casque ou la housse. À l’image 637 du conducteur, la cuisse heurtait le socle de la commande. Le nouveau relevé ne détecte plus de contact à cette image.

| Poste | Plus grand chevauchement hors appuis reconnus | Image | Éléments |
| --- | ---: | ---: | --- |
| Conducteur | 58,7 mm | 383 | Tibia gauche et échelle du conducteur |
| Tireuse | 45,4 mm | 302 | Botte gauche et échelles de tourelle |
| Chargeur | 55,1 mm | 347 | Botte droite et échelles de tourelle |
| Chef | 58,2 mm | 445 | Botte gauche et échelles de tourelle |

La cheville se relève avant le passage d’un barreau. La semelle pivote près des couvercles. La tireuse et le chargeur prennent appui sur le dernier arceau. À enveloppes identiques, le nombre de contacts de bottes hors appuis reconnus passe de 1 260 à 456 sur le même parcours. Chaque paire botte et pièce est comptée une fois par image.

Le contrôle estime la profondeur entre enveloppes corporelles et triangles du véhicule. Les contacts d’appui reconnus apparaissent en vert. Des traversées restent possibles, en particulier aux bottes. Le contrôle ne mesure ni les plis de la tenue ni les maillons instanciés des chenilles.

## Gestes disponibles

- Pendant une remontée après sortie, **E** avant le toit inverse le parcours jusqu’au sol si la place est libre, en solo et en réseau. L’introduction reste automatique.
- La sangle suit deux renvois et oscille après le lâcher. Le gant saisit la poignée rigide.
- Au crépuscule et de nuit, le conducteur fixe la baladeuse au gilet avant le premier barreau. Il ne la transmet pas à un autre équipier.
- À la reprise de conduite, les doigts se desserrent puis se referment sans modifier le braquage. Un refus de relève conserve la prise.
- Chaque poste garde sa trappe. La cloison isole le conducteur. La culasse et les sièges contraignent la traversée du panier. Le trajet vers une autre trappe reste à construire et à vérifier.

## Reproduire et comparer

Dans le menu de pause, ouvrir l’examen image par image et activer **Housse**. **Comparer un relevé JSONL** ouvre un fichier local du même véhicule, à 60 images par seconde et de 20 Mo au maximum. Le comparateur signale les écarts de position supérieurs à 5 mm pour le casque et chaque botte dans le repère du char.

```sh
node --test tests/crew-scale.test.js
node scripts/check-contacts.mjs --fps 60 --cover --role driver --frame 637
node scripts/check-contacts.mjs --fps 60 --cover --json > /tmp/avant.jsonl
# Après une modification de la trajectoire, retrouver le premier écart de chaque poste.
node scripts/check-contacts.mjs --fps 60 --cover --compare /tmp/avant.jsonl
CHROMIUM=/usr/bin/chromium node scripts/check-boarding.cjs
```
