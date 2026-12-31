# React Wordle : proposition d'amélioration pour le portfolio

Écrite le 30 décembre 2026, après lecture du code de `stable` (`0e6c138`) et des parties jouées sur le composant d'origine.

## Constats

Critère : un recruteur, un client ou une agence ouvre le lien et décide en deux minutes.

| # | Constat | Preuve |
|---|---|---|
| C1 | **C'est un clone de plus.** Même grille, mêmes tuiles vertes et ambre sur fond sombre, même nom. Rien à retenir ni à raconter. | captures du README |
| C2 | **Le nom et l'apparence exposent à un retrait.** En 2024, le New York Times a fait retirer Reactle, un clone en React, et ses quelque 1 900 copies, au titre de la marque, de la « grille 5 × 6 » et des « tuiles vertes ». | [NPR](https://www.npr.org/2024/03/13/1238142507/cease-desist-new-york-times-wordle-spin-offs), [404 Media](https://404media.co/nytimes-files-copyright-takedowns-against-hundreds-of-wordle-clones) |
| C3 | **Un visiteur qui ne lit pas le français ne peut pas jouer.** Interface et mots en français, aucune règle affichée. | lecture du code |
| C4 | **Un mot refusé s'efface sans un mot d'explication**, et des mots courants sont refusés : « mots », « beau », « avez ». | parties jouées |
| C5 | **Une partie devient impossible** : changer la longueur puis recharger charge le mauvais dictionnaire ; même la réponse est refusée. | partie rejouée |
| C6 | **Une victoire se perd au rechargement** : « Gagné » redevient « Essai : 2 ». | `hasWon == true` comparé à la chaîne `"true"` |
| C7 | **Tout le dictionnaire est dans le script** : 966 Ko (305 Ko compressés) avant le premier affichage, pour les sept longueurs à la fois. | build d'origine |
| C8 | **Les listes n'ont ni source ni licence.** Elles contiennent des noms propres (« kilpatrick », « asnieres ») ; 2 702 mots à trouver sur 13 047 ne sont pas acceptés, le tirage les saute. | `data.json`, `francais_*.json` |
| C9 | **React n'est pas utilisé comme React** : DOM modifié à la main, `createRoot` à chaque coup, `var` dans le composant, aucun test actif. | `src/App.js` |
| C10 | **Rien pour l'accessibilité** : résultat donné par la seule couleur, aucune annonce, champs de saisie factices. | `src/App.js` |

`main` contient quatre commits de décembre 2023 absents de `stable` : une réécriture en composants (`Grid`, `Restart`, `storeState`), restée en chantier. Rien à en reprendre ; la branche est conservée.

À garder : la longueur au choix, les parties à volonté, cinq essais, les statistiques des joueurs.

## L'idée : « Tamis »

**Chaque mot possible est un grain de sable. Chaque essai secoue le tamis : les mots devenus impossibles tombent. Il reste une pépite.**

Le joueur voit ce que les autres jeux de ce genre cachent : combien de mots son essai a éliminés (1 170 → 84 → 6 → 1). Cela se comprend sans lire le français, cela donne envie de rejouer, et cela montre un vrai calcul fait en direct dans le navigateur.

## Ce que je change, par ordre de valeur

