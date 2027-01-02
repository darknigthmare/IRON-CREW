# Opérations de l’académie

Les six missions se déroulent au choix dans le Val d’Orne, les Cimes de Sagne ou le Delta des Forges, à bord de deux variantes fictives du Bélier. Chaque poste libre passe à l’IA. Le chef donne le départ avec **O** si le conducteur est automatisé. Le conducteur humain démarre avec **F**. À chaque halte, immobilisez le char à moins de 30 m du fanion. **M** ouvre la carte et le journal radio.

Au poste de chef, **L** bascule entre allure normale et réduite pour le conducteur IA. **X** suspend ou autorise le tir du tireur IA en conservant le suivi du disque. Consultez le [guide des équipiers IA](CREW_AI.md) pour essayer ces consignes et comprendre les relèves.

Les noms du tableau correspondent au Val d’Orne. Les [autres secteurs](GRANDS_SECTEURS.md) conservent les mêmes règles et changent la géométrie des parcours. La touche **B**, la croix directionnelle bas ou le bouton de la carte changent la consigne de route pour la prochaine bifurcation. Cette commande revient au chef de char. Un autre joueur peut l’utiliser en l’absence de chef humain. Le conducteur humain reste libre de choisir la voie au volant.

| Opération | Limite | Parcours et décisions |
| --- | --- | --- |
| Iris | 12 min | Confirmez le contact au Belvédère, validez deux disques à la Carrière puis trois au convoi. Réparez les chenilles, confirmez l’embarquement et conduisez les rescapés au poste de secours. |
| Relais Écho | 18 min | Observez au Belvédère, au convoi et au poste de secours. Rétablissez la radio. Validez huit disques sur les deux passages à la Carrière et au convoi. Au retour vers le sud, les disques restent au nord. Rapport final au pas de tir. |
| Bastion | 12 min | Après deux cibles mobiles, défendez la Carrière puis le convoi. Chaque secteur impose deux vagues en 75 s, même si vous quittez la zone. Après la Carrière, réparez en huit secondes ou confirmez par radio pour repartir immédiatement avec une chenille abîmée. Évacuez ensuite les rescapés. |
| La Traversée | 25 min | Rejoignez l’Abbaye. Après la défense de la Scierie, prenez la Grande prairie pour contourner la chaussée dégradée. |
| Longue Veille | 65 min | Partez vers l’Abbaye, faites réviser le char et complétez les munitions à la Scierie. Réparez la radio au nord et rentrez au pas de tir. |
| [Convoi Aurore](CONVOI_AURORE.md) | 24 min | Restez à moins de 125 m du camion. Relevez le signal, validez les disques mobiles et déchargez au convoi. Traitez la chenille, défendez la Scierie puis confirmez la seconde livraison. |

Entre les haltes de La Traversée et de Longue Veille, des [imprévus de route](ROUTE_013.md) demandent de ralentir, de s’arrêter ou de réparer.

En reconnaissance, le chef ouvre l’écoutille avec **F**, observe **quatre secondes** à l’arrêt puis confirme avec **Espace**. L’équipage dispose d’un obus engagé et de dix-huit en réserve. Le terrain d’essai offre une réserve illimitée et **T** réarme ses trois cibles.

| Variante | Équipage | Chargement |
| --- | --- | --- |
| Bélier 04 · `belier` | Conducteur, tireur, chargeur, chef | **A** ou **D** permettent au chargeur de préparer un obus AP ou HE. **Espace** engage la munition quand la culasse est vide. En solo, l’IA assure le poste vacant. |
| Bélier 04 A · `belierA` | Conducteur, tireur, chef | Le tireur sélectionne le prochain AP ou HE avec **A** ou **D**. Le premier tir utilise l’AP déjà en place. Chaque tir démarre un cycle de 1,8 s. Un changement pendant le cycle s’applique au suivant. |

`rolesFor(vehicle)` dans `src/sim.js` renvoie les postes valides. Choisissez `vehicle` dans les options de `createSim` ou le message réseau `join`. Par défaut, le jeu conserve le 04 manuel. La variante de l’hôte s’impose aux arrivants, y compris dans les deux camps d’un duel. Le serveur refuse le poste de chargeur sur le 04 A et poursuit tout cycle engagé si le tireur part.

