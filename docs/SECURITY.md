# Sécurité — LİTAN

Mesures en place, et leurs limites assumées.

## Authentification

| Mesure | Où |
| --- | --- |
| Mots de passe hachés (bcrypt, coût 12) | `src/lib/credentials.ts`, `src/lib/services/users.ts` |
| Compte désactivé refusé à la connexion | `authorizeCredentials()` |
| Compte désactivé ou rôle modifié : pris en compte dès la requête suivante, sans attendre l'expiration de la session | callback `jwt` de `src/auth.ts` (relit `role` et `isActive`, une requête par clé primaire) |
| Identifiants et emails en minuscules : pas de doublon par la casse | `src/lib/validation/user.ts`, même règle à la connexion |
| Toujours au moins un administrateur actif ; un administrateur ne se désactive pas lui-même | `updateUser()`, transaction sérialisable |
| 5 échecs → compte verrouillé 15 min | `User.failedAttempts`, `lockedUntil` (mise à jour atomique) |
| Réponse identique pour utilisateur inconnu (hash factice) | `authorizeCredentials()` |
| Cookie `litan.session` : `httpOnly`, `sameSite=lax`, `secure` en prod | `cookies` d'Auth.js |
| Session 25–35 min d'inactivité | `maxAge` + `updateAge` |
| `AUTH_SECRET` obligatoire en production | refus de démarrer sinon |

## Anti-abus (brute force / rafales)

| Limite | Portée | Fenêtre |
| --- | --- | --- |
| 10 tentatives de connexion | par IP | 15 min |
| 120 requêtes | par IP, `/api/**` | 1 min |

Implémentation : `src/lib/rate-limit.ts`, appelée dans le callback `authorized` (`src/auth.ts`).
Dépassement → `429` avec `Retry-After`, en JSON pour l'API.

Chaque connexion écrit dans le journal : `LOGIN`, `LOGIN_FAILED`, `LOGIN_LOCKED`
(identifiant tenté seulement, jamais le mot de passe).

**Limite connue** : le compteur est en mémoire, donc par processus. Un redémarrage le
remet à zéro et plusieurs instances ne partagent rien — passer sur Redis si on scale.

## Transport et en-têtes

`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
`Permissions-Policy`, `Strict-Transport-Security` ; `poweredByHeader: false`.
Configurés dans `next.config.ts`.

## Emails (LIT-25)

`SMTP_USER` et `SMTP_PASSWORD` vivent uniquement dans `.env` (ou les secrets du déploiement),
jamais dans le dépôt. Le transport refuse d'envoyer un mot de passe sans TLS : `SMTP_SECURE=true`
est requis pour l'authentification. `NOTIFICATIONS_CRON_SECRET` protège la route de rappel
quotidien ; sans jeton valide, seul un administrateur connecté peut la déclencher.

## Ce qui n'est pas fait ici

- **DDoS volumétrique** : ça ne se règle pas dans Next.js. Sur l'intranet, mettre
  Nginx/Caddy devant avec `limit_req`/`limit_conn`, ou le pare-feu du labo. Le rate
  limit applicatif ne protège que contre un client unique et poli.
- **CSP stricte** : nécessite un nonce par requête ; à ajouter dans `proxy.ts` quand
  l'UI sera stable.
- **2FA** : hors périmètre du cahier des charges.

## À faire avant la mise en production (TECH-05)

1. Générer `AUTH_SECRET` (`npx auth secret`) et le stocker hors dépôt.
2. Terminer le TLS (reverse proxy) et vérifier la redirection HTTP → HTTPS.
3. Ajouter `limit_req` côté proxy.
4. Tester une restauration de sauvegarde (TECH-04).
