# Lumière et streaming · 0.14.0

Dans **Paramètres → Rendu 3D**, choisir **Cinéma** ou **Auto** et garder **Lumière avancée** activée. Le changement s'applique sans recharger la partie. Les profils Économie et Équilibré gardent leur image de la 0.13.

![Phares du Bélier de nuit, sans puis avec la lumière avancée](images/lumiere-nuit-014.jpg)

![Char sous la pluie, sans puis avec les reflets dans les flaques](images/lumiere-pluie-014.jpg)

## Ce que le jeu utilise

IRON CREW tourne dans le navigateur avec WebGL 2. Lumen, Nanite et World Partition appartiennent à Unreal Engine et n'y fonctionnent pas. Le tableau donne la technique écrite pour ce jeu et ce qu'elle ne sait pas faire.

| Référence | Dans IRON CREW | Limite |
| --- | --- | --- |
| Lumen, lumière indirecte | Rebond diffus tracé dans l'image, accumulé d'une image à l'autre. Le plafonnier éclaire le toit, le sol éclairé renvoie sa couleur. | Une surface hors de l'image n'éclaire rien. Un seul rebond. |
| Lumen, reflets | Le char, les arbres et les feux se reflètent dans les flaques et l'estuaire. | Ce qui est hors de l'image ne se reflète pas. Le ciel reste une approximation. |
| Brouillard volumétrique | Faisceaux des phares et rais de soleil découpés par les ombres, selon la brume du secteur. | Ombres précises sur 36 m autour de la caméra. Les fumées gardent leurs images planes. |
| Streaming de textures | Les panneaux et enseignes sont chargés 90 m avant leur zone d'affichage et libérés 260 m après. | Les matières communes et la géométrie restent en mémoire. |
| World Partition | Décor déjà découpé en cellules de 240 m depuis les versions précédentes. | Le secteur entier est construit au chargement. |
| Exposition, halo, occlusion | Déjà présents, inchangés. | [Détails](TECHNIQUES_RENDU.md) |

## Mesures

Mémoire de textures demandée à WebGL, du garage au dernier objectif (`scripts/check-streaming.cjs`, 320 × 180) :

| Secteur | Départ | Fin de route sans libération | Fin de route avec | Écart |
| --- | ---: | ---: | ---: | ---: |
| Val d'Orne | 170,5 Mio | 192,5 Mio | 148,6 Mio | −23 % |
| Cimes de Sagne | 164,3 Mio | 185,4 Mio | 141,8 Mio | −24 % |
| Delta des Forges | 171,5 Mio | 191,9 Mio | 149,3 Mio | −22 % |

Après un aller-retour, l'image du départ présente le même écart avec et sans libération (0,719 sur 255 dans l'Orne). Cet écart vient donc du vent dans l'herbe.

La lumière avancée ajoute quatre tampons à demi-résolution, soit environ 16 Mio en 1 920 × 1 080. En rendu logiciel, une image demande 25 à 45 % de temps en plus. **Ce chiffre ne prédit pas le coût sur une carte graphique**, qui reste à mesurer.

## Si l'image ralentit

Avec **Résolution adaptative**, le jeu réduit les effets par paliers en même temps que la résolution : 4 rayons et 20 pas au départ, puis 2 et 12, puis 1 et 8. Sous 76 % de résolution, la lumière avancée s'arrête.

## Écarté pour l'instant

| Technique | Raison |
| --- | --- |
| Maillages virtuels de type Nanite | La géométrie occupe environ 13 Mio. Ce n'est pas le facteur limitant mesuré. |
| WebGPU et lancer de rayons matériel | Demande un second moteur de rendu. WebGL 2 ne donne pas accès au matériel de lancer de rayons. |
| DLSS, FSR 3, XeSS | Non accessibles depuis une page WebGL 2. |
| Ombres en cascade | Une seconde carte d'ombre redessinerait une grande partie du décor. À décider après mesure sur GPU. |
| Nuages volumétriques | Le ciel actuel a déjà une profondeur peinte. Coût élevé pour une vue surtout au sol. |

## Reproduire

```sh
node --test tests/rendering-tiers.test.js
IRON_SHOTS=/tmp/lumiere node scripts/check-light.cjs
MAP_ID=orne node scripts/check-streaming.cjs
MAP_ID=orne TEMOIN=1 node scripts/check-streaming.cjs
```

Le premier contrôle visuel compare cinq cadrages avec et sans effets. Il refuse une erreur WebGL, un pixel éteint, un effet invisible ou une exposition déplacée. Le second refuse une traînée en roulant et un décor modifié au retour. Playwright et Chromium sont nécessaires.

Aucun essai n'a encore eu lieu sur une carte graphique physique ni sur un téléphone.

## Sources

Choix guidés par le dépôt central [Skills-NextGenContextualTech](https://github.com/darknigthmare/Skills-NextGenContextualTech/tree/29c1fd21d430649046e69db09870a5fd6901d7f8/nextgen-contextual-tech), révision `29c1fd2`. Le code est propre à IRON CREW. Aucun code des autres jeux n'a été copié.