Le hors-piste accélère l’usure des chenilles, surtout sous la pluie. Les chocs rapides peuvent immobiliser le moteur. Une dégradation importante réduit la vitesse ou la capacité à tourner. **R** à l’arrêt traite une panne ou révise le système le plus usé si son état est inférieur à 95 %. En cas de panne, un équipier IA disponible peut intervenir après 8 s, ou après 25 s pour laisser au chef le choix de Bastion ou d’Aurore. À pied, **R** cible le composant inspecté. En dehors des missions, le parc accepte aussi les révisions pour une usure inférieure à 5 %.

## Scénarios et réseau

`src/missions.js` expose `OPERATIONS`, `getRoute(operation, custom, mapId)` et `validateCustom(custom, mapId)`. L’éditeur utilise une liste ordonnée d’un à quatre sites distincts, d’indice 0 à 7 du sud au nord. Les quatre exercices sont `fixed`, `moving`, `recon` et `defense`. Choisissez 2 à 4 disques par site et un délai de 8, 12, 18 ou 25 minutes. Le briefing relève le délai s’il ne suffit pas pour le trajet prévu. Le calcul retient le plus long tracé à chaque étape, divise la longueur totale par 660 m par minute et arrondit à la minute supérieure. Le retour et la panne moteur à mi-parcours sont indépendants.

```js
import { createSim, step } from './src/sim.js'
const custom = { sites: [2, 0, 3, 1], task: 'defense', count: 4, minutes: 12, incident: true, returnHome: true }
const s = createSim('mission', 'rain', { operation: 'custom', mapId: 'delta', branch: true, custom })
step(s, { driver: { actions: ['engine'], drive: 1 } }, 1 / 60)
```

Sur WebSocket `/crew`, un message `join` avec `role` et sans code crée une salle. La réponse `joined` contient son code à cinq caractères. Les arrivants fournissent ce code et un poste libre. L’hôte transmet `mapId` et `branch`. La réponse indique le secteur de la salle. Le serveur fixe les règles, filtre les commandes et garde la radio privée par équipage. Avec la 0.8, un client qui demande la réservation récupère un ticket temporaire de poste. En cas de coupure, il dispose de vingt secondes pour envoyer une demande de reprise sur la même instance. Une salle vide se met en pause quinze minutes au maximum. Un redémarrage efface les salles.

**Duel chronométré.** L’hôte demande `duel: true` et rejoint A. Un adversaire rejoint avec `team: 'B'`. Les deux équipages parcourent des copies identiques du terrain. Dès qu’un joueur par camp est présent, le décompte de cinq secondes commence. Le premier à terminer gagne. Deux arrivées simultanées ou deux échecs donnent une égalité. Si un seul camp se vide, l’IA prend le relais pendant trente secondes avant le forfait.

## Vérification

- **Parcours et éditeur.** `node scripts/check-crew.mjs` vérifie les six opérations et seize configurations personnalisées par variante et secteur, avec précipitations et équipage IA. L’option `--branch` vérifie les voies secondaires. L’option `--academy` remplace l’échantillon de l’éditeur par les 256 configurations des quatre premières haltes. Le [relevé de simulation](GRANDS_SECTEURS.md) détaille les durées.
- **Réplication.** Le serveur simule à 60 Hz et transmet à 20 Hz. Avec `delta: true`, `decodeSnapshot(previous, packet)` applique les messages `patch` entre les états complets. Sur Écho jouée par l’IA, les 6 162 états décodés étaient identiques aux originaux. Les données JSON représentaient 3,63 Mo contre 24,33 Mo en état complet, soit 85 % de moins hors transport.
- **Duel local à huit clients.** `node --test tests/duel-network.test.js` a validé un duel complet entre deux équipages de quatre clients WebSocket simultanés. Au Belvédère, A a validé 2 disques sur 2 en 29,23 s de simulation, B aucun. Le serveur a refusé un poste déjà occupé. Après le premier tir, l’IA a repris le chargement HE pendant la déconnexion du chargeur A. Celui-ci a rejoint sa place avant le dernier tir. Les huit clients ont reçu le même verdict et le même temps final.
- **Portée.** Ce test utilise des commandes scriptées sur une machine locale. La latence Internet, la charge de plusieurs salles et les performances de huit navigateurs avec rendu 3D restent à mesurer.
