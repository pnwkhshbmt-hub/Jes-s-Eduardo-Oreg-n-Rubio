/**
 * E2E de la Fase 7: PWA, sin conexión, seguridad, accesibilidad y diseño
 * adaptable en iPhone y iPad.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices, type BrowserContext, type Page } from "playwright";
import * as webpush from "web-push";
import { PASSWORD, startStack } from "./setup";

const step = (m: string) => console.log(`  ✓ ${m}`);
const SHOTS = process.env.E2E_SCREENSHOTS;
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

const PAGES = ["/", "/agregar", "/pendientes", "/pendientes/plan", "/rendimiento", "/rendimiento/registrar", "/rendimiento/reporte", "/materias", "/materias/matematicas", "/asistente", "/ajustes"];

async function login(ctx: BrowserContext, app: string): Promise<Page> {
  const page = await ctx.newPage();
  await page.goto(`${app}/acceso`);
  await page.fill("input[name=username]", "jesus");
  await page.fill("input[name=password]", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${app}/`);
  return page;
}

async function main() {
  const vapid = webpush.generateVAPIDKeys();
  const stack = await startStack(3129, { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: "mailto:pruebas@example.com" });
  const browser = await chromium.launch();
  try {
    const mate = (await stack.db.query("select id from subjects where slug = 'matematicas'")).rows[0].id;
    const aid = (await stack.db.query("insert into assignments (owner_id, subject_id, title, due_at) values ($1, $2, 'Guía de repaso', now() + interval '3 days') returning id", [stack.ownerId, mate])).rows[0].id;
    await stack.db.query("insert into grades (owner_id, subject_id, assignment_id, title, score, max_score) values ($1, $2, $3, 'Parcial', 8, 10)", [stack.ownerId, mate, aid]);

    // ── Recursos públicos de la PWA (sin sesión) ──
    const anon = await browser.newContext();
    const req = anon.request;
    const man = await req.get(`${stack.app}/manifest.webmanifest`);
    assert.equal(man.status(), 200);
    const m = await man.json();
    assert.equal(m.display, "standalone");
    assert.equal(m.start_url, "/");
    assert.ok(m.icons.some((i: { purpose: string; sizes: string }) => i.purpose === "maskable" && i.sizes === "512x512"));
    for (const icon of ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/apple-icon.png"]) {
      const r = await req.get(`${stack.app}${icon}`);
      assert.equal(r.status(), 200, icon);
      assert.match(r.headers()["content-type"]!, /image\/png/);
    }
    const sw = await req.get(`${stack.app}/sw.js`);
    assert.equal(sw.status(), 200);
    assert.match(sw.headers()["cache-control"]!, /no-store/);
    assert.match(sw.headers()["content-type"]!, /javascript/);
    assert.equal((await req.get(`${stack.app}/sin-conexion`)).status(), 200);
    assert.equal((await req.get(`${stack.app}/pendientes`, { maxRedirects: 0 })).status(), 307);
    step("manifiesto, iconos, service worker y página sin conexión son públicos; los datos no");

    // ── Seguridad: CSP presente y sin violaciones ──
    const ctx = await browser.newContext({ ...devices["iPhone 15 Pro"] });
    const page = await login(ctx, stack.app);
    const csp = (await page.request.get(`${stack.app}/`)).headers()["content-security-policy"]!;
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    const violations: string[] = [];
    page.on("console", (msg) => /Content Security Policy|Refused to/i.test(msg.text()) && violations.push(msg.text()));
    page.on("pageerror", (e) => violations.push(`JS: ${e.message}`));

    // ── Diseño adaptable + accesibilidad en todas las páginas (iPhone) ──
    const a11y: string[] = [];
    const small: string[] = [];
    for (const p of PAGES) {
      await page.goto(`${stack.app}${p}`);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, `desbordamiento horizontal en ${p}: ${overflow}px`);
      await page.addScriptTag({ path: AXE });
      const res = await page.evaluate(async () => {
        // @ts-expect-error axe se inyecta en la página
        const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] });
        return r.violations
          .filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical")
          .map((v: { id: string; nodes: { target: string[] }[] }) => `${v.id} → ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
      });
      a11y.push(...res.map((r: string) => `${p}: ${r}`));
      const tiny = await page.evaluate(() =>
        [...document.querySelectorAll("main a, main button, main input, main select, nav a, header a, header button")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const visible = r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && !(el as HTMLInputElement).classList.contains("sr-only");
            if (!visible || (r.height >= 24 && r.width >= 24)) return false;
            // Excepciones de WCAG 2.5.8: controles dentro de una etiqueta táctil
            // suficientemente grande, y enlaces dentro de una oración.
            const label = el.closest("label");
            if (label) {
              const lr = label.getBoundingClientRect();
              if (lr.height >= 24 && lr.width >= 24) return false;
            }
            if (el.tagName === "A" && el.parentElement?.tagName === "P") return false;
            return true;
          })
          .map((el) => `${el.tagName.toLowerCase()}:"${(el.textContent || (el as HTMLInputElement).name || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`),
      );
      small.push(...tiny.map((t) => `${p}: ${t}`));
    }
    assert.deepEqual(a11y, [], `Accesibilidad:\n${a11y.join("\n")}`);
    step(`${PAGES.length} páginas sin violaciones de accesibilidad graves (axe, WCAG 2.1 AA) ni desbordamiento en iPhone`);
    assert.deepEqual(small, [], `Objetivos táctiles < 24 px:\n${small.join("\n")}`);
    step("todos los controles miden al menos 24×24 px (WCAG 2.2)");

    // ── iPhone SE y iPad (vertical/horizontal) ──
    for (const [name, dev] of [["iPhone SE", devices["iPhone SE"]], ["iPad vertical", devices["iPad Pro 11"]], ["iPad horizontal", devices["iPad Pro 11 landscape"]]] as const) {
      const c = await browser.newContext({ ...dev, storageState: await ctx.storageState() });
      const p = await c.newPage();
      for (const path of ["/", "/pendientes", "/rendimiento", "/asistente", "/agregar"]) {
        await p.goto(`${stack.app}${path}`);
        const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(o <= 0, `${name} ${path}: desborda ${o}px`);
      }
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await p.goto(`${stack.app}/`);
        await p.screenshot({ path: `${SHOTS}/14-${name.replace(/ /g, "-")}.png` });
      }
      await c.close();
    }
    step("iPhone SE, iPad vertical y horizontal: sin desbordamiento");

    // ── Service worker y uso sin conexión ──
    await page.goto(`${stack.app}/`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.goto(`${stack.app}/pendientes`);
    await page.waitForSelector("text=Guía de repaso");
    await page.goto(`${stack.app}/rendimiento`);
    await page.waitForSelector("text=Parcial");
    const keys = await page.evaluate(async () => {
      const out: Record<string, string[]> = {};
      for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname);
      return out;
    });
    const saved = keys["oregon-pages-v1"] ?? [];
    assert.deepEqual([...saved].sort(), ["/", "/pendientes", "/rendimiento"]);
    assert.ok(!Object.values(keys).flat().some((p) => p.startsWith("/api/")), "nunca se cachea /api");
    step("service worker activo; solo se guardan inicio, pendientes y rendimiento (nunca /api)");

    await ctx.setOffline(true);
    await page.goto(`${stack.app}/pendientes`);
    await page.waitForSelector("text=Guía de repaso");
    await page.waitForSelector("text=Sin conexión · vista guardada");
    await page.goto(`${stack.app}/asistente`);
    await page.waitForSelector("h1:text-is('Sin conexión')");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/15-sin-conexion.png` });
    await ctx.setOffline(false);
    step("sin conexión: pendientes guardados se leen; secciones no guardadas muestran la página sin conexión");

    // ── Notificaciones push (ajustes) ──
    await page.goto(`${stack.app}/ajustes`);
    await page.waitForSelector("text=Instala la aplicación");
    const desktop = await browser.newContext({ storageState: await ctx.storageState() });
    const dp = await desktop.newPage();
    await dp.goto(`${stack.app}/ajustes`);
    await dp.waitForSelector("button:text-is('Activar notificaciones')");
    await desktop.close();
    step("push: en iPhone sin instalar explica cómo instalar; en navegador compatible ofrece activarlas");

    // ── Cerrar sesión borra las copias privadas ──
    await page.goto(`${stack.app}/`);
    await page.click("button[aria-label='Cerrar sesión']");
    await page.waitForURL(/\/acceso$/);
    await page.waitForFunction(async () => !(await caches.keys()).some((k) => k.startsWith("oregon-pages-")));
    await ctx.setOffline(true);
    await page.goto(`${stack.app}/pendientes`);
    await page.waitForSelector("h1:text-is('Sin conexión')");
    assert.equal(await page.locator("text=Guía de repaso").count(), 0);
    await ctx.setOffline(false);
    step("al cerrar sesión se borran las copias guardadas: sin conexión ya no se ven datos");

    assert.deepEqual(violations, [], violations.join("\n"));
    step("sin violaciones de la política de seguridad (CSP) ni errores de JavaScript");
    console.log("\nPrueba E2E de PWA: OK");
  } finally {
    await browser.close();
    await stack.stop();
  }
}

main().catch((e) => {
  console.error("\n✗", e);
  process.exit(1);
});
