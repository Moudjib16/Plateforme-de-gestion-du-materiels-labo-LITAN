import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * TECH-05 : garde-fou sur les fichiers de déploiement. Ils ne sont pas
 * exécutés en CI (pas de démon Docker), mais leurs invariants de sécurité
 * ne doivent pas disparaître silencieusement.
 */
const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf-8");

describe("TECH-05 — déploiement HTTPS", () => {
  it("Caddy termine le TLS interne, redirige et proxifie l'application", () => {
    const caddy = read("deploy/Caddyfile");
    expect(caddy).toContain("tls internal");
    expect(caddy).toContain("reverse_proxy app:3000");
    expect(caddy).toContain("Strict-Transport-Security");
  });

  it("seul le proxy publie des ports ; l'app n'est plus exposée ; la base reste locale", () => {
    const prod = read("docker-compose.prod.yml");
    expect(prod).toContain("ports: !reset []");
    expect(prod).toContain('"127.0.0.1:${POSTGRES_PORT:-5432}:5432"');
    expect(prod).toContain('"443:443"');
    expect(prod).toContain("https://${LITAN_DOMAIN:-litan.local}");
    expect(prod).toContain("profiles: [\"tools\"]");
  });

  it("l'image applicative expose un healthcheck sur /api/health", () => {
    const dockerfile = read("Dockerfile");
    expect(dockerfile).toContain("HEALTHCHECK");
    expect(dockerfile).toContain("/api/health");
  });

  it("la procédure documente certificat, migrations et vérifications", () => {
    const doc = read("docs/DEPLOYMENT.md");
    expect(doc).toContain("root.crt");
    expect(doc).toContain("prisma");
    expect(doc).toContain("/api/health");
    expect(doc).toContain("LITAN_DOMAIN");
  });
});
