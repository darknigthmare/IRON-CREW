# Les Feux du col et la lumière de nuit

## Faire la relève

Dans **Solo → Missions spéciales → Les Feux du col**, choisir le Bélier ou le Bélier A. La mission fixe les Cimes, la nuit et la neige. Le chef de char peut jouer tout le parcours dans son rôle, avec le pilote IA.

1. Donner l’ordre de départ avec **O**. Au Col Blanc, immobiliser le blindé près du panneau de halte. Deux agents attendent sous l’abri éclairé en orange, à droite de la route.
2. Descendre avec **E**. Aller à moins de 1,45 m de chaque agent et lui donner une lampe avec **R**. L’ordre est libre. Les mains se referment et chaque lampe éclaire ensuite la neige. La seconde remise demande d’aller voir le collègue.
3. Revenir au blindé, remonter avec **E** et ouvrir la trappe du chef avec **F**. Aux jumelles **V**, centrer les deux feux verts du mât « OUEST » et confirmer avec **Espace**. Aux autres postes, le chef IA attend que tout le monde soit rentré, ouvre sa trappe et observe le même repère pendant deux secondes.
4. Suivre la branche ouest marquée de balises vertes. Marquer l’arrêt sous le portique **CORNICHE** pendant deux secondes pour vérifier la liaison. Reprendre la route jusqu’à La Mine et garder l’équipage à bord, à l’arrêt, pendant quatre secondes pour envoyer le rapport.

![Le chef de char repère le portique depuis la trappe ouverte, dans la lumière des phares](images/corniche-012.jpg)

![Les deux agents munis de leurs lampes sous l’abri du Col Blanc](images/lampes-012.jpg)

La relève emprunte environ **1,03 km** de la carte des Cimes. Le chronomètre laisse 16 minutes. Son résultat rejoint l’historique et le total des victoires. La progression de campagne reste indépendante. La sauvegarde et le film conservent l’identité des deux destinataires, les heures de remise et la progression des vérifications. Le joueur doit toujours aller à pied remettre les deux lampes. La main de l’agent saisit la lampe, le geste du donneur reste implicite.

## Voir et être vu

- Le ciel, les reflets dans l’estuaire et les ombres partagent la direction du soleil ou de la lune. Lors d’un changement de temps, le mélange s’appuie sur les 90 secondes simulées. La neige continue de tomber de nuit dans les Cimes.
- Les deux projecteurs avant suivent le tangage, le roulis et le cap de la caisse. La texture de faisceau commune concentre le flux vers la chaussée et le coupe en hauteur. Les flocons et les gouttes traversant le faisceau ressortent de nuit. Les verres arrière changent d’intensité au freinage.
- Les panneaux de commande, les gants et les parties métalliques des postes reçoivent moins de lumière extérieure quand leur couvercle est fermé. Le plafonnier devient plus chaud la nuit et change de couleur lors des réparations. Le conducteur conserve ses cadrans de bord.
- Dans le hangar, les verrières et les rais de lumière suivent la météo. À proximité du Col Blanc, les deux sources ponctuelles de l’atelier sont réemployées pour les luminaires de l’abri puis pour les lampes de la relève. Le film peut revenir au hangar et retrouver son éclairage.
- Le mode Économie utilise des empreintes d’ombre au sol. Les autres profils stabilisent la projection de l’ombre directionnelle à la taille d’un texel. Le profil HDR adapte l’exposition aux postes et aux optiques. Les projecteurs routiers utilisent une atténuation en carré inverse sans carte d’ombre supplémentaire.

Les intensités, la diffusion atmosphérique et le profil de faisceau sont réglés pour les blindés fictifs et la lisibilité à l’écran. Ils restent des approximations de rendu en temps réel. Les champs lumineux certifiés des engins historiques et la réflexion de la scène en temps réel restent à documenter.

## Reproduire les essais

Les tests de simulation et des matériaux se lancent avec Node. Les deux contrôles visuels demandent Playwright et Chromium disponibles localement. Chaque contrôle démarre son propre serveur sur un port libre. La variable IRON_SHOTS écrit les captures dans le dossier indiqué.

```sh
node --test tests/lighting.test.js tests/veille.test.js
CHROMIUM=/usr/bin/chromium MAP_ID=delta QUALITY=2 IRON_SHOTS=/tmp/iron-lumieres node scripts/check-lighting.cjs
CHROMIUM=/usr/bin/chromium MAP_ID=cimes QUALITY=0 IRON_SHOTS=/tmp/iron-neige node scripts/check-lighting.cjs
CHROMIUM=/usr/bin/chromium QUALITY=2 IRON_SHOTS=/tmp/iron-col node scripts/check-veille.cjs
```

Le contrôle lumière vérifie les erreurs WebGL, la clarté moyenne, les blancs saturés et le classement jour, pluie, nuit pour un même cadrage. Il rapporte les appels de dessin et les textures comptés par Three.js. Le contrôle de mission passe par le briefing et avance la simulation à 60 pas par seconde. Il attend les deux combinaisons animées, effectue la marche, les remises et le relevé, puis contrôle la victoire à La Mine. Ces essais sous rendu logiciel ne donnent aucune mesure de fluidité sur GPU physique.
