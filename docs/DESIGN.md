# Design system — LİTAN

Source de vérité des visuels : [`public/brand/`](../public/brand/README.md). Source de vérité des
tokens : `src/app/globals.css`. Ce document explique comment on s'en sert et comment le design
s'insère dans la méthode de travail de l'équipe.

## Méthodologie

Le projet suit Scrum pour le produit et un flux DevOps pour le code. Le design suit le même rythme.

| Moment | Qui | Livrable |
| --- | --- | --- |
| Sprint planning (mardi) | Mokrane présente les stories, Kara montre les maquettes du sprint | périmètre accepté |
| Pendant le sprint | Kara maquette, le développeur implémente | écran + PR |
| Avant la PR | auto-relecture : 375 px, clavier, états vide/chargement/erreur | capture d'écran dans la PR |
| PR | CI `verify` verte, relecture du binôme | merge |
| Review (lundi) | démo de ce qui marche | retour PO intégré au sprint suivant |

Règles :
- Aucun écran n'est codé sans maquette validée (écrans 1 à 7 en S1, les suivants au début de leur sprint).
- Une correction de design passe par une PR comme le code : pas de modification directe sur `main`.
- La Definition of Done inclut Français, responsive, Chrome/Firefox/Edge.

## Équipe et responsabilités design

| Membre | Rôle | Design |
| --- | --- | --- |
| Kara Mohamed Mortada | référent UX | maquettes, composants, tableau de bord, mobile |
| Mokrane Aichour | Product Owner | valide les maquettes, critères d'acceptation |
| Kadache Ahmed Rami | référent technique | cohérence technique des composants, revue front |
| Zerrougue Abdelmoudjib | développeur | formulaires matériel, recherche, exports |
| Islem Foudi | Scrum Master | fluidité du flux, accessibilité des parcours |

## Assets — `public/brand/`

```
public/brand/
  mark.svg                        marque seule, pleine couleur (icône, nav)
  mark-mono-navy.svg              marque en navy seul
  mark-mono-white.svg             marque en blanc (fond sombre, photo)
  mark-currentcolor.svg           marque qui suit `color` (mask CSS)
  wordmark.svg                    LİTAN, A orange
  wordmark-mono-navy.svg          idem, une encre
  wordmark-mono-white.svg         idem, blanc
  wordmark-currentcolor.svg       idem, `currentColor`
  logo-horizontal.svg             verrou principal (défaut)
  logo-horizontal-mono-white.svg  verrou principal en blanc
  logo-horizontal-tagline.svg     verrou + tagline
  logo-horizontal-tagline-mono-white.svg  idem, blanc (README dark)
  logo-stacked.svg                verrou vertical
  favicon.svg                     source du favicon
  png/                            exports : mark 512/1024, favicon 64, apple-touch 180,
                                  logos 1200/1400/800, mark-white 512
```

Le dossier est immuable : on ne recolore pas, on ne déforme pas, on ne crée pas de variante
non listée. Une nouvelle variante se décide en revue et s'ajoute à `public/brand/README.md`.

## Palette

Trois couleurs, pas une de plus.

| Token | Hex | Usage |
| --- | --- | --- |
| `navy` | `#243043` | texte principal, titres, fonds sombres |
| `orange` | `#FD6D01` | action, accent, marqueur d'attention |
| `grey` | `#565D66` | texte secondaire, filets |
| `surface` | `#F5F6F8` | fond de page |
| `line` | `#E2E5EA` | bordures et séparateurs |

Tokens Tailwind : `text-navy`, `bg-orange`, `text-grey`, `border-line`, `bg-surface`.

**Contraste (vérifié, WCAG AA)** :
- texte `navy` sur blanc ≈ 13:1 — le défaut pour tout texte.
- `orange` sur blanc ≈ 3:1 — éléments non textuels uniquement (trait, icône, bordure).
- texte blanc sur orange ≈ 2,9:1 — **interdit**, même en gras et grand.
- texte `navy` sur orange ≈ 4,7:1 — **règle du CTA** : `bg-orange text-navy`.
- bordure de champ `grey` sur blanc ≈ 6,6:1 ; `line` (1,26:1) ne suffit pas pour délimiter un contrôle.
- anneau de focus `navy` (13:1), jamais `orange/40` (sous 3:1).

Un statut se lit par son libellé, pas seulement par sa couleur.

## Typographie

- **Geist Sans** (`--font-geist-sans`) pour toute l'interface, **Geist Mono** pour les références,
  codes et chiffres alignés. Chargées par `next/font` dans `src/app/layout.tsx`.
- Échelle : `text-xs` 12 · `text-sm` 14 · `text-base` 16 · `text-xl` 20 · `text-2xl` 24 · `text-3xl` 30.
- Titre de page : `text-3xl font-semibold text-navy`. Sur-titre : `text-sm font-medium uppercase tracking-wide text-navy`
  avec un filet `border-l-2 border-orange pl-2`. Le sur-titre ne s'écrit **jamais** en orange :
  orange sur blanc = 2,85:1, sous le seuil AA (voir la palette).
