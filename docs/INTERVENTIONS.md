# Secours Aurore

Dans **Jouer en solo**, choisir **Secours Aurore** et le poste de chef. Cet exercice de 40 minutes maximum dans le Delta comporte six haltes. La campagne et le convoi classique gardent leurs propres objectifs. Au départ, **O** donne l’ordre de marche au pilote IA.

## Panne au pas de tir

Attendre le regroupement. Quand Aurore signale la surchauffe, ouvrir **M** et répartir les rôles.

- Pour inspecter soi-même, descendre avec **E** et longer le char vers le camion. Le capot se trouve à l’avant du camion, du côté du Bélier. Une première pression sur **R** identifie la durite. Attendre deux secondes, puis appuyer de nouveau sur **R** au même endroit. Le moteur repart après quatre secondes de contrôle de pression. Revenir près du char pour remonter avec **E**.
- Pour envoyer le tireur, rester au poste de chef et ouvrir la trappe avec **F**. Une fois la tourelle alignée, le tireur ouvre son accès, descend les marchepieds et contourne le blindé pour rejoindre le capot. Son poste reste réservé pendant le trajet. Fermer la trappe suspend sa progression. Il doit revenir à bord avant le départ.

## Pont de l’Écluse

Après regroupement, **M** permet de faire reconnaître la digue est en douze secondes ou d’appeler le bac en trente-deux secondes. Le camion suit le passage réservé. La voie et le délai écoulé sont conservés à la reprise. La reconnaissance de la patrouille se déroule par radio. Le bac est représenté en position de franchissement sur la piste principale.

## Sémaphore des Docks

À l’arrêt au fanion, ouvrir la trappe (**F**) et les jumelles (**V**) du chef. Chercher le mât rayé au nord-est. Maintenir les feux au centre pendant deux secondes consécutives. Le relief et la brume peuvent couper la visée. Attendre une éclaircie si nécessaire. Dès que le chef identifie le signal ambre ou le double feu vert, le transmettre avec **Espace**.

## Évacuation à Pompage

Dans **M**, affecter les deux places d’Aurore à Iris ou à Atlas. Après embarquement, le camion dégage la route. L’équipe restée sur place a priorité au prochain départ de Secours Aurore après une victoire.

## Blindé à récupérer à la Capitainerie

Faire demi-tour et stationner face au sud à moins de neuf mètres du fanion. Descendre avec **E**, rejoindre le blindé couleur sable sur le bas-côté est et fixer le câble avec **R** près de l’anneau jaune avant. Remonter dans le Bélier. Le treuil aligne les véhicules. Le modèle de jeu réduit l’accélération, la vitesse en côte et l’efficacité du freinage sous charge. Au poste pilote, **V** donne la vue arrière. Entrer dans le hangar jusqu’au fond et immobiliser les deux véhicules pendant trois secondes. La récupération est inscrite dans le registre du Bélier.

## Vérification

- `node --test tests/interventions.test.js` vérifie les cinq mécanismes, la relecture, les sauvegardes, les matrices 3D et les deux trajets complets à 20 Hz. Sous la pluie avec le pilote IA, le trajet par la digue et le dépannage IA couvrent environ 8 952 m en 1 084 secondes. Par le bac avec intervention manuelle, le trajet couvre environ 8 101 m en 966 secondes. Dans ces essais, les actions à pied sont injectées aux points d’interaction et la visée est centrée automatiquement. Les véhicules parcourent l’intégralité de la route.
- `node scripts/check-interventions.cjs` utilise Playwright et Chromium avec WebGL logiciel. Définir `CHROMIUM` si nécessaire et `IRON_SHOTS` pour enregistrer des captures. Le script accélère le temps de simulation et commande le départ, l’inspection IA et le détour depuis l’interface.
