# Convoi Aurore et entretien du Bélier · 0.8

![Aurore depuis le poste du conducteur dans les Cimes](images/aurore-08.jpg)

Cette vue provient du jeu dans Chromium, en mode Cinéma. **V** au poste du conducteur affiche la caméra fixée à l’arrière du Bélier. Le camion suit le même état de simulation dans la vue arrière, le monde, le son et la relecture.

## Une sortie guidée

1. Dans **Jouer en solo** ou **Coopération**, choisissez **Convoi Aurore** et un secteur. Pour la première sortie en solo, prenez le poste de **chef de char** et donnez le départ avec **O**. Le pilote IA prend le volant. Le délai de mission est de 24 minutes.
2. Le camion quitte le hangar après 30 m de progression vers le nord. **M** affiche son écart et sa vitesse. **B** indique au conducteur IA la préférence pour la fourche suivante. Le camion conserve la voie engagée. Au-delà de 125 m de séparation, Aurore appelle. **L** ralentit le pilote IA. Une seule rupture est comptée jusqu’au retour à moins de 55 m.
3. Immobilisez le Bélier à moins de 30 m du fanion de chaque halte. Laissez Aurore s’arrêter à proximité. Ouvrez l’écoutille avec **F**, observez quatre secondes et confirmez par **Espace**. À la halte suivante, désignez les trois disques mobiles au tireur.
4. Au troisième fanion, attendez le message de regroupement puis confirmez la première livraison avec **Espace**. Si le siège du chef est libre, l’IA confirme. Le chargement demande huit secondes sans bouger. Repartir trop tôt impose de recommencer.
5. Après les deux disques fixes du quatrième arrêt, **R** déclenche une réparation de huit secondes. Le chef peut aussi accepter de continuer au ralenti avec **Espace**. À la cinquième halte, validez deux vagues de disques en 75 s. Confirmez le dernier transfert au dépôt, comme au premier.
6. Le bilan indique le nombre de livraisons et de ruptures de contact. Pour obtenir **En colonne**, terminez avec les deux livraisons et aucune rupture. Une séparation rattrapée permet toujours de terminer.

L’escorte se joue sur les trois secteurs existants. La campagne compte désormais six scénarios, soit dix-huit combinaisons de mission et de secteur. Aurore est un véhicule d’accompagnement simulé sur les routes. Son conducteur suit les voies et attend les regroupements. Il ne conduit pas librement hors piste et aucun deuxième équipage humain ne peut embarquer à son bord.

### Mesures de parcours

Bélier 04 manuel, quatre postes IA, précipitations et simulation à 60 Hz. Les distances indiquent le trajet parcouru par le Bélier. Les durées sont arrondies à la seconde.

| Secteur | Voie principale | Voies secondaires |
| --- | --- | --- |
| Val d’Orne | 5 368 m · 10 min 53 s | 6 149 m · 12 min 12 s |
| Cimes de Sagne | 5 771 m · 11 min 35 s | 6 830 m · 13 min 21 s |
| Delta des Forges | 5 850 m · 11 min 41 s | 6 673 m · 13 min 04 s |

Pour une sortie nettement plus longue, [Longue Veille](GRANDS_SECTEURS.md) parcourt 20 à 24 km avec retour à la base.

## Parc et continuité de campagne

**Carrière → Parc** sépare le Bélier 04 et le 04 A. Les carnets commencent avec les sorties solo de la 0.8. Ils comptent le temps à chaque poste, les kilomètres, les interventions et l’état des trois composants. Le temps à pied est exclu. Une victoire après reprise remplace le bilan d’échec de la même sortie encore présente dans le journal des 24 dernières sorties.

**Inspecter à pied** permet de faire le tour du char avec **ZQSD** ou **WASD**. Placez-vous devant le char pour la radio, sur un flanc pour les chenilles ou à l’arrière pour le moteur. Utilisez **R** puis attendez cinq secondes. Le carnet enregistre chaque pièce terminée. **Échap → Retour au parc** ramène aux deux fiches. Le **Garage** du menu principal reste accessible pour les pannes d’exercice.

Dans **Paramètres**, l’option **Conserver l’usure en campagne solo** est désactivée initialement. Une fois activée, elle s’applique au départ d’une nouvelle mission de campagne solo. Reprendre une mission restitue l’état du point de sauvegarde. Les exercices sur mesure, l’académie et les parties réseau restent indépendants des carnets. Le profil reste dans le stockage local du navigateur. Les adresses de jeu et les fichiers HTML distincts peuvent avoir des stockages séparés.

## Équipage, son et réseau

