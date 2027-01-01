# IRON CREW 0.10.0 · Conduite, gestes et secours

Cette passe reprend les [20 propositions de la 0.9.1](PRIORITES_091.md) sur le Bélier 04 et le Bélier 04 A. Les [20 pistes suivantes](PRIORITES_010.md) restent à développer.

## Une sortie de hangar à essayer

1. Dans **Terrain d’essai**, choisir **Conducteur**. Au départ du hangar, ouvrir **Échap** et choisir **Guidage avec passage d’Aurore**.
2. Démarrer avec **F**. Avancer doucement en gardant le guide dans le pare-brise. Aurore coupe la ligne de vue. Même en maintenant l’accélérateur, le pilote freine.
3. Quand le guide redevient visible, relâcher la commande. Après son signal, réappuyer pour repartir.
4. En solo, ouvrir **Échap → Revoir les 15 dernières secondes**. La lecture commence à 0,25×. Déplacer le curseur, changer de caméra et cocher **Appuis**. Un point vert indique un pied posé et un point ambre un pied en mouvement. **Retour** retrouve la partie à la même seconde.

![Le camion masque le guide et provoque un freinage. Relecture dans Chromium.](images/guidage-010.jpg)

## Les 20 changements jouables

| N° | Situation | Comportement |
| --- | --- | --- |
| 1 | File bloquée en peloton | Après dix secondes à l’arrêt, le pilote IA demande une décision. **J** attend. **K** vérifie les deux côtés avant de tenter le détour. Une voie trop étroite entraîne un refus radio. |
| 2 | Croisement au pont | Une priorité commune évite que les deux pilotes s’engagent ensemble ou restent tous deux à l’arrêt. Celui qui attend vise un dégagement. Feux et bandes suivent les deux branches de la chaussée. |
| 3 | Flanc et angle mort | Le pilote surveille le volume balayé par la caisse. Une personne menacée interrompt la manœuvre. Un mouvement qui augmente le dégagement reste possible. |
| 4 | Chemin de Lina | Le tireur tient compte de la desserte mobile, du second char et des piétons. Elle peut faire un pas de côté ou attendre puis reprendre son chemin. |
| 5 | Rappel en cours d’inspection | Dans **Secours Aurore**, **M → Rappeler Lina à son poste** fonctionne en route ou au serrage. Lina range la clé, fait demi-tour et revient à la trappe. Le travail entamé est conservé. |
| 6 | Halte urgente | L’accusé de réception du pilote coupe le message ordinaire. Radio, sous-titres et mouvements des lèvres partagent la même annonce prioritaire. |
| 7 | Départ et tour des postes | **I** déclenche l’appel. **O** contrôle les causes d’attente au départ. Fermer la trappe ou finir le chargement, puis confirmer par **O**. Trois réponses sur le 04 A, quatre sur le 04. |
| 8 | Relève | En changeant de poste, retrouver l’action transmise par le bot. Jules indique la munition portée et la progression. Le cycle continue sans second prélèvement. Le compte rendu reste sur la carte. |
| 9 | Dernier fanion | **U** vérifie le repère de la halte. Le chef distingue un visuel actuel d’une observation datée. L’orientation, la pluie, le relief et les obstacles du terrain modifient la détection. |
| 10 | Guide au sol | Le contact visuel conditionne la reprise, avec nouvelle confirmation du conducteur après une occultation. Le croisement d’Aurore sert d’exercice. |
| 11 | Gants et trappes | Les deux mains se placent sur le verrou et l’appui fixe. Les doigts se ferment avec un décalage. Le verrou tourne avant la levée assistée du couvercle. |
| 12 | Passage du casque | Le personnage écarte les genoux à la montée, rentre les coudes et incline la tête pour descendre. La position de parc de la tourelle dégage le pilote. |
| 13 | Arrivée au siège | La combinaison articulée rejoint le patron de chaque siège. Les bottes vont aux appuis du poste, les mains aux commandes, avant le relais avec le personnage de cabine. |
| 14 | Évacuation dans Aurore | Les deux passagers retenus saisissent la rampe et gagnent chacun une place. On les voit par le hayon pendant le départ du camion. |
| 15 | Réparation à la clé | Sur le terrain d’essai, descendre avec **E** puis choisir une panne dans **Échap**. **R** lance le geste sur le flanc, à l’avant ou à l’arrière. La main gauche s’appuie et la droite entraîne le cliquet. Lina dispose aussi d’une prise au capot d’Aurore. |
| 16 | Iris | La distance entre chaque mécanicien et le point d’arrêt détermine le temps de transfert. La mission attend l’arrivée du dernier. |
| 17 | Pas latéraux et recul | Le buste garde le regard choisi. Les pieds changent de direction sous le bassin sans demi-tour instantané. |
| 18 | Impacts et traces | Le même contact déclenche son et empreinte. Béton, acier, gravier et boue ont des réponses distinctes. Les 128 dernières empreintes sont regroupées pour le rendu. |
| 19 | Marche en coopération | Pendant une perte de trames, la correction privilégie le pied levé. Le rattrapage vérifie les coins de la caisse avant de déplacer le personnage. |
| 20 | Diagnostic au ralenti | Depuis la pause solo, revoir les quinze dernières secondes disponibles, le dernier ordre, la cause de l’arrêt et les appuis. La caméra suit le guide ou le marcheur quand il y en a un. |

