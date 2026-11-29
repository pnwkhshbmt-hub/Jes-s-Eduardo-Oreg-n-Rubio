/**
 * E2E de funciones académicas (Fase 4) en tamaño iPhone.
 *   npm run test:e2e
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, devices, type Page } from "playwright";
import { PASSWORD, startStack } from "./setup";
import { addDays, localDate } from "../../src/domain/dates";

const SHOTS = process.env.E2E_SCREENSHOTS; // carpeta opcional para capturas
const step = (m: string) => console.log(`  ✓ ${m}`);
const TZ = "America/Mexico_City";

async function main() {
  const stack = await startStack(3125);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices["iPhone 15 Pro"] });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const shot = async (name: string, p: Page = page) => {
      if (!SHOTS) return;
      mkdirSync(SHOTS, { recursive: true });
      await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
    };
    const go = (path: string) => page.goto(`${stack.app}${path}`);
    // El encabezado contiene el botón "Cerrar sesión": siempre se apunta al formulario del contenido.
    const submit = () => page.click("main form button[type=submit]");

    await go("/acceso");
    await page.fill("input[name=username]", "jesus");
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(`${stack.app}/`);
    await page.waitForSelector("text=Sin actividades registradas");
    step("inicio sin datos muestra estado vacío honesto");

    // ── Registro rápido ──
    const today = localDate(new Date(), TZ);
    await go("/agregar");
    await submit();
    await page.waitForSelector("text=Escribe el nombre de la actividad.");
    step("validación: sin nombre ni materia no se registra");

    await page.fill("input[name=title]", "Trabajo de ecuaciones");
    await page.selectOption("select[name=subjectId]", { label: "Matemáticas" });
    await page.fill("input[name=dueDate]", addDays(today, 1));
    await page.selectOption("select[name=priority]", "high");
    await page.fill("input[name=points]", "20");
    await shot("01-agregar");
    await submit();
    await page.waitForURL(/\/pendientes\/[0-9a-f-]{36}\?ok=registrada$/);
    await page.waitForSelector("text=Actividad registrada.");
    await page.waitForSelector("text=Vence mañana");
    await page.waitForSelector("text=20 pts");
    await shot("02-detalle");
    const firstUrl = page.url().split("?")[0]!;
    step("registro rápido → detalle con fecha, tiempo restante y puntos");

    // Una actividad vencida y una lejana con hora.
    for (const [title, subject, date, time] of [
      ["Ensayo de ética", "Filosofía", addDays(today, -2), ""],
      ["Presentación de inglés", "Inglés", addDays(today, 10), "08:30"],
    ] as const) {
      await go("/agregar");
      await page.fill("input[name=title]", title);
      await page.selectOption("select[name=subjectId]", { label: subject });
      await page.fill("input[name=dueDate]", date);
      if (time) await page.fill("input[name=dueTime]", time);
      await submit();
      await page.waitForURL(/ok=registrada/);
    }

    await go("/pendientes");
    const sections = await page.locator("section h2").allTextContents();
    assert.deepEqual(sections, ["Vencidas · 1", "Urgentes · 1", "Próximas · 1"]);
    await page.waitForSelector("text=Venció hace 2 días");
    await shot("03-pendientes");
    step("pendientes clasificados: vencidas, urgentes y próximas, en orden");

    // Completar desde la lista: la vencida pasa a completadas (no sigue vencida).
    await page.click("button[aria-label='Marcar \"Ensayo de ética\" como completada']");
    await page.waitForFunction(() => !document.body.innerText.includes("Vencidas ·"));
    assert.match(await page.locator("details summary").first().textContent() ?? "", /Completadas · 1/);
    step("completar una vencida la mueve a completadas y deja de contarse como vencida");

    // Dashboard
    await go("/");
    const counts = await page.locator("dl dd").allTextContents();
    assert.deepEqual(counts, ["0", "1", "0", "1"]);
    await page.waitForSelector("text=Trabajo de ecuaciones");
    await shot("04-inicio");
    step("inicio: conteo real y próximas entregas");

    // Editar, en proceso, reabrir
    await page.goto(firstUrl);
    await page.click("text=Empezar (en proceso)");
    await page.waitForSelector("text=Cambio de estado: En proceso");
    await page.click("a:has-text('Editar')");
    await page.fill("input[name=title]", "Trabajo de ecuaciones lineales");
    await submit();
    await page.waitForURL(/ok=actualizada/);
    await page.waitForSelector("h1:has-text('Trabajo de ecuaciones lineales')");
    await page.waitForSelector("text=Editada");
    step("editar y cambiar estado quedan en el historial");

    // Calificación desde la actividad
    await page.click("text=Registrar calificación");
    await page.waitForURL(/rendimiento\/registrar\?actividad=/);
    assert.equal(await page.inputValue("input[name=maxScore]"), "20");
    await page.fill("input[name=score]", "25");
    await submit();
    await page.waitForSelector("text=No puede superar el máximo.");
    await page.fill("input[name=score]", "17");
    await submit();
    await page.waitForURL(/ok=calificada/);
    await page.waitForSelector("text=8.5 de 10");
    step("calificación vinculada: valida máximo y se muestra en escala 0–10");

    // Calificación estimada y otra registrada en Filosofía con nota baja
    for (const [subject, title, score, source] of [
      ["Matemáticas", "Tarea estimada", "5", "estimated"],
      ["Filosofía", "Ensayo", "6", "registered"],
    ] as const) {
      await go("/rendimiento/registrar");
      await page.selectOption("select[name=subjectId]", { label: subject });
      await page.fill("input[name=title]", title);
      await page.fill("input[name=score]", score);
      await page.selectOption("select[name=source]", source);
      await submit();
      await page.waitForURL(/ok=calificacion/);
    }
    await page.waitForSelector("text=Calificación registrada.");
    // Promedio general = (8.5 + 6) / 2 = 7.25 → "7.3"; la estimada no cuenta.
    assert.equal(await page.locator("section[aria-label=Resumen] .tabular-nums").first().textContent(), "7.3");
    await page.waitForSelector("text=Requieren atención");
    await page.waitForSelector("a:has-text('Filosofía') >> text=Promedio 6.0");
    await page.waitForSelector("text=Con calificaciones estimadas (no oficiales)");
    await page.waitForSelector("text=Aún no hay datos suficientes"); // evolución con un solo mes
    await shot("05-rendimiento");
    step("rendimiento: promedio solo con registradas, estimadas aparte, atención y sin evolución inventada");

    // Expediente de materia
    await page.click("a:has-text('Materias y expedientes')");
    await page.click("a:has-text('Matemáticas')");
    await page.waitForURL(/\/materias\/matematicas$/);
    await page.fill("textarea[name=notes]", "Profesor: García. Examen cada viernes.");
    await page.click("form:has(textarea[name=notes]) button[type=submit]");
    await page.waitForSelector("text=Observaciones guardadas.");
    await page.fill("form:has(input[name=name]) input[name=name]", "Matemáticas III");
    await page.click("form:has(input[name=name]) button[type=submit]");
    await page.waitForSelector("text=Nombre actualizado.");
    await page.reload();
    assert.equal(await page.inputValue("textarea[name=notes]"), "Profesor: García. Examen cada viernes.");
    await shot("06-expediente");
    step("expediente: observaciones y renombrar materia persisten");

    await go("/materias");
    await page.fill("input[name=name]", "Inglés");
    await page.click("form:has(input[name=name]) button[type=submit]");
    await page.waitForSelector("text=Ya existe una materia con ese nombre.");
    step("no permite materias duplicadas");

    // Eliminar con confirmación
    await page.goto(firstUrl);
    await page.click("text=Eliminar actividad");
    await page.waitForSelector("[role=alertdialog]");
    await page.click("text=Cancelar");
    await page.waitForSelector("h1:has-text('Trabajo de ecuaciones lineales')");
    await page.click("text=Eliminar actividad");
    await page.click("text=Sí, eliminar");
    await page.waitForURL(/\/pendientes\?ok=eliminada$/);
    await page.waitForSelector("text=Actividad eliminada.");
    assert.equal(await page.locator("text=Trabajo de ecuaciones lineales").count(), 0);
    const kept = await stack.db.query("select assignment_id from grades where title = 'Trabajo de ecuaciones lineales' or title = 'Trabajo de ecuaciones'");
    assert.equal(kept.rows[0]?.assignment_id, null);
    step("eliminar pide confirmación; la calificación se conserva sin enlace");

    // Sin Storage configurado: no se ofrece subir archivos (sin controles falsos).
    await go("/agregar");
    await page.waitForSelector("text=Los archivos adjuntos se habilitan cuando se configure Supabase Storage.");
    assert.equal(await page.locator("input[type=file]").count(), 0);
    step("sin Storage configurado no aparece un control de archivos que no funcionaría");

    const r = await page.request.get(`${stack.app}/api/archivos/00000000-0000-4000-8000-000000000000`);
    assert.equal(r.status(), 404);
    const anon = await browser.newContext();
    const ar = await anon.request.get(`${stack.app}/api/archivos/00000000-0000-4000-8000-000000000000`, { maxRedirects: 0 });
    assert.ok([307, 401].includes(ar.status()), `estado ${ar.status()}`);
    await anon.close();
    step("descarga de archivos: 404 si no existe, sin sesión no hay acceso");

    // iPad: capturas de las vistas principales
    if (SHOTS) {
      const ipad = await browser.newContext({ ...devices["iPad Pro 11 landscape"], storageState: await ctx.storageState() });
      const p = await ipad.newPage();
      for (const [path, name] of [["/", "07-ipad-inicio"], ["/pendientes", "08-ipad-pendientes"], ["/rendimiento", "09-ipad-rendimiento"]] as const) {
        await p.goto(`${stack.app}${path}`);
        await shot(name, p);
      }
      await ipad.close();
    }

    assert.deepEqual(errors, [], `errores de página: ${errors.join("; ")}`);
    step("sin errores de JavaScript en la página");
    console.log("\nPrueba E2E académica: OK");
  } finally {
    await browser.close();
    await stack.stop();
  }
}

main().catch((e) => {
  console.error("\n✗", e);
  process.exit(1);
});
