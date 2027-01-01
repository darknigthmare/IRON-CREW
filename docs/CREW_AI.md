# Équipiers IA du Bélier

## Essai à bord

Choisissez **Terrain d’essai**, puis **Chef de char**. Appuyez sur **L** pour faire rouler le conducteur IA au ralenti, puis sur **O** pour partir. Réappuyez sur **L** pour reprendre l’allure normale. À l’arrêt devant les disques, appuyez sur **X** puis sur **Espace**. Le tireur IA suit le disque désigné et attend votre autorisation. **X** libère le tir. Sur le Bélier 04 manuel, le chargeur prépare la munition suivante si la série continue. Le journal radio de la carte conserve les six derniers messages.

Les consignes d’allure et de tir s’adressent aux postes IA. Quand un joueur prend la place du conducteur ou du tireur, sa consigne expire. Les deux consignes expirent quand le chef humain quitte le poste. Les joueurs conservent leurs propres commandes et peuvent se parler sur l’interphone du groupe.

## Comportements

| Poste libre | Initiative de l’équipier |
| --- | --- |
| Conducteur | Démarre sur ordre du chef ou suit la route avec un chef IA. Anticipe les obstacles fixes devant les chenilles et cherche un détour sur une grille locale. Adapte l’allure à la pluie, à l’ouverture de la trappe et à la consigne du chef. Freine à la halte. |
| Tireur | Suit le disque actif désigné à l’arrêt. À la relève, prend un temps d’observation avant le tir. Attend la fin du chargement et du recul. Signale la vue masquée et conserve la munition. Demande l’aide du chargeur humain si le disque reste désigné avec une culasse vide. |
| Chargeur du 04 | Garde la munition déjà prise par le joueur. Pour une nouvelle prise, choisit HE sur disque mobile et AP par défaut. Attend le retour du mécanisme avant d’engager l’obus. |
| Chef de char | Signale au conducteur une erreur de direction prolongée. À la halte, confirme la liaison ou désigne les disques. Pour Écho, manœuvre la trappe et transmet les relevés. Referme la trappe qu’il a ouverte en cas de départ ou de panne. Si un joueur reprend le poste, il lui en laisse la commande. |

Le Bélier 04 A conserve son automate et ses trois postes. La sélection du tireur reste mémorisée pendant sa relève. Le cycle engagé continue dans les deux variantes.

Lors d’une panne, un équipier disponible se propose après trois secondes à condition que le char soit arrêté. Le conducteur est prioritaire pour le moteur, le chargeur pour les chenilles et le chef pour la radio. Si le siège est pris, un autre équipier disponible peut se proposer. La réparation commence après **8 s** pour une panne ordinaire ou **25 s** pour la décision de Bastion. **R** permet d’intervenir soi-même dès l’arrêt. Avec un équipage entièrement humain ou pendant l’exercice à pied de l’atelier, le joueur doit intervenir.

## Portée technique

La simulation emploie des règles et des états déterministes. En solo, elle fonctionne localement, y compris dans la page autonome hors connexion. En coopération, le serveur arbitre les ordres et les relais. Le texte de l’interphone sert à communiquer entre joueurs. Les équipiers réagissent aux commandes de jeu et aux événements simulés. Leurs annonces utilisent des répliques écrites. Aucune inférence distante ni reconnaissance vocale n’est nécessaire.

- `src/crew-roles.js` définit les postes de chaque variante.
- `src/crew-ai.js` choisit les tâches et limite les ordres aux postes disponibles. `state.crewAI[role]` indique la tâche courante et son instant de début en secondes. Un changement de tâche crée un nouvel état pour préserver les images de relecture.
- `src/sim.js` exécute la conduite, la visée et le chargement. `src/mission-flow.js` coordonne les étapes et les interventions.
- `src/crew-server.js` réserve au chef les actions `slow`, `resume`, `holdFire` et `freeFire`. Les booléens `slow` et `holdFire` et les tâches sont transmis dans les états complets et différentiels.

Les véhicules, les disques, les délais et la maintenance suivent les règles fictives de l’académie. La détection utilise les obstacles et le relief du simulateur. Les compagnons occupent leurs postes à bord. Les interventions restent des actions chronométrées, sans sortie autonome de l’équipage.

## Vérification

`node --test tests/crew-ai.test.js` contrôle les consignes, le suivi, l’anticipation d’un obstacle, les relèves locales et WebSocket, les interventions, la sauvegarde et la relecture.

`node scripts/check-crew.mjs` joue sans entrée humaine sous la pluie. Il vérifie la réussite, les collisions, le stock et les tirs. Les trois opérations à 60 Hz ont réussi sur les deux variantes, réparations IA comprises.

| Véhicule | Iris | Écho | Bastion |
| --- | ---: | ---: | ---: |
| Bélier 04 | 174,32 s | 308,63 s | 210,13 s |
| Bélier 04 A | 171,37 s | 303,63 s | 204,23 s |

Le même contrôle à 20 Hz a validé 512 parcours personnalisés sur 512. Chaque variante parcourt les 64 ordres de haltes possibles pour les quatre exercices, avec quatre disques par halte, une panne, un retour et huit minutes disponibles. Les trajets les plus longs durent 452,05 s sur le 04 et 443,75 s sur le 04 A. Ces chiffres mesurent le temps simulé hors rendu.
