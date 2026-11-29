import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import type { AiProvider, Completion, NativeMessage, ToolCall } from "@/ai/types";
import { AiProviderError } from "@/ai/types";
import { TEST_DATABASE_URL, createTestDatabase } from "./harness";

const HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";
const TZ = "America/Mexico_City";
const NOW = new Date("2026-12-01T16:00:00Z"); // martes 1 dic, 10:00 CDMX

type Step = (history: NativeMessage[]) => { text?: string; calls?: Omit<ToolCall, "id">[] } | Error;

/** Proveedor guionizado: sustituye al modelo y registra cada historial recibido. */
function scripted(steps: Step[]) {
  const histories: NativeMessage[][] = [];
  let n = 0;
  const provider: AiProvider = {
    name: "guion",
    async complete({ history }): Promise<Completion> {
      histories.push(structuredClone(history));
      const step = steps[n++];
      if (!step) throw new Error("El guion no tiene más pasos");
      const out = step(history);
      if (out instanceof Error) throw out;
      const calls = (out.calls ?? []).map((c, i) => ({ ...c, id: `call_${n}_${i}` }));
      return {
        native: { role: "assistant", content: [{ type: "thinking", thinking: "", signature: `sig${n}` }, ...(out.text ? [{ type: "text", text: out.text }] : []), ...calls.map((c) => ({ type: "tool_use", ...c }))] },
        text: out.text ?? "",
        toolCalls: calls,
        stop: calls.length ? "tool_calls" : "end",
        model: "guion",
        usage: { inputTokens: 10, outputTokens: 5 },
      };
    },
    userMessage: (text, attachments) => ({ role: "user", content: [...attachments.map((a) => ({ type: a.kind })), { type: "text", text }] }),
    toolResultsMessage: (results) => ({ role: "user", content: results.map((r) => ({ type: "tool_result", tool_use_id: r.callId, content: r.content, is_error: r.isError })) }),
  };
  return { provider, histories, calls: () => n };
}

/** Último resultado de herramienta visto por el modelo. */
const lastToolResult = (history: NativeMessage[]) => {
  const last = history.at(-1) as { content: { content: string; is_error?: boolean }[] };
  return { ...JSON.parse(last.content[0]!.content), __error: last.content[0]!.is_error === true };
};

