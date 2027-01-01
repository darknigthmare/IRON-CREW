# Conduire les trente blindés · 0.12

Depuis **Musée des blindés**, choisir la variante, revenir à **Extérieur** et lancer **Essai de vitesse**. La maquette choisie roule sur une piste métrique. **École du FT** conserve son [parcours à deux postes](RENAULT_FT_ESSAI.md). Les essais sont indépendants des missions des deux Bélier.

## Lire la piste

1. **Z** ou **↑** accélère. **Q / D** ou **← / →** différencient les vitesses des deux chenilles en roulant. **S** ou **↓** freine avant d’engager la marche arrière. **Espace** freine. Le chronomètre part au premier ordre de marche.
2. Les panneaux de clôture et marquages au sol donnent l’abscisse tous les 100 m. La piste dure mesure 12 m de large. Tourner sur le bas-côté permet de ressentir le passage du revêtement à la terre. Les temps et vitesses de passage sont pris aux 100, 400 et 1 000 m, au premier franchissement du centre du modèle.
3. **V** alterne le poste du conducteur et une vue de contrôle extérieure. Faire glisser pour regarder autour de soi. **1** recentre le regard dans le poste. Les commandes s’effacent en roulant hors mode débutant. **H** les rappelle. Les boutons de conduite restent accessibles au toucher.
4. Après le kilomètre, 210 m restent pour freiner. Le bilan s’ouvre à l’arrêt. **B** le consulte également avant la fin de piste, à l’arrêt. Il indique la pointe, les passages, le dernier freinage achevé sans interruption et les contacts avec les limites. **R** relance l’essai. **Échap** revient à la fiche.

Les cadrans d’essai sont des instruments ajoutés à la maquette. La vitesse indiquée est absolue. Un FT regarde par sa fente de conduite et dispose d’un seul compteur de vitesse. Sur les vingt-neuf coques dépourvues d’ouverture, une vue de la piste calculée à hauteur d’œil alimente l’épiscope d’étude. Deux petits cadrans indiquent l’accélération en m/s² et la distance parcourue en centaines de mètres.

![Renault FT en marche, vue du conducteur et compteur d’essai](images/essai-012-ft.jpg)

![Tiger I en marche, épiscope et trois instruments d’essai](images/essai-012-tiger.jpg)

## Sources et hypothèses

Chaque nom renvoie à la publication retenue. Les vitesses sont en km/h et l’autonomie en km. Une donnée absente de la source est marquée **—**. Les intervalles, les différences entre variantes et les divergences entre documents figurent dans chaque fiche du musée et dans [les données de mobilité](../src/historical-mobility.js). La [fiche dimensionnelle](../assets/vehicles/catalog.json) fournit la masse, les cotes, les sources et les membres d’équipage.

