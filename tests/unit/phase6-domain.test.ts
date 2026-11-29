import { describe, expect, it } from "vitest";
import { zonedToUtc } from "@/domain/dates";
import { detectRisks, type RiskAssignment } from "@/domain/risks";
import { buildPlan, ESTIMATED_MINUTES, type PlanAssignment } from "@/domain/planning";
import { computeReminders, isoWeek } from "@/domain/reminders";

const TZ = "America/Mexico_City";
const now = zonedToUtc("2026-12-01", "10:00", TZ); // martes
let n = 0;
const a = (over: Partial<RiskAssignment & PlanAssignment>): RiskAssignment & PlanAssignment => ({
  id: `a${++n}`,
  title: `Actividad ${n}`,
  subjectId: "mate",
  subjectName: "Matemáticas",
  kind: "task",
  status: "pending",
  priority: "medium",
  dueAt: null,
  dueHasTime: false,
  completedAt: null,
  createdAt: new Date("2026-11-01T00:00:00Z"),
  ...over,
});
const due = (d: string, t: string | null = null) => zonedToUtc(d, t, TZ);

describe("detección de riesgos", () => {
  it("vencidas son críticas; entregas cercanas sin empezar son serias", () => {
    const r = detectRisks([a({ dueAt: due("2026-11-29") }), a({ dueAt: due("2026-12-02") }), a({ dueAt: due("2026-12-02"), status: "in_progress" })], [], now, TZ);
    expect(r.map((x) => [x.kind, x.severity])).toEqual([
      ["overdue", "critical"],
      ["due_soon", "serious"],
    ]);
  });

  it("completadas nunca generan riesgo", () => {
    expect(detectRisks([a({ dueAt: due("2026-11-20"), status: "completed", completedAt: now })], [], now, TZ)).toEqual([]);
  });

  it("detecta días con 3+ entregas y acumulación de 4+ por materia", () => {
    const list = [1, 2, 3, 4].map(() => a({ dueAt: due("2026-12-08") }));
    const r = detectRisks(list, [], now, TZ);
    expect(r.find((x) => x.kind === "overloaded_day")).toMatchObject({ severity: "serious", date: "2026-12-08", assignmentIds: list.map((x) => x.id) });
    expect(r.find((x) => x.kind === "accumulation")).toMatchObject({ severity: "warning", title: "Acumulación en Matemáticas" });
  });

  it("bajo rendimiento solo con promedio registrado; sin datos no hay riesgo inventado", () => {
    const r = detectRisks([], [{ id: "f", name: "Filosofía", average: 5.5 }, { id: "i", name: "Inglés", average: 6.8 }, { id: "q", name: "Química", average: null }], now, TZ);
    expect(r.map((x) => [x.title, x.severity])).toEqual([
      ["Rendimiento bajo en Filosofía", "critical"],
      ["Rendimiento bajo en Inglés", "serious"],
    ]);
  });
});