1. **Le tamis.** Une bande en haut de l'écran contient un grain par mot possible. À chaque essai, les grains éliminés tombent derrière le plateau jusqu'en bas de la page. Le nombre restant s'affiche. Le dernier grain devient une pépite d'or.
2. **Une identité propre.** Eau de rivière couleur jade, sable aux couleurs de minéraux, or réservé à la vérité. La forme porte le sens autant que la couleur : lettre bien placée, **pépite carrée** en or ; mal placée, **galet rond** bleu nuit ; absente, **trou** par où elle est tombée. Police Bricolage Grotesque (OFL), dont la largeur variable s'adapte aux mots de 4 à 10 lettres. Aucun vert ni jaune sur fond noir.
3. **Jouable par tous.** Interface en français ou en anglais selon le navigateur, et mots dans les deux langues, à changer d'un clic.
4. **Un coup de main.** Quand il reste 12 mots ou moins, « Ouvrir le tamis » les affiche ; la partie est alors comptée comme aidée. Même un visiteur qui ne connaît pas la langue peut finir.
5. **Des mots sourcés.** Mots à trouver tirés de Lexique 3.83 (CC BY-SA 4.0), par fréquence dans les sous-titres ; mots acceptés tirés de Grammalecte 7.7 (MPL 2.0) ; anglais tiré de SCOWL (licence permissive). Mots insultants exclus du tirage. Orthographe accentuée affichée à la fin.
6. **Reprise fiable** : partie rechargée à l'identique, statistiques existantes (`wordle-stats`) reprises.
7. **Retours** : message clair sur un mot refusé, son de sable synthétisé (coupé par défaut ou d'un clic), vibration, animations réduites si le système le demande.
8. **Accessibilité** : annonces pour lecteur d'écran, clavier complet, contrastes AA, formes lisibles sans couleur.
9. **Code** : Vite, React 19, TypeScript ; règles pures et testées, un `useReducer`, dictionnaire chargé à la demande pour une seule longueur et une seule langue.
10. **Fin de partie** : parcours du tri (1 170 → 84 → 6 → 1), à copier en texte sans carrés de couleur, et bouton de nouvelle partie.

## Ce que j'écarte

- **Mot du jour, séries, comptes** : c'est le modèle du New York Times, et cela demanderait un serveur pour un classement.
- **Conseil du meilleur mot** : il jouerait à la place du joueur.
- **Physique réaliste des grains** : coûteuse au téléphone ; une chute calculée suffit.
- **Reprendre `main`** : même modèle d'état que `stable`.
- **Renommer le dépôt ou l'adresse** : décision d'Axel. Le jeu change de nom, le dossier `/react-wordle/` reste.

## Comment prouver que c'est mieux

- Captures avant et après : accueil, partie, fin, téléphone.
- Poids transféré avant de jouer, délai d'affichage, score d'accessibilité, sur les deux builds de production.
- Cadence pendant la chute des grains, processeur ralenti × 4.
- Tests des règles : lettres répétées, accents, mot refusé, victoire au dernier essai, reprise, statistiques, listes (chaque mot à trouver est accepté, aucun mot exclu).
- Partie gagnée et perdue sur le build de production, au clavier et au tactile émulé, sans erreur console.

## Relecture par Fable et arbitrages

Verdict de Fable : bonne idée, mais les dix premières secondes sont vides, et un anglophone ne peut pas provoquer la chute sans connaître un mot.

**Retenu**

- **Un grain est un mot, et cela se voit.** À l'ouverture, de vrais mots tombent dans le tamis et y deviennent des grains. Les grains grossissent quand ils se raréfient.
- **« Secouer au hasard »** joue un mot à la place du visiteur : la chute est à un clic, sans parler la langue. Le premier coup est libre ; ensuite la partie sort des statistiques.
- **L'or ne sert qu'au mot trouvé.** Dans le jeu d'origine, le jaune veut dire « mal placé » : l'or pour « bien placé » se lirait de travers. Les états passent en encre : carré plein, rond cerclé, trou. Le fond passe du jade au bleu d'eau.
- **Légende des trois formes** visible avant le premier essai.
- Libellé « mots possibles ». Un mot accepté mais hors tirage se joue sans remarque.
- Mots à trouver chargés d'abord, formes acceptées ensuite. Crédits dans le jeu, licences livrées avec les listes. Titre, métadonnées et README débarrassés de la marque.
- **Abandonnés** : vibration, copie du parcours en texte.

**Rejeté**

- **Repousser l'anglais.** Le portfolio est en anglais, et la seconde liste sort du même script.
- **Six essais à 4 et 5 lettres.** À 5 lettres, ce serait la « grille 5 × 6 » revendiquée par le New York Times. Un joueur simulé, qui tire toujours un mot encore possible, gagne en cinq essais 84 % des parties à 4 lettres, 94 % à 5, 99 % à 6 et au-delà. Cinq essais partout, et l'aide pour les cas durs.
- **Retirer le son.** Il reste, synthétisé et coupé par défaut.

**Précisé après simulation**

- La longueur par défaut est 6 : c'est là que le tri dure plusieurs essais. À 10 lettres, un seul essai laisse en médiane 2 mots.
- L'aide « Ouvrir le tamis » s'ouvre à 8 mots, pour tenir sur un téléphone, et sort la partie des statistiques.
- Le réglage minimum et maximum devient une longueur unique, de 4 à 10. Chaque longueur garde sa partie en cours.

## Résultat

Mesures du 30 décembre 2026, builds de production, même Chrome. Chargement en 390 × 844, réseau bridé (150 ms, 1,6 Mbit/s), processeur ralenti × 4, sans cache, trois passages.

| | Avant | Après |
|---|---|---|
| Premier affichage | 2,1 s | 0,9 s |
| Transféré à l'ouverture, dictionnaire compris | 306 Ko | 160 Ko |
| Infractions axe-core, accueil et partie | 5 et 6 règles, dont 2 critiques | 0 |
| Tests | aucun actif | 37 |
| Failles `npm audit` | 81, dont 5 critiques | 0 |

Chute des grains : 60 images par seconde ; processeur ralenti × 4, médiane 16,7 ms et 95e centile 33 ms. Contrastes du texte : 6,7 à 14,6.

Captures dans [`captures/`](./captures) : mêmes moments, avant et après.

Une relecture neuve du code a trouvé dix défauts, corrigés, dont trois sérieux : statistiques recomptées en changeant de longueur, Entrée qui réactivait le dernier bouton cliqué, mot joué deux fois pendant le chargement du dictionnaire.

Restent à juger en main : un vrai téléphone, un vrai lecteur d'écran, le son, et le test des dix secondes par quelqu'un qui ne connaît pas le projet. En paysage sur téléphone, la page défile.

## Seconde direction artistique (31 décembre 2026)

Retour d'Axel : l'idée du tamis plaît, mais la direction artistique et l'animation font « cheap ». Constats : tamis réduit à trois traits, cailloux de couleurs égales posés sur une grille, aucun contact ni ombre, grand vide sur ordinateur.

- **Un vrai objet** : tamis en hêtre cintré, toile métallique tissée, lumière de studio et ombres portées, rendus par three.js. Tout est modelé dans le code, sans fichier externe.
- **Une vraie physique**, écartée à tort au départ : les grains s'entassent, sont secoués, passent la toile et roulent. Elle est écrite pour le jeu, dans `src/sieve/sand.ts`.
- **Le tas** : sur ordinateur, le tamis occupe la moitié gauche et les mots éliminés s'entassent dessous. Survoler un grain tombé montre son mot.
- **Les mots se lisent pendant la chute**, le nombre décroît en même temps, et la pépite tourne à la victoire.
- **Couleurs** : surtout du quartz, quelques minéraux sombres. L'or reste réservé au mot trouvé.

Mesures, mêmes conditions que plus haut (elles remplacent les lignes correspondantes) :

| | Avant | Première version | Maintenant |
|---|---|---|---|
| Premier affichage | 2,1 s | 0,9 s | 1,0 s |
| Transféré à l'ouverture | 306 Ko | 160 Ko | 311 Ko, dont 150 pour la 3D, chargée après l'affichage |
| Tamis visible | – | 0,9 s | environ 2,4 s |

Chute de 1 445 grains : 60 images par seconde sur ordinateur ; processeur ralenti × 4, trois passages : médiane 17 ms, 95e centile de 33 à 83 ms. Le son suit la secousse, mais n'a pas été jugé à l'oreille. Aucune infraction axe-core, 40 tests. Sans WebGL, le jeu se joue sans le tamis.

## Adresse

Le 31 décembre 2026, Axel a décidé de renommer le dépôt en `tamis`. Le jeu est publié sur https://tolexia.github.io/tamis/. L'ancienne adresse du site ne redirige pas ; celle du dépôt, si, tant qu'aucun nouveau dépôt ne reprend le nom `react-wordle`.
