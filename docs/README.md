# Documentation LITAN

Index des documents techniques. Le backlog et les sprints vivent dans les issues et milestones GitHub du dépôt.

| Document | Contenu |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Monolithe Next.js : arborescence, flux d'une requête, authentification, où vit chaque domaine |
| [DATA-MODEL.md](DATA-MODEL.md) | Entités Prisma, relations, contraintes, enumerations et transitions d'état |
| [API-CONVENTIONS.md](API-CONVENTIONS.md) | Contrat des route handlers : URLs, enveloppe d'erreur, validation, codes HTTP, RBAC |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Branches, commits, checklist de PR, binômes de relecture, migrations |
| [scrum.md](scrum.md) | Rôles, calendrier des sprints, cérémonies (dont le daily à 09h00), Definition of Done |
| [DESIGN.md](DESIGN.md) | Palette, typographie, composants, états, style de référence |
| [maquettes/](maquettes/README.md) | Maquettes des sept écrans Must (DOC-07) : contenu, largeurs, vérifications |
| [adr/001-stack.md](adr/001-stack.md) | Décision 001 : choix de la stack |
| [conception/modele-donnees.md](conception/modele-donnees.md) | Modèle conceptuel et diagrammes de classes (avant le schéma Prisma) |
| [conception/roles-permissions.md](conception/roles-permissions.md) | Matrice détaillée action × rôle (LIT-01 à LIT-26) |
| [conception/cas-utilisation.md](conception/cas-utilisation.md) | Diagramme de cas d'utilisation Mermaid (LIT-01 à LIT-26) |

## Ordre de lecture

1. `ARCHITECTURE.md` pour savoir où poser le code.
2. `DATA-MODEL.md` avant toute modification du schéma Prisma.
3. `API-CONVENTIONS.md` avant d'écrire un route handler.
4. `CONTRIBUTING.md` avant la première PR.

## Règle

Un changement qui contredit un de ces documents se discute en PR : soit le code s'aligne, soit le document est amendé dans la même PR. Pas de doc morte.
