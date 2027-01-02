# Lumière de bord et portraits

Le rebond, les faisceaux et les reflets ajoutés ensuite sont décrits dans le [guide 0.14](LUMIERE_014.md).

Dans **Paramètres → Rendu 3D**, le profil **Cinéma** active la mesure d’exposition et la diffusion des hautes lumières si WebGL 2 propose `EXT_color_buffer_float`. Le jeu conserve le rendu direct sur les profils Économie et Équilibré et si cette extension manque.

## Voir les équipiers

En solo, ouvrir le mode photo ou le replay. Le sélecteur de caméra propose la vue subjective de chaque poste et une rubrique **Portraits**. Les portraits suivent la caisse ou la tourelle, y compris le mouvement du chef dans l’écoutille. Le Bélier 04 A conserve ses trois titulaires. La caméra ne modifie ni les commandes ni l’occupation des sièges.

Faire glisser l’image pour changer d’angle. Un double clic recentre la vue intérieure. La molette règle le champ de vision depuis un poste et la distance en vue extérieure. En HDR, la correction va de −1,5 à +1,5 EV. Un EV positif double le signal avant la compression des hautes lumières. La capture PNG et la sortie écran restent en sRGB.

## Rendu en mission

Les plafonniers à grille du conducteur, du tireur et du chargeur manuel signalent l’état du véhicule, y compris en Économie. Ils prennent une teinte rouge orangée pendant un incident et reviennent progressivement à l’ambre pendant la réparation. Ils ne clignotent pas. Une seule source ponctuelle éclaire le poste actif en Équilibré et Cinéma. Elle suit le diffuseur de la cabine ou le poste du chef. L’ouverture du toit laisse les postes inférieurs éclairés.

Le profil Cinéma traite quatre échantillons de la scène linéaire par pixel d’une image réduite au quart de chaque dimension. Dans cette image RGBA8, les couleurs conservent les reflets intenses et le canal alpha contient le logarithme de la luminance. Trois niveaux de détail diffusent les reflets. Une moyenne pondérée autour du regard estime l’exposition et deux textures d’un pixel alternent sur le GPU pour conserver son historique. Le jeu ne lit pas cet historique sur le processeur.

L’adaptation à la lumière est plus rapide que le retour vers l’obscurité. La correction automatique est plafonnée à +0,66 EV dans l’habitacle et +0,18 EV à l’extérieur ou dans une optique. La valeur de référence varie avec la météo. Les changements de poste, sauts de temps et images arrêtées recalculent directement l’exposition. Ces valeurs sont des réglages artistiques, sans étalonnage photométrique d’un blindé réel.

## Coût et vérifications

- Deux passes supplémentaires après le rendu de la scène. La première couvre environ 1/16 des pixels, la seconde un pixel. À 1 920 × 1 080, le stockage supplémentaire des couleurs représente environ 0,66 Mio avec les niveaux de détail et les deux textures 1 × 1. Cette estimation exclut les allocations internes du pilote et le tampon HDR déjà utilisé.
- Sous 84 % de résolution adaptative, l’occlusion de contact passe de 14 à 8 échantillons. La simulation et les contrôles conservent leur cadence propre.
- `node --test tests/optics.test.js` vérifie les plages d’exposition, la réinitialisation de l’historique, le repli sans HDR, les variations de l’éclairage de bord et les butées de la caméra en mode portrait. Les tests de rayons utilisent la géométrie de secours de la tête, disponible sans navigateur.
- Depuis la racine, avec Playwright disponible, lancer `CHROMIUM=/usr/bin/chromium node scripts/check-optics.cjs`. Le test utilise une scène grise contrôlée. Dans Chromium sur SwiftShader, le canal rouge mesuré pour −1, 0 et +1 EV valait respectivement 55, 80 et 122 sur 255. Three.js comptait six textures avant et après six redimensionnements et zéro après libération. Ce test contrôle le résultat du shader et la durée de vie des ressources sur cette scène. La fluidité sur GPU physique et mobile reste à mesurer.

## Projets consultés

Les liens pointent sur des révisions publiques. L’implémentation est propre à IRON CREW. Aucun code ni asset de ces jeux n’a été importé.

| Projet | Technique observée et adaptation | Droits consultés |
| --- | --- | --- |
| [Nexus of Torment](https://github.com/darknigthmare/nexus-of-torment/blob/fe388b7fea2d0436e7cd7f5ab7090bfb312c4b31/docs/TECHNICAL.md#L62-L80) | Occlusion et halos selon le profil de rendu. Le budget des contacts suit ici la résolution adaptative. | [MIT](https://github.com/darknigthmare/nexus-of-torment/blob/fe388b7fea2d0436e7cd7f5ab7090bfb312c4b31/LICENSE) |
| [Dead Ground](https://github.com/darknigthmare/Dead-Ground/blob/556d3915058231d9c0a530864589a9e7ca5dabab/src/immersive-gl.js#L205-L292) | Extraction des hautes lumières et composition HDR. Une pyramide commune fournit ici le halo et la mesure d’exposition. | [MIT avec exclusion des données Google Maps](https://github.com/darknigthmare/Dead-Ground/blob/556d3915058231d9c0a530864589a9e7ca5dabab/LICENSE) |
| [SurvivalFromTheDead](https://github.com/darknigthmare/SurvivalFromTheDead/blob/ed5694895a7d1727ce9b35db1c266853154d3e16/src/flight-effects.mjs#L73-L82) | Éclairage de cabine piloté par les incidents. Les plafonniers du Bélier donnent un retour continu sur la réparation. | Aucune licence générale identifiée à cette révision. Consultation uniquement. |
