# Maquettes — écrans Must (DOC-07)

Un seul fichier : [`ecrans-must.html`](ecrans-must.html). Sept écrans, deux largeurs, aucune
dépendance externe. Les logos viennent de `../../public/brand/` ; les couleurs de
`src/app/globals.css` ; les recettes de `docs/DESIGN.md`.

## Ouvrir

```bash
# depuis la racine du dépôt
python3 -m http.server 8099 --bind 127.0.0.1
# puis http://127.0.0.1:8099/docs/maquettes/ecrans-must.html
xdg-open docs/maquettes/ecrans-must.html   # marche aussi en ouverture directe
```

La barre du haut change d'écran et bascule entre « Bureau » (1100 px) et « Mobile 375 ».

## Contenu

| Écran | Stories | Rôle à l'écran | Ce que la maquette tranche |
| --- | --- | --- | --- |
| 1. Connexion | LIT-01 | — | Reprise de l'écran livré : référence de style pour les six autres |
| 2. Comptes et rôles | LIT-02, LIT-03 | Administrateur | Création inline, matrice « ce que voit chaque rôle », avertissement sur le délai du jeton |
| 3. Catalogue | LIT-07 | Tous | Cinq filtres, compteur de résultats et durée, état vide rédigé |
| 4. Formulaire matériel | LIT-04, LIT-05, LIT-06 | Administrateur | Ordre des champs = §3.1 du cahier des charges, référentiels en listes fermées |
| 5. Fiche matériel | LIT-13, LIT-16, LIT-20 | Tous (historique interdit aux invités) | Trois actions, historique non modifiable, étiquette QR et signalement sur la même page |
| 6. Stock des composants | LIT-08, LIT-09, LIT-15 | Administrateur | Seuil affiché à côté de la quantité, sortie refusée, alerte après mouvement |
| 7. Emprunts | LIT-10, LIT-11, LIT-12 | Membre et responsable d'équipe | Chevauchement refusé à la demande, motif de refus obligatoire, retour « en panne » |

## Vérifications faites

Mesuré dans Chromium sur le fichier servi en local :

- 7 écrans × 5 largeurs (360, 390, 665, 985, 1440 px) : aucun débordement horizontal, `scrollWidth == clientWidth` partout.
- 466 nœuds de texte : 0 paire texte/fond sous le seuil WCAG AA (4,5:1 ; 3:1 pour le grand texte).
- Tableaux larges : défilement horizontal confiné dans `.tbl`, jamais la page entière.
- Le sur-titre orange a été retiré : orange sur blanc = 2,85:1. L'accent passe par un filet orange, le texte reste navy.

## Ce qui n'est pas fait

- Relecture par Mokrane (critère d'acceptation de DOC-07).
- Rendu réel sur téléphone, hors navigateur de bureau.
- Les états de chargement ne sont pas maquettés : ils sont décrits dans `docs/DESIGN.md`.
- Le QR est un aplat, pas un code généré : il sera produit à l'impression (LIT-20).

## Décisions que les maquettes rendent visibles

1. **Qui valide un emprunt et jusqu'où** : le filtre « équipe Capteurs » de l'écran 7 suppose qu'un
   responsable ne voit que son équipe. À confirmer avec `docs/conception/roles-permissions.md` (écart LIT-19).
2. **Journal et tableau de bord** absents du menu tant que LIT-21 et LIT-22 ne sont pas au sprint.
3. **Étiquette QR** : l'impression sort du navigateur (PDF prêt à coller), pas d'un service externe.
