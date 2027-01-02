# Imprévus de route · IRON CREW 0.13

*La Traversée* et *Longue Veille* demandent maintenant des décisions entre les haltes. Trois situations reviennent sur des lieux fixes de chaque carte, à l’aller comme au retour. Elles utilisent les commandes déjà connues.

![Panneau d’annonce des ornières, 120 m avant la zone](images/ornieres-013.jpg)

## À bord

| Situation | Ce que l’équipage perçoit | Choix | Conséquence |
| --- | --- | --- | --- |
| **Ornières** | Panneau jaune à 120 m, cônes, sillons sur 90 m | **L** pour ralentir, ou lever le pied au volant | Sous 25 km/h, rien. Au-delà, les chenilles perdent 12 points |
| **Réserve** | Panneau clair, palette et caisses au bord de la route | **O** devant la caisse, puis six secondes d’arrêt | Deux obus, une seule fois, sans dépasser 19 |
| **Bruit mécanique** | Annonce à l’interphone. Chenille à l’aller, moteur au retour | **L** pendant 300 m, **O** puis **R** pour réparer, ou continuer | Ménagé, le composant perd 6 points. Ignoré, jusqu’à 18. Réparé, il est remis à neuf |

- **Qui parle.** Avec un pilote IA, le conducteur demande l’avis du chef humain. Avec un chef IA, le chef conseille le conducteur humain. Deux humains lisent le panneau et se parlent.
- **Équipage IA.** Sans chef humain, l’IA ralentit dans les ornières et ménage la mécanique. Elle s’arrête à la réserve seulement si les disques restants dépassent le stock.
- **Carte.** Un triangle orange marque les ornières déjà rencontrées, un carré vert une réserve encore pleine. Le retour de *Longue Veille* récompense un chef qui relit sa carte.
- **Bilan.** Le débriefing compte les imprévus maîtrisés et les obus récupérés.

![Réserve au bord de la route dans le Val d’Orne](images/reserve-013.jpg)

## Pourquoi ce changement

Avant la 0.13, le char roulait pendant 94 à 98 % de ces missions. La plus longue étape se parcourait sans autre choix que l’itinéraire. Le tableau donne la plus longue durée **sans halte ni imprévu** sur la route principale, avec équipage IA et précipitations.

| Secteur | Mission | 0.12 | 0.13 | Durée totale, 0.12 → 0.13 |
| --- | --- | ---: | ---: | ---: |
| Val d’Orne | La Traversée | 184 s | 116 s | 13,0 → 13,7 min |
| Val d’Orne | Longue Veille | 306 s | 189 s | 45,1 → 45,8 min |
| Cimes de Sagne | La Traversée | 175 s | 113 s | 13,4 → 14,1 min |
| Cimes de Sagne | Longue Veille | 302 s | 184 s | 46,5 → 47,2 min |
| Delta des Forges | La Traversée | 185 s | 121 s | 12,9 → 13,7 min |
| Delta des Forges | Longue Veille | 311 s | 196 s | 45,0 → 45,7 min |
| Chaîne des Marches | Longue Veille | 765 s | 224 s | 91,9 → 103,5 min |

Sur les voies secondaires, le maximum atteint 134 s pour *La Traversée*, 249 s pour *Longue Veille* et 293 s dans la Chaîne. Les délais des missions sont inchangés. Le plus long essai, 118,5 min dans la Chaîne, garde 16 min de marge.

Ces valeurs sont **simulées**. Aucun joueur n’a encore découvert ces trajets à l’aveugle. L’intérêt des choix, leur lisibilité depuis chaque poste et leur répétition dans la Chaîne (22 imprévus) restent à éprouver.

## Limites

- Le tireur et le chargeur humains n’ont pas encore de tâche propre pendant la route. La [0.15](ROUTE_015.md) en ajoute une première.
- Les cônes, la palette et les panneaux n’ont pas de collision.
- Les missions courtes, l’escorte d’Aurore, l’éditeur et le terrain d’essai gardent leur déroulement.
- Une sauvegarde 0.12 reste lisible. Ses imprévus repartent de zéro.

## Technique

`src/road-events.js` place les repères d’après la longueur de route, à 250 m au moins des haltes et de la chaussée affaissée. Le calcul ne comporte aucun tirage aléatoire. L’état `s.road` suit la sauvegarde, le replay et le réseau. `src/world-road.js` construit le décor d’un site à son approche.

```sh
node --test tests/road-events.test.js
node scripts/check-rhythm.mjs        # budgets de rythme de la bible
IRON_SHOTS=build/route node scripts/check-road.cjs
```

La démarche suit Level Design Master à la révision `027a641`. Le guide central NextGen Contextual Tech n’a pas pu être vérifié pendant ce travail : seules ses règles locales de repli ont servi.