## Mesures et essais

- **343 tests Node réussis** avec `npm test`. La simulation réseau inclut 150 ms de latence et deux séries de deux trames manquantes. La vérification s’appuie sur les poses des semelles et les événements de contact.
- **132 parcours IA terminés** avec `node scripts/check-crew.mjs`, dont 36 missions et 96 parcours de l’éditeur. Les assertions portent notamment sur la route, les réparations et l’inventaire. Cet essai ne couvre pas toutes les combinaisons de cartes et de météo.
- **Gants et casque** échantillonnés à 120 Hz dans `tests/crew-contact.test.js`. Les centres des prises restent à moins d’un millimètre des cibles pendant le contact complet. Les vérifications portent sur des points et des enveloppes de sécurité.
- **Tenues GLB** contrôlées dans Chromium. Sur neuf poses du pilote, 1 476 points de bas de pantalon ont un rayon maximal de 46,1 mm autour de l’axe de la botte. Les écarts maximaux entre la combinaison de marche à la pose finale et le patron assis sont de 2,59 mm pour Malik, 1,92 mm pour Lina, 0,47 mm pour Jules et 1,31 mm pour Éric.
- **WebGL et Web Audio** contrôlés avec Playwright et Chromium. Le script de relecture pilote l’horloge de simulation pour reproduire les entrées. Le navigateur muet permet de tester les signaux numériques. La qualité des voix locales dépend du système.

Avec Playwright installé et Chromium disponible, lancer depuis la racine du dépôt les commandes ci-dessous. Définir `CHROMIUM` si nécessaire et `IRON_SHOTS` pour conserver les captures.

```sh
node scripts/check-boarding.cjs
node scripts/check-review.cjs
node scripts/check-interventions.cjs
node scripts/check-audio.cjs
node scripts/check-benchmark.cjs /tmp/iron-crew-bench
```

## Limites de cette passe

La montée d’introduction est chorégraphiée. Le jeu transfère encore le personnage à son poste après raccord des poses. Le contrôle des points de prise et du casque ne garantit pas l’absence de tout chevauchement entre tissu, équipement et blindage. En jeu libre, **E** reste un changement de place direct. Les pas d’approche pour la réparation animent le personnage et la caméra autour de sa position réservée.

La priorité au pont, les détours et les réactions du guide couvrent les situations décrites. Le pilote ne construit pas un itinéraire général hors piste. L’appel indique l’état simulé des postes, y compris humains. Les empreintes sont temporaires. La relecture courte est locale au solo. Les mesures de rendu du cloud utilisent un GPU logiciel et ne prédisent pas le débit sur une carte graphique de joueur.

Les blindés du musée restent des études historiques. Cette passe modifie l’équipage et les véhicules fictifs jouables. Les limites des modèles historiques figurent dans [le catalogue technique](HISTORICAL_COLLECTION.md).
