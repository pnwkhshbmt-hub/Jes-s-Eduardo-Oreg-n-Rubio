/**
 * E2E de la Fase 6 (inteligencia y automatización) en tamaño iPhone.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, devices } from "playwright";
import { PASSWORD, startStack } from "./setup";

const step = (m: string) => console.log(`  ✓ ${m}`);
const SHOTS = process.env.E2E_SCREENSHOTS;
const CRON = "c".repeat(40);

async function main() {
  const stack = await startStack(3128, { CRON_SECRET: CRON });
  const browser = await chromium.launch();
  try {
    const sid = async (slug: string) => (await stack.db.query("select id from subjects where slug = $1", [slug])).rows[0].id;
    const mate = await sid("matematicas");
    const filo = await sid("filosofia");
    const add = (subject: string, title: string, due: string, kind = "task") =>
      stack.db.query("insert into assignments (owner_id, subject_id, title, due_at, kind) values ($1, $2, $3, now() + $4::interval, $5)", [stack.ownerId, subject, title, due, kind]);
    await add(mate, "Guía vencida", "-2 days");
    await add(mate, "Problemas urgentes", "20 hours");
    for (const t of ["Ensayo A", "Ensayo B", "Ensayo C"]) await add(filo, t, "5 days");
    await stack.db.query("update user_preferences set reminder_lead_hours = '{48}'");

    const ctx = await browser.newContext({ ...devices["iPhone 15 Pro"] });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const shot = async (name: string) => {
      if (!SHOTS) return;
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
    };
    await page.goto(`${stack.app}/acceso`);
    await page.fill("input[name=username]", "jesus");
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(`${stack.app}/`);

    // Inicio: avisos generados al abrir y riesgos importantes.
    await page.waitForSelector("text=Guía vencida está vencida");
    await page.waitForSelector("text=Problemas urgentes — entrega");
    await page.waitForSelector("text=Requiere tu atención");
    await shot("11-inicio-avisos");
    await page.click("button[aria-label='Marcar como leído: Guía vencida está vencida']");
    await page.waitForFunction(() => !document.body.innerText.includes("Guía vencida está vencida"));
    step("inicio: avisos (vencida y 48 h antes) y riesgos; marcar como leído");

    // Pendientes: solo riesgos que aportan información nueva.
    await page.goto(`${stack.app}/pendientes`);
    await page.waitForSelector("text=3 entregas el mismo día");
    assert.equal(await page.locator("section:has(#riesgos) >> text=Vencida:").count(), 0);
    step("pendientes: detecta 3 entregas el mismo día sin repetir vencidas");

    // Plan diario
    await page.click("main a:text-is('Planificar')");
    await page.waitForURL(/\/pendientes\/plan$/);
    await page.waitForSelector("text=Sin tu disponibilidad el plan no asigna horarios");
    await page.click("text=Organizar mi día");
    await page.waitForSelector("text=Propuesta");
    const daily = await page.locator("section:has(h2:text-is('Hoy')) li a").allTextContents();
    assert.deepEqual(daily, ["Guía vencida", "Problemas urgentes"]);
    assert.equal(await page.locator("text=min (estimado)").count(), 0);
    await page.click("section:has(h2:text-is('Hoy')) button:text-is('Aceptar plan')");
    await page.waitForSelector("section:has(h2:text-is('Hoy')) >> text=Aceptado");
    await page.click("section:has(h2:text-is('Hoy')) button:text-is('Hecho') >> nth=0");
    await page.waitForSelector("section:has(h2:text-is('Hoy')) >> text=Deshacer");
    step("plan diario: propuesta sin horarios inventados → aceptar → marcar hecho");

    // Plan semanal: mover una sesión
    await page.click("text=Planificar la semana");
    await page.waitForSelector("section:has(h2:text-is('Próximos 7 días')) >> text=Propuesta");
    const firstSelect = page.locator("section:has(h2:text-is('Próximos 7 días')) select").first();
    const options = await firstSelect.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
    await firstSelect.selectOption(options.at(-1)!);
    await page.locator("section:has(h2:text-is('Próximos 7 días')) button:text-is('Mover')").first().click();
    // Una propuesta ajustada sigue siendo propuesta hasta que se acepta.
    await page.waitForFunction(() => document.querySelectorAll("section select").length > 0);
    await page.waitForSelector("section:has(h2:text-is('Próximos 7 días')) >> text=Propuesta");
    await page.click("section:has(h2:text-is('Próximos 7 días')) button:text-is('Aceptar plan')");
    await page.waitForSelector("section:has(h2:text-is('Próximos 7 días')) >> text=Aceptado");
    await page.locator("section:has(h2:text-is('Próximos 7 días')) button:text-is('Quitar del plan')").first().click();
    await page.waitForSelector("text=Aceptado con cambios");
    await shot("12-plan");
    step("plan semanal: ajustar una propuesta → aceptar → quitar una actividad = aceptado con cambios");

    // Ajustes
    await page.goto(`${stack.app}/ajustes`);
    await page.fill("input[name=min1]", "60");
    await page.click("main form button[type=submit]");
    await page.waitForSelector("text=Indica los minutos de los 7 días");
    for (let i = 0; i < 7; i++) await page.fill(`input[name=min${i}]`, i === 0 ? "0" : "90");
    await page.check("input[name=weekly]");
    await page.click("main form button[type=submit]");
    await page.waitForSelector("text=Preferencias guardadas.");
    const prefs = (await stack.db.query("select study_minutes_by_weekday as m, weekly_summary_enabled as w from user_preferences")).rows[0];
    assert.deepEqual(prefs, { m: [0, 90, 90, 90, 90, 90, 90], w: true });
    step("ajustes: disponibilidad completa o ninguna (no se inventan días); se guarda");

    // Reporte semanal
    await page.goto(`${stack.app}/rendimiento`);
    await page.click("text=Reporte semanal");
    await page.waitForSelector("h1:has-text('Del ')");
    await page.waitForSelector("text=Próximas entregas");
    await page.waitForSelector("li:has-text('Guía vencida')");
    await shot("13-reporte");
    step("reporte semanal con datos reales e imprimible");

    // Proceso programado
    const noAuth = await page.request.get(`${stack.app}/api/cron/recordatorios`);
    assert.equal(noAuth.status(), 401);
    const bad = await page.request.get(`${stack.app}/api/cron/recordatorios`, { headers: { authorization: `Bearer ${"x".repeat(40)}` } });
    assert.equal(bad.status(), 401);
    const ok = await page.request.get(`${stack.app}/api/cron/recordatorios`, { headers: { authorization: `Bearer ${CRON}` } });
    assert.equal(ok.status(), 200);
    assert.deepEqual(await ok.json(), { owners: 1, created: 0, pushed: 0 });
    step("proceso programado: 401 sin el secreto; con él recorre propietarios sin duplicar avisos");

    assert.deepEqual(errors, []);
    step("sin errores de JavaScript");
    console.log("\nPrueba E2E de inteligencia: OK");
  } finally {
    await browser.close();
    await stack.stop();
  }
}

main().catch((e) => {
  console.error("\n✗", e);
  process.exit(1);
});
