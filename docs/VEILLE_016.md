# À chacun sa tâche · IRON CREW 0.16

Le tireur et le chargeur ont maintenant une tâche propre pendant la route, et le retour de *Longue Veille* réserve une situation nouvelle. Aucune touche n'a été ajoutée. Ces règles valent pour *La Traversée* et *Longue Veille*, le troupeau seulement pour *Longue Veille*.

![Troupeau arrêté sur la route, dans les Cimes et dans le Val d'Orne](images/troupeau-016.jpg)

## À bord

| Poste | Situation | Geste | Effet |
| --- | --- | --- | --- |
| **Tireur** | Fanion de veille, à une trentaine de mètres de la route | Le garder au centre de l'optique pendant 1,2 s, en roulant | **Vert** : rien avant la halte. **Orange** : il annonce l'imprévu et sa distance, et le lieu s'ajoute à la carte |
| **Chargeur** | Ornières annoncées | **Espace**, mains libres, pour arrimer les obus | Sans arrimage, un passage en force double le temps de chargement |
| **Chargeur** | Soute en désordre | **Espace** à l'arrêt, mains libres | La cadence redevient normale |
| **Chef et conducteur** | Troupeau sur la route, au retour | **O** pour s'arrêter neuf secondes, ou contournement par le pré | Foncer disperse le troupeau et compte comme un imprévu mal géré |

- **Le choix du chef change.** Devant des ornières, il peut ralentir, ou passer vite si le chargeur confirme l'arrimage. Les chenilles souffrent dans les deux cas d'un passage en force.
- **Le troupeau se remarque à l'aller.** Il broute alors dans le pré de l'ouest. Les moutons s'écartent toujours, aucun contact n'est possible avec le char.
- **Équipage IA.** Il relève les fanions en roulant, arrime et range la soute, et laisse passer le troupeau. Sur le 04 A, l'automate maintient les obus.
- **Bilan.** Le débriefing compte les fanions relevés.

![Le même fanion, orange puis vert](images/fanion-016.jpg)

## Autour de la route

- Les roues des éoliennes tournent, plus vite sous la pluie.
- Des oiseaux s'envolent des meules, des ruines et des calvaires au passage du char, sauf la nuit et sous la pluie.

## Mesures

Plus longue durée **sans halte ni imprévu** dans *Longue Veille*, équipage IA et précipitations, même script qu'en 0.15. Les fanions ne sont **pas** comptés : ils occupent le tireur, mais ne demandent pas de décision à l'équipage.

| Secteur | 0.15, route principale / voies secondaires | 0.16 | Durée, route principale |
| --- | ---: | ---: | ---: |
| Val d'Orne | 189 s / 211 s | 159 s / 178 s | 46,2 → 46,7 min |
| Cimes de Sagne | 184 s / 200 s | 163 s / 184 s | 47,6 → 48,0 min |
| Delta des Forges | 196 s / 249 s | 175 s / 198 s | 45,8 → 46,0 min |
| Chaîne des Marches | 212 s / 253 s | 212 s / 253 s | 95,4 → 95,8 min |

*La Traversée* ne change pas. Dans la Chaîne, le plus long vide se trouve dans un intervalle sans troupeau.

Ces valeurs sont **simulées**.

## Limites

- Aucun joueur n'a essayé ces tâches. La difficulté de la visée en roulant, à la souris comme à la manette, reste à régler.
- Disperser le troupeau ne coûte que le bilan. Aucune conséquence ne suit dans la mission.
- Aucun GPU physique n'a mesuré le coût des animaux.
- Les moutons et les oiseaux n'ont pas de son.
- Entre deux fanions, le chargeur n'a de tâche qu'aux ornières et aux arbres.

## Technique

`src/watch-posts.js` place les fanions, avec une ligne de vue vérifiée depuis les deux voies. Le troupeau est un repère de `src/road-events.js`, ajouté après les autres : une sauvegarde 0.15 reste lisible. `src/world-life.js` dessine les animaux, les roues et les fanions. Le troupeau suit l'état partagé, tous les joueurs le voient donc traverser ensemble.

```sh
node --test tests/road-watch.test.js
node scripts/check-rhythm.mjs
MAP_ID=orne QUALITY=2 IRON_SHOTS=build/monde node scripts/check-world.cjs
```

La démarche suit Level Design Master à la révision `67b2fb7` et NextGen Contextual Tech à la révision `29c1fd2`.