| Variante et référence | Masse (t) | Route | Terrain | Recul | Moteur | Puissance | Autonomie |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| [Renault FT canon · 37 mm SA 18](<https://en.wikipedia.org/wiki/Renault_FT>) | 6,7 | 7 | — | — | Renault 4 cylindres | 39 hp | 60 |
| [Mark IV Male](<https://en.wikipedia.org/wiki/Mark_IV_tank>) | 28,4 | 6,4 | — | — | Daimler-Foster | 105 bhp | 56 |
| [Mark V Male](<https://en.wikipedia.org/wiki/Mark_V_tank>) | 29,47 | 8 | — | — | Ricardo | 150 hp | 72 |
| [Sturmpanzerwagen A7V · 57 mm](<https://en.wikipedia.org/wiki/A7V>) | 31,5 | 15 | 6,4 | — | 2 × Daimler-Mercedes | 200 hp | 30–80 |
| [Schneider CA1 · 75 mm Blockhaus](<https://fr.wikipedia.org/wiki/Schneider_CA1>) | 13,6 | 8 | 3 | — | Schneider 4 cylindres | 55 ch | 80 |
| [Saint-Chamond M2 · 75 mm modèle 1897](<https://fr.wikipedia.org/wiki/Saint-Chamond_(char)>) | 24 | 12 | 5 | — | Panhard et Levassor | 90 ch | 60 |
| [Tiger I Ausf. E · tourelleau haut](<https://www.alanhamby.com/technical.shtml>) | 57 | 45,4 | 20 | 9,2 | Maybach HL 230 | 700 hp | 125 |
| [Tiger II Ausf. B · tourelle de série](<https://www.onwar.com/wwii/tanks/germany/ge068tiger2.html>) | 69,8 | 42 | 30 | 11 | Maybach HL 230 P30 | 700 hp | 170 |
| [Panther Ausf. G · série 1944](<https://www.onwar.com/wwii/tanks/germany/ge026pantherg.html>) | 45,5 | 46 | 30 | — | Maybach HL 230 P30 | 700 hp | 250 |
| [Panzer III Ausf. J · 5 cm KwK 39 L/60](<https://www.onwar.com/wwii/tanks/germany/ge037pz3j.html>) | 21,5 | 40 | 19 | — | Maybach HL 120 TRM | 300 hp | 145 |
| [Panzer IV Ausf. H · 7,5 cm KwK 40 L/48](<https://www.onwar.com/wwii/tanks/germany/ge047pz4h.html>) | 25 | 38 | 16 | — | Maybach HL 120 TRM | 300 hp | 210 |
| [M4A3(75)W Sherman · 75 mm M3, VVSS](<https://www.onwar.com/wwii/tanks/usa/us019m4a375w.html>) | 31,6 | 42 | — | — | Ford GAA | 500 hp | 161 |
| [Churchill Mk VII · A22F](<https://www.onwar.com/wwii/tanks/uk/uk004churchill7.html>) | 40,6 | 20 | 13 | — | Bedford Twin-Six | 350 hp | 145 |
| [Cromwell Mk IV · A27M](<https://www.onwar.com/wwii/tanks/uk/uk009cromwell4.html>) | 28 | 52 | 29 | — | Rolls-Royce Meteor | 600 hp | 265 |
| [T-34-85 · modèle 1944, ZiS-S-53](<https://www.onwar.com/wwii/tanks/ussr/su047t3485m44.html>) | 32 | 55 | 30 | — | V-2-34M | 520 hp | ≥ 300 |
| [KV-1 · fin 1941, ZiS-5](<https://www.onwar.com/wwii/tanks/ussr/su012kv1m41.html>) | 47,5 | 35 | — | — | V-2K | 600 hp | 250 |
| [IS-2 · modèle 1944, glacis redressé](<https://www.onwar.com/wwii/tanks/ussr/su005is2m.html>) | 46 | 37 | 19 | — | V-2-IS | 600 hp | 150 |
| [Char B1 bis · APX 4](<https://tanks-encyclopedia.com/ww2/france/char_b1_bis.php>) | 31,5 | 25 | — | — | Renault 6 cylindres | 307 hp | ≈ 160 |
| [SOMUA S35 · APX 1 CE](<https://en.wikipedia.org/wiki/SOMUA_S35>) | 19,5 | 40 | 32 | — | SOMUA V8 | 190 hp | ≈ 230 |
| [Type 97 Chi-Ha · canon de 57 mm](<https://www.onwar.com/wwii/tanks/japan/ja019t97chiha.html>) | 14,3 | 38 | — | — | Mitsubishi Type 97 | 170 hp | 210 |
| [Centurion Mk 3](<https://en.wikipedia.org/wiki/Centurion_(tank)>) | 51 | 34,6 | — | — | Rolls-Royce Meteor 4B | 650 hp | 100,6 |
| [Chieftain Mk 5](<https://www.inetres.com/gp/military/cv/tank/Chieftain.html>) | 55 | 48 | 30 | — | Leyland L60 diesel | 750 hp | 400–500 |
| [M48A3 Patton](<https://afvdatabase.com/usa/m48patton.html#M48A3>) | 48,5 | 48 | — | — | Continental AVDS-1790-2A | 750 hp | ≈ 480 |
| [M60A1](<https://afvdatabase.com/usa/m60.html#M60A1>) | 47,6 | 48 | 32 | — | Continental AVDS-1790-2A | 750 hp | ≈ 480 |
| [T-54 modèle 1951 · T-54-3](<https://weaponsystems.net/system/629-T-54>) | 36 | 50 | 25 | — | ChTZ V-54 | 520 hp | 510 |
| [T-55A](<https://weaponsystems.net/system/630-T-55>) | 36 | 50 | 25 | — | V-55 | 580 hp | 460 |
| [T-62 modèle 1972](<https://weaponsystems.net/system/633-T-62>) | 38 | 50 | — | 7 | V-55-5 | 580 hp | 450 |
| [T-72M1](<https://weaponsystems.net/system/1407-T-72M>) | 41,5 | 60 | 35 | 5 | V-46-6 | 780 hp | 450 |
| [AMX-13/75 modèle 1951 · FL 10](<https://weaponsystems.net/system/1200-AMX-13/75>) | 14,8 | 60 | — | — | Sofam 8Gxb | 250 hp | 350–400 |
| [AMX-30 B2](<https://fr.wikipedia.org/wiki/AMX-30>) | 37,7 | 60 | 50 | — | Hispano-Suiza HS-110-2 | 740 ch | 450 |

## Comparaison des sources de mobilité

Les trente modèles ont une vitesse de route de référence. Les documents consultés donnent aussi dix-neuf vitesses hors route et quatre vitesses de recul. Le tableau retient les valeurs suivantes lorsque plusieurs publications divergent.

- **Tiger I** · Le [tableau des transmissions d’Alan Hamby](https://www.alanhamby.com/transmission.shtml) donne 38 sur route et 20 en terrain. La [fiche avec le moteur HL230 P45](https://en.wikipedia.org/wiki/Tiger_I) indique 45,4 sur route et une plage de 20 à 25 en terrain. La piste emploie la limite théorique de la huitième sur route et la valeur commune de 20 en terrain.
- **Tiger II** · Le [tableau de mobilité du Tigre II](https://fr.wikipedia.org/wiki/Tigre_II) mentionne la tourelle de série et le HL230 P30. Il donne 11 en recul, 38 sur route et 17 en terrain. Les deux valeurs de marche avant se situent dans les fourchettes OnWar de 35 à 42 et 14 à 30. La piste conserve les deux bornes hautes.
- **Chieftain Mk 5** · La section [Specifications (Mk. 5)](<https://en.wikipedia.org/wiki/Chieftain_(tank)>) situe la vitesse en terrain à 30 et la vitesse sur route à 43. Le banc conserve les 48 de la table Inetres pour la route.
- **M60A1** · La ligne [Höchstgeschwindigkeit Gelände](<https://de.wikipedia.org/wiki/M60_(Kampfpanzer)>) couvre explicitement le M60A1 dans le tableau des trois versions et donne 32. Les présentations générales [anglaise](https://en.wikipedia.org/wiki/M60_tank) et [française](https://fr.wikipedia.org/wiki/M60_Patton) indiquent 19 pour la famille. La surface et le protocole de mesure restent à établir.
- **T-55A** · La section [Technische Daten T-55A, Basisversion](https://de.wikipedia.org/wiki/T-55) donne environ 25 en terrain et plus de 50 sur route. Le banc conserve le chiffre routier de 50 de Weaponsystems.

Les valeurs de route sont des références choisies pour l’essai, parfois des maxima théoriques ou des valeurs de famille. La puissance provient de la publication, parfois brute ou nominale. Le jeu convertit les chevaux métriques en 0,735499 kW et les hp ou bhp en 0,7457 kW puis divise par la masse en tonnes du catalogue. L’autonomie peut varier avec les réservoirs et l’itinéraire. Elle est affichée à titre documentaire.

Le [modèle de conduite](../src/speed-run.js) utilise cette puissance massique, l’adhérence, la vitesse, le braquage et le type de sol. Quand la donnée manque, la fiche indique **estimée**. Le jeu emploie alors 56 % du plafond routier sur la terre et 32 % en marche arrière dans la limite de 7 km/h. Les courbes d’accélération, les décélérations, les rayons de virage, le son et les temps de passage sont des simulations. Les galets restent fixes. Les patins suivent chacun des deux contours et la distance réellement parcourue par leur côté. La piste est plane. Les boîtes de vitesses historiques et les déformations du terrain restent à reproduire.

## Vérifier

Avec les GLB Git LFS présents et les dépendances du projet installées, lancer les essais de physique, de géométrie et du parcours FT.

```sh
node --test tests/historical-mobility.test.js tests/ft-course.test.js
```

Avec Playwright et Chromium disponibles, le contrôle du navigateur démarre un serveur Vite provisoire. Par défaut, il réalise le départ, les deux vues, le freinage, le bilan et le retour à la fiche sur cinq véhicules. `--all` demande les trente modèles. Les variables `CHROMIUM` et `IRON_SHOTS` permettent de choisir l’exécutable et le dossier des captures.

```sh
node scripts/check-mobility.cjs
```
