# Déploiement intranet (TECH-05)

Mise en service de LİTAN sur le serveur du laboratoire, accessible en HTTPS depuis les postes de l'intranet.

```
Postes de l'intranet ── HTTPS 443 ──▶ Caddy (certificat interne)
                                          │ HTTP interne
                                          ▼
                                       app:3000 (Next.js) ──▶ db:5432 (PostgreSQL)
```

Seul le proxy publie des ports sur le réseau. L'application n'est pas exposée et PostgreSQL n'écoute que sur `127.0.0.1`.

## Prérequis

| Élément | Version / valeur |
| --- | --- |
| Docker Engine | 24 ou plus |
| Docker Compose | **2.24 ou plus** (syntaxes `!reset` / `!override`) |
| Ports libres sur le serveur | 80, 443 (TCP), 443 (UDP) |
| Nom DNS interne | ex. `litan.local` → IP du serveur (entrée DNS ou `hosts`) |

Sans DNS, ajoutez l'entrée sur chaque poste (`C:\Windows\System32\drivers\etc\hosts` ou `/etc/hosts`) :

```
192.168.1.50   litan.local
```

## Configuration

Copier `.env.example` en `.env` à la racine et renseigner :

```dotenv
POSTGRES_USER=litan
POSTGRES_PASSWORD=<mot de passe fort, unique à la production>
POSTGRES_DB=litan
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=https://litan.local
LITAN_DOMAIN=litan.local
SEED_ADMIN_PASSWORD=<mot de passe administrateur>
# SMTP facultatif (LIT-25) : sans SMTP_HOST, les emails sont seulement journalisés
SMTP_HOST=
```

`LITAN_DOMAIN` et `AUTH_URL` doivent porter le même nom d'hôte : sinon Auth.js redirige vers le mauvais domaine ou boucle en HTTPS.

## Première installation

```bash
# 1. Récupérer le code (ou l'image publiée par la release)
git clone <dépôt> && cd Plateforme-de-gestion-du-materiels-labo-LITAN

# 2. Construire l'image
docker compose -f docker-compose.yml -f docker-compose.prod.yml build

# 3. Appliquer les migrations (service ponctuel, ne démarre pas avec « up »)
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm migrate

# 4. Compte administrateur (facultatif : seed de démonstration)
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm migrate \
  npx tsx prisma/seed.ts

# 5. Démarrer
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# 6. État des services
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
```

Le service `backup` (TECH-04) démarre avec la pile et écrit une sauvegarde quotidienne dans le volume `backup_data` (rotation 7 jours, `BACKUP_KEEP_DAYS`).

## Certificat interne

Caddy génère une autorité locale (`tls internal`). Le certificat racine doit être approuvé sur les postes, sinon le navigateur affiche un avertissement.

```bash
# Exporter la racine depuis le conteneur
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  exec proxy cat /data/caddy/pki/authorities/local/root.crt > litan-root-ca.crt
```

Installation sur les clients :

| Poste | Commande |
| --- | --- |
| Windows (admin) | `certutil -addstore -f ROOT litan-root-ca.crt` |
| Linux (Debian/Ubuntu) | `sudo cp litan-root-ca.crt /usr/local/share/ca-certificates/litan.crt && sudo update-ca-certificates` |
| macOS | Trousseau → Certificats → importer → « Toujours approuver » |
| Firefox | Paramètres → Vie privée et sécurité → Certificats → Afficher → Autorités → Importer |

Le certificat du serveur est valable 90 jours et renouvelé automatiquement par Caddy tant que le volume `caddy_data` est conservé. Ne pas supprimer ce volume sans redistribuer la nouvelle racine.

## Vérifications après déploiement

```bash
# Santé de l'application et de la base (doit répondre {"status":"ok","db":"up"})
curl --cacert litan-root-ca.crt https://litan.local/api/health

# Redirection HTTP → HTTPS
curl -sI http://litan.local | head -1     # 308 / 301 vers https://

# Parcours manuel
# 1. https://litan.local/login : cadenas valide, connexion avec le compte admin
# 2. /catalogue, /emprunts, /journal : pages accessibles selon le rôle
# 3. Scan d'une étiquette QR depuis un téléphone : le téléphone doit avoir la racine installée
#    et être sur le même réseau (AUTH_URL = https://litan.local)
```

## Mise à jour

```bash
git fetch --tags && git checkout vX.Y.Z     # ou main après CI verte
docker compose -f docker-compose.yml -f docker-compose.prod.yml build
# Sauvegarde avant toute migration : le service backup tourne déjà chaque nuit ;
# pour forcer un dump immédiat : docker compose exec backup sh /scripts/backup-db.sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

## Retour arrière

1. Revenir au tag précédent et reconstruire : `git checkout vX.Y.Z-1`, puis `build` + `up -d`.
2. Les migrations ne sont jamais réécrites : une migration déjà appliquée reste en base.
   Si une migration était destructive, restaurer le dump pris avant (voir ci-dessous).

## Sauvegarde et restauration

- Dumps : volume Docker `backup_data`, fichier le plus récent listé par
  `docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backup ls /backups`.
- Restauration : `scripts/restore-db.sh` (voir `docs/DEVOPS.md` et l'aide du script).
- Procédure vérifiée une fois par le script `scripts/check-backup-restore.sh` (TECH-04).

## Dépannage

| Symptôme | Cause probable | Correction |
| --- | --- | --- |
| `502 Bad Gateway` | `app` pas encore prête ou plantée | `docker compose logs app` ; vérifier `AUTH_SECRET` et `DATABASE_URL` |
| Avertissement de certificat | Racine non installée sur le poste | Réimporter `litan-root-ca.crt` (section certificat) |
| Boucle de redirection | `AUTH_URL` en `http://` ou domaine différent de `LITAN_DOMAIN` | Aligner les deux en `https://litan.local` |
| `/api/health` renvoie 503 | Base injoignable | `docker compose ps` ; logs `db` ; migrations appliquées ? |
| Port 80/443 déjà utilisé | Nginx/Apache existant sur le serveur | Le désactiver ou le faire proxy vers Caddy |
| Migrations non appliquées | Étape `run --rm migrate` oubliée | Relancer l'étape 3 |

## Limites assumées

- Certificat **interne** (`tls internal`) : adapté à l'intranet, pas à une exposition Internet. Pour un accès public, retirer `tls internal` et utiliser un vrai nom de domaine (Caddy obtient alors un certificat Let's Encrypt).
- Pas de limitation de débit au niveau du proxy : l'anti-abus applicatif (10 tentatives de connexion / 15 min, 120 requêtes API / min par IP) est dans l'application ; pour un `limit_req` Nginx, placer Nginx devant Caddy.
- Pas de centralisation des journaux : `docker compose logs` / journal système du serveur.
