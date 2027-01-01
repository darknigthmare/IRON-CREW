# IRON CREW 0.9 · Embarquement

## Première sortie

Choisissez **Jouer en solo**, le **Bélier 04** et le poste **Chef de char**. Lancez **Secours Aurore**. Le conducteur arrive par la gauche, le tireur et le chargeur gagnent les côtés de la tourelle, puis le chef rejoint la coupole. Le chronomètre attend la fin de la scène. À bord, donnez l’ordre de marche avec **O**. Au premier arrêt, utilisez **M** pour décider qui inspecte le camion.

![Le chef passe l’écoutille du Bélier](images/embarquement-09.jpg)

La séquence dure 17,4 secondes au rythme nominal. Les mouvements, les angles de caméra et les trappes sont calculés sur la même horloge dans la scène 3D du garage. Sur un appareil très lent, le jeu limite les sauts de temps pour conserver les gestes. Les pas, les chocs du métal et les fermetures utilisent le graphe audio du jeu. La lecture vocale des phrases dépend des voix locales disponibles dans le navigateur.

**Espace**, **E**, **Échap** ou **Passer** donnent accès au poste choisi. **Paramètres → Embarquement animé** désactive les départs filmés. Le jeu respecte initialement la préférence système de réduction des animations. Les sauvegardes, le garage, l’académie et les parties réseau restent accessibles directement.

## Les vingt demandes de la 0.8

Les numéros reprennent [la liste initiale](PRIORITES_08.md). Le tableau distingue le périmètre jouable des validations qui manquent encore.

| N° | Fonction | Où l’essayer et jusqu’où elle va |
| --- | --- | --- |
| 1 | Récupération | Dans [Secours Aurore](INTERVENTIONS.md), marchez jusqu’à l’anneau jaune, accrochez le câble avec **R** et ramenez le Bélier au hangar. La charge influe sur la conduite. La traction est simplifiée. Le parc tient le compte des retours. |
| 2 | Panne du camion | Choisissez le tireur IA ou l’inspection manuelle. Le contrôle exige de rejoindre le capot et de vérifier la réparation. |
| 3 | Choix du passage | Choisissez la digue ou le bac avec **M**. La voie et le temps déjà attendu sont sauvegardés. La patrouille répond par radio. Le bac apparaît en position de passage. |
| 4 | Jumelles | Depuis la place du chef, ouvrez la trappe, visez les feux du sémaphore et transmettez le signal. Brume et terrain peuvent interrompre l’observation. |
| 5 | Évacuation | Choisissez Iris ou Atlas. Après une victoire, le groupe resté sur place est prioritaire au prochain départ de cette opération. |
| 6 | Instructeur | Dans l’[académie](BASE_DE_VIE.md), ouvrez la pause à bord et choisissez **Apprendre**. Chaque rôle dispose d’un exercice lié aux gestes observés. |
| 7 | Embarquement | Trois ou quatre personnes selon le Bélier. Les trappes s’ouvrent sur des découpes de la caisse et de la tourelle. Les pieds et les mains suivent des appuis prédéfinis avec flexion des coudes et des genoux. L’entrée est dirigée, avec des changements de caméra et une transition vers la pose assise. Des contacts imparfaits restent possibles. Sortir et remonter en cours de jeu restent des transitions rapides. |
| 8 | Signaux au garage | À pied, prenez le guidage et utilisez **F**. Le pilote IA freine s’il perd le contact. Au volant, demandez un guide au sol. |
| 9 | Mémoire | Après une panne en mission solo, l’équipage se rappelle le système touché. Les exercices de l’atelier ne modifient pas ce souvenir. |
| 10 | [Interphone](PELOTON.md) | Activez l’écoute puis maintenez **P** pour parler. La distance compte à pied. Le micro est facultatif. Le contrôle automatisé utilise une entrée simulée. |
| 11 | Table de briefing | Dans le garage solo, entrez dans la salle de gauche et utilisez **E**. La halte et la voie choisies sont transmises au pilote pour la sortie libre. |
| 12 | Poste radio | Dans la salle de droite, écoutez le bulletin du secteur ou rappelez le message précédent de la sortie. |
| 13 | Archives locales | En pause ou au bilan solo, **Archiver** conserve jusqu’à deux minutes. Ouvrez **Carrière → Archives**. Le marqueur de la dernière panne sélectionne l’image et le poste d’origine. Le sélecteur d’événements permet de revenir avant la panne. La bande contient le journal radio écrit. Les voix et les conversations réseau sont exclues. |
| 14 | Effets personnels | Au casier, choisissez les plaques et le carnet ou la photo. Le profil de cet appareil les conserve. |
| 15 | Diagnostic | Déclenchez une panne inconnue à pied. Identifiez la pièce d’après le son et les voyants et confirmez sur place avec **R**. |
| 16 | [Renault FT canon](RENAULT_FT_ESSAI.md) | Dans le musée complet, choisissez **Essai sur piste**. Alternez entre **1** et **2** pour conduire et observer depuis la tourelle. Les points de vue utilisent les ancrages du modèle. La disposition intérieure est estimée. La conformité historique à l’échelle 1:1 reste à valider par des relevés. |
| 17 | Grande traversée | La Chaîne des Marches couvre 16 × 16 km. Douze étapes, onze bifurcations dans chaque sens, un ravitaillement et un délai de 135 minutes. La progression du secteur est distincte des dix-huit missions de campagne. |
| 18 | Débarquement réseau | Les partenaires voient l’équipier à pied, la marche et la clé pendant l’intervention. La position et le travail en cours sont restaurés à la reconnexion. La sortie elle-même est instantanée. |
| 19 | [Peloton](PELOTON.md) | Deux chars partagent le terrain d’essai, leurs communications et les collisions. Huit places sur deux Bélier 04. Les cibles et les stocks restent propres à chaque équipage. |
| 20 | [Banc graphique](BANC_GRAPHIQUE.md) | Dans les paramètres du menu principal, comparez les trois réglages et exportez les mesures et captures. La mémoire WebGL est estimée. La campagne de mesures sur trois GPU physiques reste à faire. |

