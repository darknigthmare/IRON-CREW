# Route vivante · IRON CREW 0.15

Un arbre couché occupe maintenant les quatre postes. Le sol se détrempe, la brume se pose dans les creux, l'orage gronde et des lieux portent un nom. Les arbres concernent *La Traversée* et *Longue Veille*. Les lieux-dits et la météo valent pour toutes les opérations des grands secteurs.

![Arbre en travers de la route, puis dégagé par un obus explosif](images/arbre-015.jpg)

## L'arbre couché

| Poste | Ce qu'il fait |
| --- | --- |
| **Chef** | Arrête le char avec **O** entre 30 et 125 m, puis désigne le tronc avec **Espace**. Il peut aussi le faire pousser avec **L** |
| **Chargeur** | Prépare un explosif. Un obus déjà en culasse retourne dans la soute s'il faut changer de type |
| **Tireur** | Vise le milieu du tronc et tire |
| **Conducteur** | Tient le char immobile, puis passe la brèche |

| Choix | Conséquence |
| --- | --- |
| Un explosif, ou deux perforants | Route ouverte, chenilles intactes, obus dépensés |
| Pousser sous 25 km/h | Les chenilles perdent 4 points |
| Percuter plus vite | Les chenilles perdent 14 points |

- **Équipage IA.** Il tire s'il lui reste au moins deux obus au-delà des disques à valider, sinon il pousse. Un tireur humain silencieux ne bloque pas la mission : après 45 secondes, le chef IA renonce au tir.
- **Retour.** Un arbre dégagé à l'aller ne barre plus la route. La carte l'affiche tant qu'il est couché.
- **Nombre.** Deux dans le Val d'Orne, deux dans les Cimes, un dans le Delta et sept dans la Chaîne des Marches.

## L'équipage IA entretient son char

- Il s'arrête à une réserve dès qu'il n'aurait plus assez d'obus pour dégager un arbre.
- Il révise sur place un organe tombé sous 86 %, au lieu de seulement le ménager.
- Sur la Chaîne des Marches, le ravitaillement regarnit les réserves avant le retour. Ailleurs, une réserve reste vide une fois prise.

## Lieux-dits

Cinquante lieux bordent les routes : lavoirs, meules, éoliennes de pompage, calvaires, fours à chaux, abribus, coupes de bois, ruines et barques. Chacun a son panneau, sa clairière et sa collision. L'équipier IA les annonce : « Lavoir des Saules, à droite. » La carte de proximité les nomme, sans marqueur à l'écran.

![Lavoir, coupe de bois, barque et ruine au bord des routes](images/lieux-015.jpg)

## Météo et sol

- **Sol.** La pluie remplit les flaques pendant une demi-heure. Le sol sèche ensuite. Hors de la route, l'adhérence descend de 0,75 à 0,64. Sur la route, elle descend de 0,91 à 0,87, soit la valeur fixe de la 0.14. Les Cimes gardent leurs valeurs de neige.
- **Brume.** Au crépuscule, la nuit et sous la pluie, une nappe remplit les creux. Elle s'efface près des haltes et s'allège près des arbres.
- **Orage.** Chaque lueur est une onde unique, à sept secondes au moins de la suivante. Le tonnerre arrive avec le retard du son, 340 m/s. L'option **Lueurs d'orage** les coupe. Elle est désactivée d'office si le système demande moins d'animations.

![Le même creux au crépuscule, sans puis avec la nappe de brume](images/brume-015.jpg)

![La même route de nuit, avant puis pendant un éclair](images/orage-015.jpg)

Brume, sol et orage fonctionnent dans les trois profils graphiques. Seul le sol change la conduite.

## Mesures

Plus longue durée **sans halte ni imprévu**, équipage IA et précipitations, même script qu'en 0.13 (`scripts/check-rhythm.mjs`).

| Secteur | Mission | 0.13, route principale / voies secondaires | 0.15 |
| --- | --- | ---: | ---: |
| Val d'Orne | La Traversée | 116 s / 134 s au plus | 73 s / 90 s |
| Cimes de Sagne | La Traversée | 113 s / 134 s au plus | 75 s / 100 s |
| Delta des Forges | La Traversée | 121 s / 134 s au plus | 77 s / 107 s |
| Val d'Orne | Longue Veille | 189 s / 249 s au plus | 189 s / 211 s |
| Cimes de Sagne | Longue Veille | 184 s / 249 s au plus | 184 s / 200 s |
| Delta des Forges | Longue Veille | 196 s / 249 s au plus | 196 s / 249 s |
| Chaîne des Marches | Longue Veille | 224 s / 293 s | 212 s / 253 s |

*Longue Veille* ne gagne rien sur la route principale des trois secteurs : son plus long vide se situe au retour, quand les arbres sont déjà ouverts. La Chaîne dure 95,4 min au lieu de 103,5, parce que l'équipage IA révise ses chenilles.

Ces valeurs sont **simulées**.

## Limites

- Aucun joueur n'a encore essayé l'arbre à quatre. L'intérêt du choix et sa répétition dans la Chaîne restent à éprouver.
- Aucun GPU physique n'a mesuré le coût de la brume ni des nouveaux décors. Les contrôles utilisent un rendu logiciel.
- Le tonnerre est synthétisé. Il n'a pas été jugé à l'oreille.
- L'arbre se traverse : il use le char mais ne le bloque pas. Les deux moitiés n'ont pas de collision.
- Les Cimes n'ont ni flaque ni orage.
- Le tireur et le chargeur n'ont de tâche de route que devant un arbre. La [0.16](VEILLE_016.md) leur en ajoute.

## Technique

`src/road-events.js` place les arbres au milieu des plus longs intervalles, avec une ligne de tir dégagée dans les deux sens. `src/places.js` choisit les lieux-dits, `src/world-places.js` les construit. `src/ground-mist.js` intègre la densité de la nappe entre l'œil et la surface. `src/sky-cycle.js` calcule l'eau du sol et les éclairs à partir de l'horloge de la partie : tous les joueurs voient la même lueur, sans trafic réseau.

```sh
node --test tests/road-tree.test.js tests/living-world.test.js
node scripts/check-rhythm.mjs
MAP_ID=orne QUALITY=2 IRON_SHOTS=build/monde node scripts/check-world.cjs
IRON_SHOTS=build/route node scripts/check-road.cjs
```

La démarche suit Level Design Master à la révision `67b2fb7` et NextGen Contextual Tech à la révision `29c1fd2`.