- Pas de police décorative, pas de texte en capitales pour un paragraphe.

## Espacement et formes

- Échelle de 4 px : `p-2` 8, `p-3` 12, `p-4` 16, `p-5` 20, `p-8` 32, `gap-4` 16.
- Rayons : `rounded-md` champs et boutons, `rounded-xl` cartes, `rounded-2xl` panneau de connexion.
- Bordures : 1 px `border-line`, jamais de shadow lourde. Une carte = fond blanc + bordure.

## Composants

| Composant | Règle |
| --- | --- |
| Bouton principal | `h-11 bg-orange text-navy font-medium`, `hover:opacity-90`, focus ring `navy` |
| Bouton secondaire | bordure `line`, texte `navy`, hover bordure `orange`, focus ring `navy` |
| Champ | `h-11 border-grey`, focus `ring-2 ring-navy`, `aria-invalid:border-orange`, erreur `text-navy` dessous |
| Carte | `border-line bg-white rounded-xl` |
| Badge attention | `rounded-full bg-orange text-navy text-xs` ; neutre : `bg-surface text-grey` |
| Tableau | en-tête `text-grey text-sm`, ligne `border-line`, chiffres alignés à droite ; classe `table-stack` : sous 640 px chaque ligne devient un bloc, sans défilement horizontal |
| Navigation | sous 1280 px, menu replié (`mobile-menu.tsx`) ; au-delà, liens texte sur une seule ligne. Un lien s'ajoute dans le tableau `links` de `src/app/(app)/layout.tsx` |
| Alerte | bordure gauche `border-orange`, fond `bg-orange/10`, texte `navy`, `role="alert"` |

Tout composant réutilisable vit dans `src/components/ui/`. Un second usage réel avant d'abstraire.

## États d'écran

- **Vide** : une phrase qui dit quoi faire, pas une illustration décorative.
- **Chargement** : bouton désactivé avec libellé au participe (`Connexion…`), skeleton pour les listes.
- **Erreur** : inline, en français, actionnable ; jamais d'alerte navigateur.
- **Succès** : retour discret, le contenu à jour vaut mieux qu'un toast.

## Style de référence — écran de connexion

L'écran de connexion (`src/app/login/`) est la référence visuelle et technique du produit, retenue
après une arène de 10 propositions. Toute nouvelle page reprend :

- écran en deux panneaux sur ordinateur (`lg:grid-cols-2`) : à gauche panneau `bg-navy` avec
  `logo-horizontal-mono-white.svg`, une promesse en `text-4xl` blanc et un trait orange ;
  à droite le formulaire sur blanc, `max-w-sm` ;
- sur mobile, bandeau navy fin avec le logo blanc, puis le formulaire ;
- dans le panneau blanc : sur-titre navy à filet orange, titre `text-2xl text-navy`, sous-titre `text-grey` ;
- champs `h-11`, bordure `grey`, focus ring `navy`, erreur inline `text-navy` ;
- un seul CTA orange par écran, texte navy ;
- pied `font-mono text-xs text-grey` quand l'écran est plein cadre.

Les valeurs de sécurité affichées (session, verrouillage) viennent de `src/lib/auth-policy.ts`,
jamais recopiées en dur.

## Icônes et bibliothèques

- Icônes : **lucide-react** uniquement (`Eye`, `EyeOff`, `Loader2`, …), taille 16-20, `aria-hidden`
  quand le bouton porte déjà un `aria-label`.
- Styles : Tailwind v4 et les tokens ci-dessus. Pas de bibliothèque de composants (shadcn, MUI,
  Chakra), pas de CSS-in-JS, pas de police supplémentaire.
- Un composant partagé vit dans `src/components/ui/` après un deuxième usage réel.

## Mode sombre

L'application est **claire par défaut** : la marque pleine couleur est prévue pour fond blanc.
Si un thème sombre est ajouté plus tard : fond `navy`, texte blanc, orange inchangé, logo
`mark-mono-white.svg` ou `logo-horizontal-mono-white.svg`. Aucune autre teinte.

Le README utilise `<picture>` : bannière couleur en thème clair, variante
`logo-horizontal-tagline-mono-white.svg` en thème sombre de GitHub. C'est la seule exception
documentée — l'orange reste identique dans les deux.

## Accessibilité

- Contraste AA pour le texte (voir palette), focus visible partout (`ring-2 ring-navy`) :
  `orange/40` sur blanc reste sous 3:1 et ne vaut pas un anneau de focus.
- Un `<label>` par champ, erreurs liées en `aria-describedby`, `role="alert"` pour les messages.
- Navigation clavier complète, cibles tactiles ≥ 44 px.
- Images décoratives `alt=""`, logos avec `alt="LİTAN"`.

## À faire / à éviter

| Faire | Éviter |
| --- | --- |
| navy pour le texte, orange pour l'action | orange sur du texte long |
| variantes `-mono-white` sur fond sombre | logo navy sur fond dark |
| tokens Tailwind | hex en dur dans un composant |
| une seule action principale par écran | trois boutons orange concurrents |
| captures d'écran dans les PR UI | merger une UI non vérifiée à 375 px |
