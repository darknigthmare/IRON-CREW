# Les vingt prochaines améliorations proposées après la 0.8

Ces propositions prolongent la [bible](GAME_BIBLE.md), les [postes](CREW_AND_INTERACTIONS.md), les [missions](WORLD_AND_MISSIONS.md) et les [jalons de production](ROADMAP.md). Le [bilan de la 0.9](EMBARQUEMENT.md) décrit leur réalisation et les limites restantes. Chaque ligne indique une situation à faire jouer pour décider si le travail est terminé.

## En premier · Donner de vraies décisions à l’équipage

| N° | Amélioration proposée | Essai en jeu |
| --- | --- | --- |
| 1 | Récupération d’un blindé immobilisé | Dans le Delta, un équipier à pied accroche la remorque. Le pilote sent la charge en côte, ramène le blindé au hangar et le retrouve dans le registre. |
| 2 | Panne du camion Aurore | Le convoi s’arrête. Le chef répartit inspection et surveillance entre humains et IA. Le camion repart après une intervention vérifiée à son propre capot. |
| 3 | Détours décidés sur le terrain | Un pont devient impraticable. Le chef fait reconnaître une digue ou demande le passage d’un bac. La voie choisie, le camion et le retard survivent à la sauvegarde. |
| 4 | Reconnaissance aux jumelles | Retrouver un sémaphore et transmettre le signal observé. Un relief ou une nappe de brouillard empêche de valider l’observation à l’aveugle. |
| 5 | Évacuation avec choix de priorité | Répartir les places entre deux équipes isolées. La radio et la mission suivante tiennent compte de l’équipe qui a dû attendre. |

## Ensuite · Rendre les quatre postes plus incarnés

| N° | Amélioration proposée | Essai en jeu |
| --- | --- | --- |
| 6 | Instructeur par poste | Un débutant termine un exercice guidé à chacun des quatre postes. L’instructeur détecte une commande oubliée puis se tait quand le geste est acquis. |
| 7 | Embarquement animé | Monter depuis la chenille, ouvrir l’écoutille et rejoindre le siège. Les mains trouvent leurs appuis, la caméra évite les parois et le siège occupé reste inaccessible. |
| 8 | Signaux manuels au garage | Guider le pilote depuis le sol. Il s’arrête quand le guide sort du champ de vision et repart au signal suivant. |
| 9 | Mémoire des équipiers IA | Après une sortie difficile, retrouver les mêmes équipiers. Ils se souviennent d’un incident et proposent un contrôle adapté sans bonus de puissance. |
| 10 | Interphone vocal facultatif | Deux joueurs utilisent le bouton de parole. Un équipier extérieur entend la proximité, un autre groupe reste isolé. Le texte et la coupure du micro restent disponibles. |

## Puis · Relier la base à la campagne

| N° | Amélioration proposée | Essai en jeu |
| --- | --- | --- |
| 11 | Salle de briefing accessible à pied | Rejoindre la table de carte depuis le hangar, tracer la route et retrouver les mêmes choix sur les instruments au départ. |
| 12 | Centre radio de la base | Écouter les conditions du secteur et rappeler la dernière transmission. L’information reçue correspond au temps et aux routes de la partie. |
| 13 | Archives de mission indexées | Enregistrer un extrait avant et après une panne, fermer le jeu puis rouvrir l’extrait au bon moment avec le poste et les messages d’origine. |
| 14 | Effets personnels et marquages | Placer une photo ou un carnet à bord, choisir le numéro de caisse et retrouver ces détails après un changement de véhicule. Les instruments restent lisibles. |
| 15 | Diagnostic sans aide à l’écran | Identifier une panne au son et aux voyants, confirmer son origine à pied et voir le voyant s’éteindre après l’intervention. |

## Chantiers de fond · Fidélité, échelle et réseau

| N° | Amélioration proposée | Essai en jeu |
| --- | --- | --- |
| 16 | Premier historique jouable à deux postes | Documenter une variante précise du Renault FT avec sources et incertitudes. Valider les volumes des deux postes, les accès et les articulations avant un parcours d’essai. |
| 17 | Grande opération sur 256 km² | Relier plusieurs vallées sur 16 × 16 km avec chargement par cellules. Mesurer les pauses, les ruptures de collision et les temps sans décision sur un trajet d’au moins une heure. |
| 18 | Débarquement répliqué | Deux joueurs voient le même mécano descendre, marcher et travailler près du véhicule. Une reconnexion restitue sa position et l’outil tenu. |
| 19 | Peloton sur une carte commune | Deux équipages de quatre partagent le même pont et cèdent le passage. Tester collision, radio de groupe et relève IA si un conducteur décroche. |
| 20 | Banc de mesure graphique sur GPU | Rejouer le même trajet sur trois configurations matérielles. Publier temps d’image P50, P95 et P99, mémoire vidéo, démarrage et captures pour chaque réglage. |

**Ordre de travail conseillé.** Commencer par le diagnostic et la panne d’Aurore. Ces deux changements réutilisent l’inspection et donnent une raison de descendre pendant une escorte. Le débarquement répliqué rend ensuite ce rôle visible aux partenaires. Mesurer le rendu sur GPU avant d’augmenter la densité de la grande carte.
