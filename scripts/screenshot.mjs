import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = "docs/screenshots";
const PAGES = [
  ["login", "/login", false],
  ["dashboard", "/dashboard", true],
  ["materiel", "/materiel", true],
  ["stock", "/stock", true],
  ["emprunts", "/emprunts", true],
  ["maintenance", "/maintenance", true],
  ["demandes", "/demandes", true],
  ["journal", "/journal", true],
  ["users", "/admin/users", true],
  ["referentiels", "/admin/referentiels", true],
];

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "msedge", headless: true });

async function session(viewport) {
  const context = await browser.newContext({ viewport, locale: "fr-FR" });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="username"]', "kadache");
  await page.fill('input[name="password"]', "rami360");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  return { context, page };
}

const desktop = await session({ width: 1440, height: 900 });
for (const [name, path] of PAGES) {
  await desktop.page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await desktop.page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  const overflow = await desktop.page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  console.log(`${name}: overflow=${overflow}px`);
}

await desktop.page.setViewportSize({ width: 375, height: 812 });
for (const [name, path] of PAGES) {
  await desktop.page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await desktop.page.screenshot({ path: `${OUT}/${name}-mobile.png`, fullPage: true });
  const overflow = await desktop.page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  console.log(`${name} mobile: overflow=${overflow}px`);
}
await desktop.context.close();

await browser.close();
console.log("screenshots ok");