describe.skipIf(!TEST_DATABASE_URL)("RUBIO ASSISTANT: ciclo, herramientas y confirmaciones", () => {
  let admin: Client;
  let drop: () => Promise<void>;
  let owner: string;
  let intruder: string;
  let intruderAssignment: string;
  let overdueId: string;
  let agent: typeof import("@/ai/agent");
  let pending: typeof import("@/ai/pending");
  let tx: typeof import("@/lib/db/transaction");

  const deps = (provider: AiProvider, dailyLimit = 100) => ({
    ownerId: owner,
    provider,
    runTx: <T,>(fn: (t: import("@/lib/db/transaction").Tx) => Promise<T>) => tx.runAsOwner(owner, fn),
    now: () => NOW,
    timeZone: TZ,
    dailyLimit,
  });
  const count = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows[0].n as number;
  const pendingIds = async (type: string) =>
    (await admin.query("select id from assistant_messages where tool_name = 'pending_action' and tool_payload->'action'->>'type' = $1 and tool_payload->>'status' = 'pending' order by created_at", [type])).rows.map((r) => r.id as string);

  beforeAll(async () => {
    const db = await createTestDatabase();
    admin = db.client;
    drop = db.drop;
    await admin.query("set role service_role");
    owner = (await admin.query("select public.admin_create_owner('jesus', 'Jesús', $1) as id", [HASH])).rows[0].id;
    await admin.query("select public.admin_seed_subjects($1, $2)", [owner, JSON.stringify(INITIAL_SUBJECTS)]);
    await admin.query("reset role");
    const mate = (await admin.query("select id from subjects where owner_id = $1 and slug = 'matematicas'", [owner])).rows[0].id;
    overdueId = (await admin.query("insert into assignments (owner_id, subject_id, title, due_at) values ($1, $2, 'Guía de funciones', '2026-11-28T05:59:59Z') returning id", [owner, mate])).rows[0].id;
    await admin.query("insert into assignments (owner_id, subject_id, title, due_at) values ($1, $2, 'Ejercicios 4.2', '2026-12-03T05:59:59Z')", [owner, mate]);
    intruder = (await admin.query("insert into profiles (username, display_name) values ('otro', 'Otro') returning id")).rows[0].id;
    const s = (await admin.query("insert into subjects (owner_id, slug, name) values ($1, 'secreta', 'Secreta') returning id", [intruder])).rows[0].id;
    intruderAssignment = (await admin.query("insert into assignments (owner_id, subject_id, title) values ($1, $2, 'Ajena') returning id", [intruder, s])).rows[0].id;

    const u = new URL(db.url);
    u.username = "supabase_like_postgres";
    process.env.DATABASE_URL = u.toString();
    process.env.DATABASE_SSL = "disable";
    tx = await import("@/lib/db/transaction");
    agent = await import("@/ai/agent");
    pending = await import("@/ai/pending");
  }, 30_000);

  beforeEach(async () => {
    await admin.query("update user_preferences set assistant_auto_register = false");
  });

  afterAll(async () => {
    const { getPool } = await import("@/lib/db/pool");
    await (await getPool()).end();
    await drop?.();
  });

  it("consulta datos reales antes de responder y guarda el historial solo agregando al final", async () => {
    let seen: Record<string, unknown> = {};
    const s = scripted([
      () => ({ calls: [{ name: "consultar_actividades", input: { estado: "vencidas" } }] }),
      (h) => {
        seen = lastToolResult(h);
        return { text: "Tienes 1 actividad vencida: Guía de funciones." };
      },
    ]);
    const r = await agent.runAssistantTurn(deps(s.provider), { text: "¿Cuántas tareas tengo vencidas?", attachments: [] });
    expect(r.ok).toBe(true);
    expect(seen).toMatchObject({ total: 1, actividades: [{ titulo: "Guía de funciones", materia: "Matemáticas", estado: "vencida", fecha_entrega: "2026-11-27" }] });
    // El segundo historial empieza exactamente con el primero (append-only).
    expect(s.histories[1]!.slice(0, s.histories[0]!.length)).toEqual(s.histories[0]);
    // El contexto del turno trae la fecha y el calendario, no el prompt del sistema.
    const firstUser = JSON.stringify(s.histories[0]![0]);
    expect(firstUser).toContain("martes 2026-12-01");
    expect(firstUser).toContain("viernes 2026-12-04");

    // Segundo turno en la misma conversación: el historial guardado se reenvía idéntico (incluye el razonamiento).
    const s2 = scripted([() => ({ text: "De nada." })]);
    await agent.runAssistantTurn(deps(s2.provider), { conversationId: r.ok ? r.conversationId : undefined, text: "Gracias", attachments: [] });
    expect(s2.histories[0]!.slice(0, s.histories[1]!.length + 1)).toEqual([...s.histories[1]!, expect.objectContaining({ role: "assistant" })]);
    expect(JSON.stringify(s2.histories[0])).toContain('"signature":"sig1"');
  });

  it("sin registro directo, registrar queda PENDIENTE y no crea nada hasta confirmar", async () => {
    const before = await count("select count(*)::int as n from assignments where owner_id = $1", [owner]);
    let toolSaw: Record<string, unknown> = {};
    const s = scripted([
      () => ({ calls: [{ name: "registrar_actividad", input: { titulo: "Trabajo de ecuaciones", materia: "mate", fecha_entrega: "2026-12-04", puntos: 20 } }] }),
      (h) => {
        toolSaw = lastToolResult(h);
        return { text: "Preparé el registro; confírmalo abajo." };
      },
    ]);
    const r = await agent.runAssistantTurn(deps(s.provider), { text: "Tengo que entregar un trabajo de matemáticas sobre ecuaciones el viernes, vale 20 puntos", attachments: [] });
    expect(r).toMatchObject({ ok: true, createdAssignmentIds: [] });
    expect(toolSaw).toMatchObject({ estado: "pendiente_de_confirmacion" });
    expect(String(toolSaw.resumen)).toContain('"Trabajo de ecuaciones" en Matemáticas, entrega vie 4 de dic, 20 pts');
    expect(await count("select count(*)::int as n from assignments where owner_id = $1", [owner])).toBe(before);

    const [pid] = await pendingIds("create_assignment");
    const applied = await tx.runAsOwner(owner, (t) => pending.applyPendingAction(t, owner, pid!, TZ));
    expect(applied).toMatchObject({ ok: true, message: "Actividad registrada." });
    const created = (await admin.query("select title, points::float8 as points, source, due_at from assignments where id = $1", [(applied as { assignmentId: string }).assignmentId])).rows[0];
    expect(created).toMatchObject({ title: "Trabajo de ecuaciones", points: 20, source: "assistant" });
    expect(created.due_at.toISOString()).toBe("2026-12-05T05:59:59.000Z");

    // Doble confirmación: no se ejecuta dos veces.
    expect(await tx.runAsOwner(owner, (t) => pending.applyPendingAction(t, owner, pid!, TZ))).toEqual({ ok: false, error: "Esta acción ya fue resuelta." });

    // El siguiente turno informa al modelo del resultado, una sola vez.
    const s2 = scripted([() => ({ text: "Listo." })]);
    await agent.runAssistantTurn(deps(s2.provider), { conversationId: r.ok ? r.conversationId : undefined, text: "ok", attachments: [] });
    expect(JSON.stringify(s2.histories[0]!.at(-1))).toContain("CONFIRMÓ la acción de registro de actividad");
    const s3 = scripted([() => ({ text: "Listo." })]);
    await agent.runAssistantTurn(deps(s3.provider), { conversationId: r.ok ? r.conversationId : undefined, text: "otra", attachments: [] });
    expect(JSON.stringify(s3.histories[0]!.at(-1))).not.toContain("CONFIRMÓ");
  });

  it("con registro directo activado y sin ambigüedad, crea la actividad y la reporta", async () => {
    await admin.query("update user_preferences set assistant_auto_register = true");
    const s = scripted([
      () => ({ calls: [{ name: "registrar_actividad", input: { titulo: "Presentación", materia: "Filosofía", fecha_entrega: "2026-12-09", hora_entrega: "08:00" } }] }),
      () => ({ text: "Registrada." }),
    ]);
    const r = await agent.runAssistantTurn(deps(s.provider), { text: "Presentación de filosofía el próximo miércoles a las 8", attachments: [] });
    expect(r.ok && r.createdAssignmentIds.length).toBe(1);
    const row = (await admin.query("select a.due_at, a.due_has_time, l.actor from assignments a join activity_logs l on l.entity_id = a.id where a.title = 'Presentación'")).rows[0];
    expect(row.due_at.toISOString()).toBe("2026-12-09T14:00:00.000Z");
    expect(row).toMatchObject({ due_has_time: true, actor: "assistant" });
  });

  it("sin fecha de entrega o con materia ambigua, no registra y devuelve el error al modelo", async () => {
    await admin.query("update user_preferences set assistant_auto_register = true");
    const results: Record<string, unknown>[] = [];
    const s = scripted([
      () => ({ calls: [{ name: "registrar_actividad", input: { titulo: "Tarea", materia: "Matemáticas" } }] }),
      (h) => (results.push(lastToolResult(h)), { calls: [{ name: "registrar_actividad", input: { titulo: "Tarea", materia: "e", fecha_entrega: "2026-12-04" } }] }),
      (h) => (results.push(lastToolResult(h)), { text: "¿Para qué fecha y qué materia?" }),
    ]);
    const before = await count("select count(*)::int as n from assignments");
    await agent.runAssistantTurn(deps(s.provider), { text: "Anota una tarea", attachments: [] });
    expect(results[0]).toMatchObject({ __error: true, error: expect.stringContaining("Falta la fecha de entrega") });
    expect(results[1]).toMatchObject({ __error: true });
    expect(await count("select count(*)::int as n from assignments")).toBe(before);
  });

  it("eliminar y registrar calificaciones SIEMPRE piden confirmación (aun con registro directo)", async () => {
    await admin.query("update user_preferences set assistant_auto_register = true");
    const s = scripted([
      () => ({
        calls: [
          { name: "eliminar_actividad", input: { id: overdueId } },
          { name: "registrar_calificacion", input: { materia: "Matemáticas", concepto: "Examen parcial", calificacion: 9, maximo: 10 } },
        ],
      }),
      () => ({ text: "Ambas esperan tu confirmación." }),
    ]);
    await agent.runAssistantTurn(deps(s.provider), { text: "Borra la guía de funciones y registra un 9 en el examen parcial de mate", attachments: [] });
    expect(await count("select count(*)::int as n from assignments where id = $1", [overdueId])).toBe(1);
    expect(await count("select count(*)::int as n from grades")).toBe(0);

    const [gid] = await pendingIds("create_grade");
    await tx.runAsOwner(owner, (t) => pending.applyPendingAction(t, owner, gid!, TZ));
    expect(await count("select count(*)::int as n from grades where title = 'Examen parcial' and score = 9")).toBe(1);

    const [did] = await pendingIds("delete_assignment");
    expect(await tx.runAsOwner(owner, (t) => pending.cancelPendingAction(t, did!))).toEqual({ ok: true });
    expect(await count("select count(*)::int as n from assignments where id = $1", [overdueId])).toBe(1);
  });

  it("no puede ver ni tocar datos de otro propietario", async () => {
    const seen: Record<string, unknown>[] = [];
    const s = scripted([
      () => ({ calls: [{ name: "ver_actividad", input: { id: intruderAssignment } }, { name: "cambiar_estado", input: { id: intruderAssignment, estado: "completed" } }] }),
      (h) => {
        const last = h.at(-1) as { content: { content: string }[] };
        seen.push(...last.content.map((c) => JSON.parse(c.content)));
        return { text: "No encontré esa actividad." };
      },
    ]);
    await agent.runAssistantTurn(deps(s.provider), { text: "...", attachments: [] });
    expect(seen.every((x) => String(x.error).includes("No existe"))).toBe(true);
    expect(await count("select count(*)::int as n from assignments where id = $1 and status = 'pending'", [intruderAssignment])).toBe(1);
  });

  it("argumentos inválidos o herramientas inexistentes vuelven al modelo como error", async () => {
    const s = scripted([
      () => ({ calls: [{ name: "consultar_actividades", input: { estado: "todo", extra: 1 } }, { name: "ejecutar_sql", input: { sql: "drop table subjects" } }] }),
      (h) => {
        const last = h.at(-1) as { content: { content: string; is_error: boolean }[] };
        expect(last.content.map((c) => c.is_error)).toEqual([true, true]);
        expect(last.content[1]!.content).toContain("Herramienta desconocida");
        return { text: "Hubo un error." };
      },
    ]);
    expect((await agent.runAssistantTurn(deps(s.provider), { text: "x", attachments: [] })).ok).toBe(true);
    expect(await count("select count(*)::int as n from subjects")).toBeGreaterThan(12);
  });

  it("si el proveedor falla, lo dice: el mensaje queda guardado y nada más se ejecuta", async () => {
    const s = scripted([() => new AiProviderError("unavailable", "No se pudo contactar al servicio de IA.")]);
    const r = await agent.runAssistantTurn(deps(s.provider), { text: "hola", attachments: [] });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("No se pudo contactar") });
    expect(await count("select count(*)::int as n from assistant_messages where content = 'hola' and role = 'user'")).toBe(1);
  });

  it("respeta el límite diario de llamadas sin llamar al proveedor", async () => {
    // Límite 0 = ya agotado (las filas de prueba llevan la fecha real, no la simulada).
    const s = scripted([() => ({ text: "no debería llamarse" })]);
    const r = await agent.runAssistantTurn(deps(s.provider, 0), { text: "¿algo?", attachments: [] });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("límite diario") });
    expect(s.calls()).toBe(0);
  });

  it("corta el ciclo tras el máximo de pasos", async () => {
    const loop: Step = () => ({ calls: [{ name: "consultar_materias", input: {} }] });
    const s = scripted(Array.from({ length: 10 }, () => loop));
    const r = await agent.runAssistantTurn(deps(s.provider), { text: "bucle", attachments: [] });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("máximo de pasos") });
    expect(s.calls()).toBe(agent.MAX_STEPS);
  });

  it("rendimiento: no inventa promedios sin calificaciones registradas", async () => {
    let seen: Record<string, unknown> = {};
    const s = scripted([
      () => ({ calls: [{ name: "consultar_rendimiento", input: { materia: "Inglés" } }] }),
      (h) => ((seen = lastToolResult(h)), { text: "Aún no hay datos." }),
    ]);
    await agent.runAssistantTurn(deps(s.provider), { text: "¿Cómo voy en inglés?", attachments: [] });
    expect(seen).toMatchObject({ promedio_general: null, materias: [{ materia: "Inglés", promedio_registrado: null }] });
  });
});
