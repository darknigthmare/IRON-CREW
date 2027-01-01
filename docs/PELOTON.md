# Jouer en peloton, descendre du char et parler à l’équipage

La version 0.9 permet à deux équipages de s’exercer sur le même terrain. Le texte fonctionne dès l’embarquement. **L’écoute et le microphone sont désactivés au départ.**

## Réunir les deux chars

1. Sur le même serveur, ouvrez **Coopération → Créer**. Sélectionnez **Peloton · Deux chars**, le secteur, les conditions, le blindé et votre poste. Vous embarquez dans le char A.
2. Ouvrez **Échap → Copier** et partagez le code à cinq caractères avec vos partenaires. Le char B attend devant le hangar, décalé à droite. Sa livrée diffère de celle du char A.
3. Chaque partenaire ouvre **Coopération → Rejoindre**, saisit le code, choisit **Peloton · A** ou **Peloton · B**, puis une place libre. Le serveur vérifie la disponibilité au moment de monter. Il faut quitter le groupe et le rejoindre pour changer de char.

Le Bélier 04 accueille quatre personnes par char, le 04 A trois. L’IA occupe les postes libres. Chaque équipage choisit son itinéraire dans **M → Itinéraire libre**. Le chef peut commander la marche ou la halte du pilote IA avec **O**. Sur un passage étroit, convenez de l’ordre de passage par l’interphone. En cas de contact, immobilisez un char et faites reculer l’autre.

Le peloton est un mode du terrain d’essai. Les deux chars partagent le relief, les obstacles et les contacts entre caisses. Chaque équipage garde ses cibles, ses stocks et ses commandes. Les contacts arrêtent le mouvement sans simuler la déformation ni le transfert d’énergie. Il n’y a ni tir destructeur entre les chars ni campagne commune. Le duel chronométré conserve ses deux parcours séparés.

## Intervenir à pied

| Commande | Effet |
| --- | --- |
| **E** à l’arrêt | Descendre si l’un des flancs est dégagé. Chaque équipier conserve son poste. |
| **ZQSD** ou **WASD**, **Maj** | Marcher ou courir. Glisser sur la vue pour regarder et orienter la marche. |
| **R** près de son char | Contrôler le moteur à l’arrière, les chenilles sur le côté ou la radio à l’avant. En cas de panne, rejoindre le composant concerné. |
| **E** après intervention | Remonter à moins de 5,6 m du centre du char. Les changements de poste redeviennent possibles à bord. |

Le serveur calcule le déplacement et vérifie la proximité de la pièce. Les partenaires voient l’équipier marcher et sortir sa clé. Le contrôle d’une pièce saine dure 1,5 s. Une intervention sur une pièce usée peut prendre davantage de temps. **Le char reste immobilisé tant qu’un équipier est dehors**, même si l’IA reçoit un ordre de départ. Le second char peut toujours circuler.

## Écrire, écouter et parler

- **Échap** ou **M** ouvre l’interphone texte. En peloton, les deux équipages reçoivent les messages précédés de `[A]` ou `[B]`. La carte affiche les six dernières lignes du journal radio, annonces du jeu comprises. L’ouverture du menu laisse la partie avancer.
- **Activer l’écoute** permet d’entendre les partenaires sans ouvrir le micro. Revenez en jeu puis maintenez **P** ou le bouton tactile **Parler**. Autorisez le microphone si le navigateur le demande. Si vous avez relâché la commande pendant cette demande, appuyez de nouveau pour transmettre.
- **Relâchez** pour couper le micro. Chaque émission est limitée à 45 secondes. La pause locale, la perte de focus ou une coupure réseau interrompent aussi la capture. **Couper le vocal** désactive également la réception. Réactivez l’écoute après reconnexion. La lecture vocale des messages écrits dans les paramètres est une fonction distincte.

À bord, la voix relie le groupe quelle que soit la distance entre les deux chars. Dès qu’une personne de l’échange se trouve à pied, la voix s’atténue au-delà de 4 m et devient inaudible à 24 m. Entre l’intérieur et l’extérieur, le niveau maximal descend à 65 %. Cette approximation utilise la distance horizontale, sans calcul des murs ni du relief. Le texte reste disponible à toute distance. En duel, les échanges restent séparés par équipe.

## Reprise et confidentialité

En cas de coupure, gardez le même onglet ouvert. Le serveur réserve le poste pendant **20 secondes**. À bord, l’IA peut assurer la relève. À pied, la position reste réservée et le frein de sécurité reste actif. La reprise restaure l’état courant, y compris l’outil si le travail continue. Quitter volontairement libère la place. Après expiration, rejoignez le groupe avec son code et choisissez un poste libre.

Partagez le code uniquement avec des personnes de confiance. Il permet de consulter les places et de rejoindre le groupe. Le serveur reçoit les indicatifs, commandes, positions, textes et trames vocales. Il relaie la voix aux destinataires ayant activé l’écoute et ne l’enregistre pas. Le flux vocal ne bénéficie d’aucun chiffrement de bout en bout. Les destinataires peuvent enregistrer ce qu’ils entendent. Évitez les informations sensibles.

Pour le micro, utilisez **HTTPS** avec WebSocket sécurisé ou **localhost** et un navigateur compatible avec `getUserMedia` et `AudioWorklet`. Une adresse HTTP du réseau local peut empêcher la capture. Le fichier HTML hors ligne ne fournit aucun serveur. Pour une séance longue, utilisez [le serveur Node persistant](../README.md) et la route `/crew`. Un groupe vide reste suspendu quinze minutes en mémoire. Un redémarrage efface les groupes. Sur Vercel, `/api/crew` dépend de l’instance qui détient le groupe et chaque connexion est limitée à cinq minutes.

## Vérifications

- `node --test tests/platoon.test.js tests/voice.test.js tests/reconnect.test.js` vérifie les huit connexions WebSocket, les contacts, la relève IA, la reprise à pied, la portée, la séparation des groupes et l’arrêt du micro après une permission tardive.
- `CHROMIUM=/usr/bin/chromium node scripts/check-platoon.cjs` utilise Playwright et Chromium installés séparément. Le test ouvre un char en WebGL et un deuxième client de réception. Il vérifie l’écoute seule, le maintien de **P**, la réception du flux, l’arrêt de la capture, la descente et le travail à pied. Chromium fournit un microphone fictif.
- Pour vérifier la portée à l’oreille, éloignez le char B de plus de 24 m. Parlez depuis les deux cabines, puis descendez de A. La voix doit disparaître côté B jusqu’au rapprochement. Les tests automatisés ne mesurent ni l’intelligibilité sur un micro physique ni la capacité d’un serveur public sous charge.