- **Postes.** Le moteur, les deux chenilles, le mécanisme de chargement, la tourelle et le camion sont placés par rapport à l’auditeur. La vue à pied tient compte de l’orientation et de la distance. L’ouverture de l’écoutille modifie l’exposition. Les pas et le roulement distinguent la dalle, le gravier, l’herbe, la boue et la neige.
- **Accessibilité.** Les paramètres proposent un mixage mono, les sous-titres et l’atténuation des effets pendant les messages radio. La lecture vocale utilise une voix française locale si le navigateur en dispose. Le son reste procédural, sans enregistrements de véhicules réels.
- **Reconnexion.** Le serveur réserve le poste vingt secondes à la perte de la connexion. Le même onglet tente de récupérer ce siège auprès de la même instance avec un ticket conservé en mémoire. L’IA prend le relais quand un autre membre reste connecté. Une salle vide se met en pause. Un départ volontaire libère la place. Une reprise reçoit un état complet avant les mises à jour différentielles.
- **Hébergement.** Pour une longue partie, utiliser le serveur Node fourni. Le code de groupe ne traverse ni un redémarrage ni plusieurs instances distinctes. La fonction Vercel est limitée à cinq minutes. Le jeu à pied en réseau reste local au conducteur.

## Rendu, relecture et problèmes corrigés

- Les douze galets suivent le relief simulé avec un débattement borné. Les 84 patins de chaque chenille suivent sa distance signée. Les pivots, la marche arrière et les traces tiennent compte de chaque côté. Le modèle géométrique ne simule pas chaque maillon comme corps rigide.
- La relecture conserve une copie des données qui changent. Sur Longue Veille dans l’Orne, après 180 s à 20 Hz, ses 1 201 images conservent 226 objets de cible distincts et 97 tableaux. La copie systématique représentait 28 824 objets de cible et 1 201 tableaux. Ce comptage mesure les références retenues dans ce scénario. Voir `tests/recorder.test.js`.
- Si le pilote dépasse un fanion de 150 m, Aurore attend en amont et le pilote peut revenir valider l’arrêt. Les changements de voie en pleine fourche ne déplacent plus le camion vers la chaussée voisine.
- Une révision préventive respecte l’état de la pièce pendant le travail. À pied, **R** vise le composant observé. À bord, la demande porte sur le composant le plus usé. En mission, l’entretien préventif démarre sous 95 %.
- Une défaite conserve le point de sauvegarde manuel. Une victoire libère les emplacements de la même sortie. Des champs illisibles dans les données du véhicule, les cibles ou la radio ne doivent plus bloquer le briefing. Le chargement du profil conserve les rubriques exploitables d’un carnet partiellement endommagé.
- Lorsqu’une partie réseau se termine alors que le joueur consulte le menu, le bilan peut s’afficher directement depuis la réception de l’état final. Les trames répétées n’ajoutent aucun doublon au journal.

## Mesure du rendu

[Intervalles et budgets](profil-08.json) mesurés avec `scripts/crew/profile.cjs`. Trois départs sur Iris au poste tireur, graine fixe, mode Équilibré à 720 × 405. Chaque départ comporte trois intervalles de chauffe et douze intervalles mesurés. Le tableau donne la médiane des trois mesures de chaque indicateur. Avec douze intervalles, le P95 au rang supérieur est le plus grand de chaque série.

| Mesure | 0.7 | 0.8 | Variation | Budget de régression |
| --- | ---: | ---: | ---: | ---: |
| Temps d’image médian | 706,85 ms | 740,30 ms | +4,7 % | +15 % |
| P95 | 1 096,0 ms | 1 055,6 ms | −3,7 % | +20 % |
| Appels de rendu médians | 100 | 96,5 | −3,5 % | +10 % |

Le rendu logiciel SwiftShader de cet environnement est trop lent pour jouer confortablement. Ce contrôle compare les soumissions d’images dans la même scène. Il ne mesure ni le débit sur GPU, ni le coût maximal d’une escorte, ni la mémoire vidéo. Le maximum de tas JavaScript observé aux relevés des trois départs était de 74 Mio en 0.7 et 52 Mio en 0.8. Ces relevés brefs dépendent du ramasse-miettes.

## Vérifications de la version 0.8

La suite Node compte 240 tests réussis. Les deux parcours de validation étendue ont terminé 72 simulations de campagne à 60 Hz et 192 exercices à 20 Hz. Chaque passage couvre trois secteurs et les deux variantes du Bélier sous précipitations. Sur Aurore, les douze sorties IA ont abouti avec deux livraisons, neuf disques validés et aucune rupture. Ces essais utilisent des équipages simulés. Une partie complète avec quatre joueurs humains sur Internet reste à valider.

## Reproduire les essais

Avec Node.js 22.12 ou ultérieur, utiliser `npm ci`, puis les commandes suivantes.

```sh
npm test
node scripts/check-crew.mjs
node scripts/check-crew.mjs --branch
npm run portable:collection
npm run build:vercel
npm run build
```

Les trois contrôles complémentaires utilisent Playwright disponible dans l’environnement de test et Chromium. Définir `CHROMIUM` si le navigateur système est utilisé.

```sh
node scripts/check-fleet.cjs
node scripts/check-reconnect.cjs
node scripts/check-audio.cjs
```

Le contrôle réseau provoque une coupure réelle du WebSocket local. Il injecte ensuite deux trames identiques de fin pour tester l’affichage du bilan depuis le menu. Le test du parc utilise une sauvegarde de campagne créée par simulation, puis rapproche artificiellement l’échéance pour vérifier la conservation du point de reprise.

[Les vingt propositions pour la suite](PRIORITES_08.md) détaillent le travail restant, dont le débarquement répliqué et l’audit d’un premier véhicule historique jouable.