describe("planificación", () => {
  it("plan diario: vencidas, urgentes y en proceso, sin horarios ni duraciones si no hay disponibilidad", () => {
    const p = buildPlan({
      assignments: [a({ dueAt: due("2026-11-30"), title: "Vencida" }), a({ dueAt: due("2026-12-02"), title: "Mañana" }), a({ dueAt: due("2026-12-20"), title: "Lejana" }), a({ status: "in_progress", title: "En curso" })],
      scope: "daily",
      now,
      timeZone: TZ,
      availability: null,
    });
    expect(p.usesAvailability).toBe(false);
    expect(p.days).toHaveLength(1);
    expect(p.days[0]!.items.map((i) => [i.title, i.estimatedMinutes])).toEqual([
      ["Vencida", null],
      ["Mañana", null],
      ["En curso", null],
    ]);
    expect(p.days[0]!.items[0]!.reason).toBe("Vencida: atender primero");
  });

  it("plan semanal sin disponibilidad: trabaja un día antes de la entrega y reparte si se acumula", () => {
    const list = [1, 2, 3, 4].map((i) => a({ title: `Viernes ${i}`, dueAt: due("2026-12-04") }));
    const p = buildPlan({ assignments: list, scope: "weekly", now, timeZone: TZ, availability: null });
    expect(p.startsOn).toBe("2026-12-01");
    expect(p.endsOn).toBe("2026-12-07");
    const byDay = Object.fromEntries(p.days.map((d) => [d.date, d.items.length]));
    expect(byDay["2026-12-03"]).toBe(3); // jueves: máximo 3
    expect(byDay["2026-12-02"]).toBe(1); // el resto, antes
    expect(p.conflicts).toEqual([]);
  });

  it("con disponibilidad: usa duraciones estimadas, respeta la capacidad y reporta conflictos", () => {
    // 60 min diarios
    const p = buildPlan({
      assignments: [a({ title: "Proyecto", kind: "project", dueAt: due("2026-12-02") }), a({ title: "Tarea", kind: "task", dueAt: due("2026-12-02") })],
      scope: "weekly",
      now,
      timeZone: TZ,
      availability: [60, 60, 60, 60, 60, 60, 60],
    });
    expect(p.usesAvailability).toBe(true);
    expect(p.days[0]!.items.map((i) => [i.title, i.estimatedMinutes])).toEqual([["Tarea", ESTIMATED_MINUTES.task]]);
    expect(p.conflicts.map((c) => c.title)).toEqual(["Proyecto"]);
  });

  it("días sin disponibilidad (0 min) no reciben trabajo", () => {
    const p = buildPlan({ assignments: [a({ dueAt: due("2026-12-03") })], scope: "weekly", now, timeZone: TZ, availability: [0, 0, 0, 120, 0, 0, 0] });
    expect(p.days.find((d) => d.items.length)?.date).toBe("2026-12-02"); // miércoles = 3
  });
});

describe("recordatorios", () => {
  const prefs = { leadHours: [24, 2], dailySummary: true, weeklySummary: true };

  it("genera el aviso de 24 h dentro de su ventana y con clave única", () => {
    const r = computeReminders([a({ id: "x", dueAt: due("2026-12-01", "20:00") })], prefs, now, TZ);
    const due24 = r.filter((x) => x.kind === "due_reminder");
    expect(due24.map((x) => x.dedupeKey)).toEqual(["due:x:24"]);
    expect(due24[0]!.title).toMatch(/ — entrega mar 1 de dic$/);
  });

  it("vencida → aviso de vencida; completada → nada", () => {
    const r = computeReminders([a({ id: "v", dueAt: due("2026-11-30") }), a({ id: "c", dueAt: due("2026-11-30"), status: "completed", completedAt: now })], prefs, now, TZ);
    expect(r.filter((x) => x.assignmentId).map((x) => x.dedupeKey)).toEqual(["overdue:v"]);
  });

  it("resumen diario solo si hay algo que reportar; semanal solo los lunes", () => {
    expect(computeReminders([], prefs, now, TZ)).toEqual([]);
    const monday = zonedToUtc("2026-11-30", "08:00", TZ);
    const r = computeReminders([a({ dueAt: due("2026-12-03") })], prefs, monday, TZ);
    expect(r.map((x) => x.dedupeKey)).toEqual([`weekly:${isoWeek("2026-11-30")}`]);
    expect(r[0]!.body).toBe("1 entrega esta semana");
  });

  it("no genera resúmenes antes de las 7:00", () => {
    const early = zonedToUtc("2026-12-01", "06:00", TZ);
    expect(computeReminders([a({ dueAt: due("2026-12-01") })], prefs, early, TZ).some((x) => x.kind === "daily_summary")).toBe(false);
  });

  it("semana ISO correcta en cambio de año", () => {
    expect(isoWeek("2026-12-31")).toBe("2026-W53");
    expect(isoWeek("2027-01-04")).toBe("2027-W01");
  });
});
