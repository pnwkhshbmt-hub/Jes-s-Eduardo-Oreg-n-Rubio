/**
 * Prueba de extremo a extremo del acceso (Fase 3).
 *
 *   npm run test:e2e   (requiere PostgreSQL local: TEST_DATABASE_URL)
 *
 * Levanta: base de datos desechable con todas las migraciones → `next start`
 * (compilación de producción) conectado como un usuario equivalente al
 * "postgres" de Supabase (BYPASSRLS) → Chromium en
 * tamaño iPhone. Verifica el flujo real de inicio de sesión, cookies,
 * protección de rutas, cierre de sesión y bloqueo progresivo.
 */
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { createTestDatabase } from "../db/harness";
import { hashPassword } from "../../src/lib/auth/password";
import { INITIAL_SUBJECTS } from "../../src/config/subjects";

const APP_PORT = 3124;
const APP = `http://127.0.0.1:${APP_PORT}`;
const PASSWORD = "Violín-Concertino-26";

const step = (msg: string) => console.log(`  ✓ ${msg}`);

async function waitFor(url: string, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No respondió: ${url}`);
}

async function main() {
  const { client: db, url, drop } = await createTestDatabase();
  const appDbUrl = new URL(url);
  appDbUrl.username = "supabase_like_postgres";
  if (await fetch(`${APP}/api/health`).then(() => true, () => false)) {
    throw new Error(`El puerto ${APP_PORT} ya está ocupado: detén ese servidor antes de la prueba.`);
  }
  // Grupo de procesos propio para poder detener también el next-server hijo.
  const app = spawn("node_modules/.bin/next", ["start", "-p", String(APP_PORT), "-H", "127.0.0.1"], {
    detached: true,
    env: {
      ...process.env,
      NODE_ENV: "production",
      AUTH_SECRET: "a".repeat(48),
      AUTH_TRUST_HOST: "true",
      DATABASE_URL: appDbUrl.toString(),
      DATABASE_SSL: "disable",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const browser = await chromium.launch();

  try {
    await waitFor(`${APP}/api/health`);

    // Inicialización del propietario por la misma vía que el script (transacción service_role).
    await db.query("BEGIN; SET LOCAL ROLE service_role");
    const ownerId = (
      await db.query("select public.admin_create_owner('jesus', 'Jesús Eduardo', $1) as id", [await hashPassword(PASSWORD)])
    ).rows[0].id;
    const seeded = (await db.query("select public.admin_seed_subjects($1, $2) as n", [ownerId, JSON.stringify(INITIAL_SUBJECTS)])).rows[0].n;
    await db.query("COMMIT");
    assert.equal(seeded, 12);
    step("propietario creado con hash Argon2id y 12 materias");

    const ctx = await browser.newContext({ ...devices["iPhone 15 Pro"] });
    const page = await ctx.newPage();

    await page.goto(`${APP}/pendientes`);
    assert.match(page.url(), /\/acceso$/);
    step("ruta protegida sin sesión → /acceso");

    // Espera la respuesta de la acción antes de seguir: React 19 reinicia el
    // formulario al terminar una acción y borraría lo que se escriba durante ella.
    const login = async (user: string, pw: string) => {
      await page.waitForSelector("button[type=submit]:not([disabled])");
      await page.fill("input[name=username]", user);
      await page.fill("input[name=password]", pw);
      const done = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/acceso"));
      await page.click("button[type=submit]");
      await done;
    };

    await login("jesus", "incorrecta-123");
    await page.waitForSelector("text=Usuario o contraseña incorrectos.");
    const firstMessage = await page.locator("p[aria-live]").textContent();
    await login("nadie", PASSWORD);
    await page.waitForSelector("text=Usuario o contraseña incorrectos.");
    assert.equal(await page.locator("p[aria-live]").textContent(), firstMessage);
    step("contraseña incorrecta y usuario inexistente → mismo mensaje genérico");

    await login("JESUS", PASSWORD);
    await page.waitForURL(`${APP}/`);
    await page.waitForSelector("h1:has-text('Jesús')");
    step("acceso correcto → inicio con el nombre real del propietario");

    const cookie = (await ctx.cookies()).find((c: { name: string }) => c.name.includes("authjs.session-token"));
    assert.ok(cookie, "debe existir cookie de sesión");
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.sameSite, "Lax");
    assert.equal(await page.evaluate(() => document.cookie.includes("session-token")), false);
    step("cookie de sesión HttpOnly + SameSite=Lax, invisible para JavaScript");

    await page.goto(`${APP}/acceso`);
    assert.equal(page.url(), `${APP}/`);
    await page.goto(`${APP}/rendimiento`);
    assert.match(page.url(), /\/rendimiento$/);
    step("con sesión: /acceso redirige al inicio y las secciones abren");

    // Una cookie manipulada no sirve.
    const forged = await browser.newContext();
    await forged.addCookies([{ ...cookie, value: cookie.value.slice(0, -4) + "AAAA" }]);
    const fp = await forged.newPage();
    await fp.goto(`${APP}/`);
    assert.match(fp.url(), /\/acceso$/);
    await forged.close();
    step("cookie manipulada → sin acceso");

    await page.click("button[aria-label='Cerrar sesión']");
    await page.waitForURL(/\/acceso$/);
    await page.goto(`${APP}/`);
    assert.match(page.url(), /\/acceso$/);
    step("cerrar sesión elimina el acceso");

    // Bloqueo progresivo: tras 5 fallos (1 ya registrado arriba para "jesus" se reinició con el éxito).
    for (let i = 0; i < 5; i++) await login("jesus", `mala-${i}-xxxxxx`);
    await login("jesus", PASSWORD);
    await page.waitForSelector("text=Demasiados intentos fallidos");
    assert.match(page.url(), /\/acceso$/);
    step("5 fallos consecutivos → bloqueo aun con la contraseña correcta");

    // Si el propietario deja de existir, la sesión deja de valer.
    await db.query("update private.login_attempts set attempted_at = attempted_at - interval '2 hours'");
    await login("jesus", PASSWORD);
    await page.waitForURL(`${APP}/`);
    await db.query("delete from public.profiles");
    await page.goto(`${APP}/pendientes`);
    assert.match(page.url(), /\/acceso$/);
    step("al expirar el bloqueo se puede entrar; perfil eliminado → sesión inválida");

    console.log("\nPrueba E2E de acceso: OK");
  } catch (e) {
    for (const p of browser.contexts().flatMap((c) => c.pages())) {
      console.error("URL al fallar:", p.url());
      console.error("Mensaje visible:", await p.locator("p[aria-live]").textContent().catch(() => "(sin mensaje)"));
    }
    throw e;
  } finally {
    await browser.close();
    if (app.pid) process.kill(-app.pid, "SIGTERM");
    await drop();
  }
}

main().catch((e) => {
  console.error("\n✗", e);
  process.exit(1);
});
