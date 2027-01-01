# Renault FT canon · Essai à deux postes

Dans le musée, choisir **Renault FT canon · 37 mm SA 18** puis **École du FT**. Le bouton **Essai de vitesse** ouvre la [piste de mesure](MOBILITE_012.md). La visite reste accessible par `#musee/renault-ft`. L'essai nécessite le GLB livré avec la collection, également inclus dans l'archive HTML du musée complet.

## Parcours

Un joueur alterne entre les deux postes du char. Les deux rôles partagent la même caisse et la même orientation de tourelle. Il s’agit d’un exercice local indépendant de la campagne et du réseau.

1. Au poste **1 · Pilote**, franchir la porte 1. S’arrêter dans le cercle jaune.
2. Passer au poste **2 · Chef**. Le pilote immobilise le char. Tourner la tourelle jusqu’au fanion bleu à droite. Maintenir **Observer** pendant 1,5 s en gardant la direction.
3. Reprendre le poste de conduite. S’orienter vers la porte 2 à gauche, la franchir et immobiliser le véhicule dans le cercle blanc. Les piquets arrêtent la caisse. Dégager les chenilles en reculant après un contact.
4. Le bilan affiche le temps, la distance et les contacts. **R** relance le parcours et **Échap** ramène à la fiche du véhicule.

| Commande | Conducteur | Chef de char |
| --- | --- | --- |
| Z / S ou ↑ / ↓ | Avancer / reculer | Frein de stationnement automatique |
| Q / D ou ← / → | Virer en roulant | Tourner la tourelle |
| Espace | Freiner | Observer |
| 1 / 2 | Changer de poste | Changer de poste |
| V | Vue extérieure | Vue extérieure |
| Glisser sur l’image | Regard libre | Regard libre |

En vue intérieure, le regard peut quitter l'axe du poste. La direction du relevé suit la tourelle. Sélectionner à nouveau le poste pour recentrer le regard. Les commandes à l’écran permettent de conduire au tactile.

## Variante, sources et limites

L’essai réutilise le modèle du musée `public/models/renault-ft.glb`, sa livrée et ses compartiments. La fiche de référence est dans `assets/vehicles/catalog.json`, entrée `renault-ft`. Le modèle représente un FT français de 1918 à canon de 37 mm SA 18. Le choix de la tourelle conique Girod reste une hypothèse de représentation.

- Le [Manuel pratique du char Renault de Goutay](https://archive.org/details/manuel-pratique-du-char-renault-goutay/page/n8/mode/2up), pages 7–8 et 18–23, documente la variante canon, une masse de 6,7 t, la voie de 1,40 m, les axes distants de 2,80 m, les patins de 340 mm et le train de roulement. Les 32 maillons de chaque côté suivent le contour défini dans `scripts/vehicles/renault.py`.
- La [fiche du Tank Museum](https://tankmuseum.org/tank-nuts/tank-collection/renault-ft-17) documente la répartition des deux hommes. Son exemplaire porte une mitrailleuse. Le choix du canon et les dimensions générales s’appuient aussi sur la [notice de la famille FT](https://en.wikipedia.org/wiki/Renault_FT) citée dans le catalogue.
- Les caméras utilisent les points `SOCKET_driver` et `SOCKET_commander` d'origine du GLB. Les hauteurs des yeux, les dégagements et les dimensions intérieures sont estimés. La rotation reprend `PIVOT_TURRET`. Le poste du chef suit ce pivot, celui du conducteur demeure dans la caisse.
- La marche avant est plafonnée à 1,94 m/s, soit environ 7 km/h. La cour d’essai, la marche arrière, la vitesse de rotation, la réponse des commandes, les distances de freinage et les tolérances de relevé sont des choix de conception. Les enveloppes de collision simplifient les volumes. L’exercice ne reconstitue ni une procédure historique ni le tir au canon. Le chef effectue ici une observation. L’articulation des patins est visuelle, le contact avec la piste est calculé au niveau de la caisse.

## Vérification

Les tests de `node --test tests/ft-course.test.js` contrôlent le parcours, les refus de progression et les ancrages du GLB. Avec Playwright et Chromium installés séparément, `CHROMIUM=/usr/bin/chromium node scripts/check-ft.cjs` exerce le chargement du modèle, les deux postes, la vue extérieure, l’épreuve et le retour au musée. La variable `FT_SHOTS` peut contenir le répertoire de captures.
