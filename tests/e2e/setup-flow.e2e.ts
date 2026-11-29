/**
 * E2E de la configuración inicial en el navegador (/configurar) sobre una
 * base de datos VACÍA (solo la emulación de Supabase), como un proyecto nuevo.
 */
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { startStack } from "./setup";

const step = (m: string) => console.log(`  ✓ ${m}`);
const TOKEN = "codigo-de-configuracion-de-prueba-1234";
const PASSWORD = "Violín-Concertino-26";

async function main() {
  // Como en producción: sin DATABASE_URL en el servidor; se pega en la página.
  const configFile = `/tmp/claude-0/oregon-config-${Date.now()}.json`;
  const stack = await startStack(3130, { SETUP_TOKEN: TOKEN, OREGON_CONFIG_FILE: configFile }, { bare: true, withoutDatabaseEnv: true });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices["iPhone 15 Pro"] });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    const anon = await page.request.get(`${stack.app}/configurar`, { maxRedirects: 0 });
    assert.equal(anon.status(), 200);
    step("la página de configuración es accesible sin sesión (protegida por código)");

    await page.goto(`${stack.app}/configurar`);
    await page.fill("input[name=token]", "codigo-incorrecto-de-prueba-0000000000");
    await page.click("main button[type=submit]");
    await page.waitForSelector("text=Código de configuración incorrecto.");
    step("un código incorrecto no da acceso");

    await page.fill("input[name=token]", TOKEN);
    await page.click("main button[type=submit]");
    await page.waitForSelector("text=Pega aquí la dirección de tu base de datos.");
    await page.fill("textarea[name=databaseUrl]", stack.dbUrl.replace(/:\/\/[^@]+@/, "://supabase_like_postgres:[YOUR-PASSWORD]@"));
    await page.click("text=Guardar y conectar");
    await page.waitForSelector("text=Todavía tiene [YOUR-PASSWORD]");
    await page.fill("textarea[name=databaseUrl]", stack.dbUrl);
    await page.click("text=Guardar y conectar");
    await page.waitForSelector("text=Conectado a tu base de datos de Supabase.");
    const { readFileSync } = await import("node:fs");
    const saved = readFileSync(configFile, "utf8");
    if (saved.includes("postgres://") || saved.includes("supabase_like_postgres")) throw new Error("La dirección se guardó sin cifrar");
    step("pegar la dirección: detecta [YOUR-PASSWORD], prueba la conexión y la guarda cifrada");
    await page.waitForSelector("text=Se crearán las tablas y las reglas de seguridad (6 pasos)");
    await page.click("text=Preparar base de datos");
    await page.waitForSelector("text=Base de datos preparada (6 pasos aplicados).");
    await page.waitForSelector("text=RLS activo y forzado en las 14 tablas");
    await page.waitForSelector("text=Un usuario ajeno no ve filas de nadie");
    assert.equal(await page.locator("main li:has(svg.text-red-300)").count(), 0, "ninguna comprobación fallida");
    step("prepara la base vacía (6 migraciones) y la verificación de seguridad pasa completa");

    await page.fill("input[name=username]", "Jesus");
    await page.fill("input[name=displayName]", "Jesús Eduardo");
    await page.fill("input[name=password]", "corta");
    await page.fill("input[name=confirm]", "corta");
    await page.click("text=Crear mi cuenta");
    await page.waitForSelector("text=Mínimo 12 caracteres.");
    await page.fill("input[name=password]", PASSWORD);
    await page.fill("input[name=confirm]", PASSWORD);
    await page.click("text=Crear mi cuenta");
    await page.waitForSelector("text=Cuenta creada con tus 12 materias.");
    step("crea la cuenta con contraseña segura y las 12 materias");

    await page.click("text=Ir a iniciar sesión");
    await page.waitForURL(/\/acceso$/);
    await page.fill("input[name=username]", "jesus");
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(`${stack.app}/`);
    await page.waitForSelector("h1:has-text('Jesús')");
    step("con la cuenta nueva se inicia sesión");

    // La configuración ya no permite crear otra cuenta.
    const p2 = await (await browser.newContext()).newPage();
    await p2.goto(`${stack.app}/configurar`);
    await p2.fill("input[name=token]", TOKEN);
    await p2.click("main button[type=submit]");
    await p2.waitForSelector("text=La cuenta del propietario ya existe.");
    assert.equal(await p2.locator("input[name=password]").count(), 0);
    step("después ya no se puede crear otra cuenta");

    assert.deepEqual(errors, []);
    step("sin errores de JavaScript");
    console.log("\nPrueba E2E de configuración inicial: OK");
  } finally {
    await browser.close();
    await stack.stop();
  }
}

main().catch((e) => {
  console.error("\n✗", e);
  process.exit(1);
});
