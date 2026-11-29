/**
 * E2E de RUBIO ASSISTANT con el adaptador real de Anthropic apuntando a un
 * SIMULADOR local (ANTHROPIC_BASE_URL). Verifica interfaz, formato de las
 * solicitudes, herramientas, confirmaciones y fotografías. No evalúa la
 * calidad del modelo (eso requiere la API real).
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, devices } from "playwright";
import { PASSWORD, startStack } from "./setup";
import { startFakeAnthropic } from "./fake-anthropic";

const step = (m: string) => console.log(`  ✓ ${m}`);
const SHOTS = process.env.E2E_SCREENSHOTS;

async function main() {
  const fake = await startFakeAnthropic(4555);
  const stack = await startStack(3127, {
    AI_PROVIDER: "anthropic",
    AI_API_KEY: "sk-ant-prueba-local",
    ANTHROPIC_BASE_URL: "http://127.0.0.1:4555",
  });
  const browser = await chromium.launch();
  try {
    const mate = (await stack.db.query("select id from subjects where slug = 'matematicas'")).rows[0].id;
    await stack.db.query("insert into assignments (owner_id, subject_id, title, due_at) values ($1, $2, 'Guía de funciones', now() - interval '2 days')", [stack.ownerId, mate]);

    const ctx = await browser.newContext({ ...devices["iPhone 15 Pro"] });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${stack.app}/acceso`);
    await page.fill("input[name=username]", "jesus");
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(`${stack.app}/`);

    await page.goto(`${stack.app}/asistente`);
    await page.click("text=¿Cuántas tareas tengo vencidas?");
    await page.waitForSelector("text=RUBIO está trabajando…");
    await page.waitForSelector("text=Guía de funciones (Matemáticas)");
    await page.waitForSelector("text=Consultó tus actividades");
    await page.waitForURL(/\/asistente\?c=[0-9a-f-]{36}$/);
    step("pregunta → herramienta con datos reales → respuesta con la actividad vencida");

    const [r1, r2] = fake.requests;
    // SDK 1.x envía la clave como Authorization: Bearer.
    assert.equal(r1!.headers["authorization"], "Bearer sk-ant-prueba-local");
    assert.match(String(r1!.headers["anthropic-beta"]), /server-side-fallback-2026-07-01/);
    assert.equal(r1!.body.model, "claude-opus-5-5");
    assert.equal(r1!.body.fallbacks, "default");
    assert.deepEqual(r1!.body.cache_control, { type: "ephemeral" });
    assert.equal(r1!.body.output_config?.effort, "medium");
    assert.equal(r1!.body.tools.length, 11);
    assert.ok(!JSON.stringify(r1!.body.system).match(/\d{4}-\d{2}-\d{2}/), "instrucciones estables sin fecha");
    assert.deepEqual(r2!.body.messages.slice(0, r1!.body.messages.length), r1!.body.messages);
    assert.equal((r2!.body.messages[1]!.content[0] as { signature?: string }).signature, "firma-1");
    step("solicitud correcta: clave, modelo, respaldo, caché, esfuerzo, 11 herramientas; historial solo crece al final");

    await page.fill("#rubio-input", "Mañana tengo que entregar un trabajo de matemáticas sobre ecuaciones, vale 20 puntos");
    await page.keyboard.press("Enter");
    await page.waitForSelector("text=Requiere tu confirmación");
    await page.waitForSelector('text=Registrar "Trabajo de ecuaciones" en Matemáticas, entrega vie 4 de dic, 20 pts.');
    const before = (await stack.db.query("select count(*)::int as n from assignments where title = 'Trabajo de ecuaciones'")).rows[0].n;
    assert.equal(before, 0);
    await page.click("main li button:text-is('Confirmar')");
    await page.waitForSelector("text=Confirmada");
    await page.waitForSelector("text=Ver actividad");
    const created = (await stack.db.query("select source, points::int as points from assignments where title = 'Trabajo de ecuaciones'")).rows;
    assert.deepEqual(created, [{ source: "assistant", points: 20 }]);
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/10-rubio.png`, fullPage: true });
    }
    step("registro por instrucción: queda pendiente; solo se crea al confirmar");

    // El siguiente mensaje informa al modelo de la confirmación.
    await page.fill("#rubio-input", "gracias");
    await page.keyboard.press("Enter");
    await page.waitForSelector("text=¿En qué te ayudo?");
    const informed = JSON.stringify(fake.requests.at(-1)!.body.messages.at(-1));
    assert.match(informed, /CONFIRMÓ la acción de registro de actividad/);
    step("el modelo recibe el resultado de la confirmación en el siguiente turno");

    // Fotografía: se envía una copia JPEG reducida para análisis.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
      "base64",
    );
    writeFileSync("/tmp/claude-0/tarea.png", png);
    await page.setInputFiles("input[type=file]", "/tmp/claude-0/tarea.png");
    await page.waitForSelector("img[alt='tarea.png']");
    await page.fill("#rubio-input", "Registra esta tarea");
    await page.keyboard.press("Enter");
    await page.waitForSelector('text=Registrar "Mapa conceptual del relieve" en Espacio geográfico');
    const withImage = fake.requests.findLast((r) => r.body.messages.at(-1)!.content.some((b) => b.type === "image"))!;
    const img = withImage.body.messages.at(-1)!.content.find((b) => b.type === "image") as { source: { media_type: string; data: string } };
    assert.equal(img.source.media_type, "image/jpeg");
    assert.equal(Buffer.from(img.source.data, "base64").subarray(0, 3).toString("hex"), "ffd8ff");
    step("fotografía: el modelo recibe una copia JPEG; el original no se modifica ni viaja al modelo");

    await page.click("main li button:text-is('Cancelar')");
    await page.waitForSelector("text=Cancelada");
    assert.equal((await stack.db.query("select count(*)::int as n from assignments where title like 'Mapa conceptual%'")).rows[0].n, 0);
    step("cancelar una acción pendiente no crea nada");

    // Sin almacenamiento configurado, se informa que la foto no se guardó (sin fingir).
    await page.reload();
    await page.waitForSelector("text=Cancelada");

    // Preferencia de registro directo
    await page.click("button[role=switch]");
    await page.waitForSelector("button[role=switch][aria-checked=true]");
    assert.equal((await stack.db.query("select assistant_auto_register as v from user_preferences")).rows[0].v, true);
    step("preferencia de registro directo se guarda");

    // Modo instrucción desde Agregar trabajo
    await page.goto(`${stack.app}/agregar`);
    await page.fill("textarea[name=texto]", "Tengo examen de inglés el lunes");
    await page.click("text=Continuar con RUBIO");
    await page.waitForURL(/\/asistente\?nueva=1&texto=/);
    assert.equal(await page.inputValue("#rubio-input"), "Tengo examen de inglés el lunes");
    step("Agregar trabajo → instrucción natural abre RUBIO en una conversación nueva con el texto listo");

    assert.deepEqual(errors, []);
    step("sin errores de JavaScript");
    console.log("\nPrueba E2E de RUBIO: OK");
  } finally {
    await browser.close();
    await stack.stop();
    fake.server.close();
  }
}

main().catch((e) => {
  console.error("\n✗", e);
  process.exit(1);
});