Les archives utilisent IndexedDB. Les six plus récentes restent disponibles dans le même profil et à la même adresse tant que le navigateur conserve les données. Le mode privé ou les restrictions appliquées aux fichiers locaux peuvent empêcher la persistance. Le serveur Node fournit une adresse stable pour jouer et retrouver les archives.

## Grande traversée, mesures en continu

Le terrain emploie une grille mobile centrée par pas de douze mètres. Deux grilles consécutives réutilisent les altitudes aux coordonnées communes. La végétation et les bâtiments sont regroupés par zones de visibilité. Le sol, la carte, le pilote IA et les collisions consultent la même description du relief.

Les deux trajets ci-dessous sont effectués sous la pluie à 20 pas de simulation par seconde. Le pilote IA parcourt chaque mètre. Un test rejoue les sauvegardes à chaque halte. Un autre reconstruit le vrai maillage du terrain en qualité Économie pendant le trajet. Le temps de calcul sur le processeur du serveur partagé inclut les interruptions de l’ordonnanceur. Cette mesure exclut les autres éléments du décor, le GPU et la présentation à l’écran.

| Mesure | Grand axe | Détours |
| --- | ---: | ---: |
| Distance parcourue | 42 668 m | 48 264 m |
| Durée simulée | 1 h 31 min 57 s | 1 h 44 min 27 s |
| Plus long intervalle entre une halte ou une annonce de fourche et la suivante | 4 min 55 s | 5 min 37 s |
| Passage du centre du char dans un obstacle | 0 | 0 |
| Reconstructions du relief | 4 674 | 5 190 |
| Durée CPU médiane | 0,75 ms | 0,80 ms |
| 95ᵉ percentile | 6,94 ms | 5,30 ms |
| 99ᵉ percentile | 20,10 ms | 19,86 ms |
| Au-dessus de 50 ms | 4 | 7 |
| Maximum observé | 120,58 ms | 197,26 ms |

[Rapport brut](chaine-09.json). Les vérifications de collision couvrent les deux voies et leurs raccords. Une mesure de fluidité pendant une heure de jeu en temps réel sur matériel physique reste nécessaire.

## Reproduire les essais

Avec Node.js et les dépendances installées, exécuter `npm test` puis `node scripts/check-chain.mjs`. La vérification de la flotte IA se lance avec `node scripts/check-crew.mjs`. Les constructions du jeu sont décrites dans le [README](../README.md).

Avec Playwright et Chromium installés séparément, définir `CHROMIUM` si nécessaire et lancer les scripts depuis la racine du dépôt.

| Commande | Contrôle |
| --- | --- |
| `node scripts/check-boarding.cjs` | Départ 3D, chronomètre arrêté et passage au siège. La variable `IRON_SHOTS` active les captures à différents instants. |
| `node scripts/check-archives.cjs` | Chargement de la Chaîne, injection d’une panne, changement de poste, sauvegarde IndexedDB, rechargement, rôle et radio au marqueur. |
| `node scripts/check-interventions.cjs` | Première inspection IA, redémarrage, détour et arrivée du convoi aux Docks. |
| `node scripts/check-platoon.cjs` | Émission avec un micro simulé, réception dans le deuxième char, arrêt, marche et inspection. |
| `node scripts/check-ft.cjs` | Parcours à deux postes, bilan, relance et retour au musée. |
| `node scripts/check-benchmark.cjs` | Vérification courte des trois réglages et des exports JSON et PNG. |

Les [vingt prochaines propositions](PRIORITES_09.md) sont indépendantes de ce bilan.
