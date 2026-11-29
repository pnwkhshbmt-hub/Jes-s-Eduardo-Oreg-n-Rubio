import { describe, expect, it } from "vitest";
import { classify, groupByBucket, timeRemaining, type ClassifiableAssignment } from "@/domain/assignments";
import { zonedToUtc } from "@/domain/dates";

const MX = "America/Mexico_City";
const now = zonedToUtc("2026-12-01", "10:00", MX); // martes 1 dic, 10:00

const a = (over: Partial<ClassifiableAssignment>): ClassifiableAssignment => ({
  status: "pending",
  priority: "medium",
  dueAt: null,
  dueHasTime: false,
  completedAt: null,
  createdAt: new Date("2026-11-01T00:00:00Z"),
  ...over,
});

describe("clasificación de pendientes", () => {
  it("completada nunca es vencida, aunque su fecha ya pasó", () => {
    expect(classify(a({ status: "completed", dueAt: zonedToUtc("2026-11-20", null, MX), completedAt: now }), now)).toBe(
      "completed",
    );
  });

  it("vencida: fecha pasada y no completada (también si estaba en proceso)", () => {
    expect(classify(a({ dueAt: zonedToUtc("2026-11-30", null, MX) }), now)).toBe("overdue");
    expect(classify(a({ status: "in_progress", dueAt: zonedToUtc("2026-12-01", "09:00", MX) }), now)).toBe("overdue");
  });

  it("urgente: entrega dentro de 48 horas", () => {
    expect(classify(a({ dueAt: zonedToUtc("2026-12-02", null, MX) }), now)).toBe("urgent");
    expect(classify(a({ dueAt: zonedToUtc("2026-12-03", "10:00", MX) }), now)).toBe("urgent");
  });

  it("en proceso con entrega lejana o sin fecha", () => {
    expect(classify(a({ status: "in_progress", dueAt: zonedToUtc("2026-12-10", null, MX) }), now)).toBe("in_progress");
    expect(classify(a({ status: "in_progress" }), now)).toBe("in_progress");
  });

  it("próxima: pendiente con fecha lejana o sin fecha", () => {
    expect(classify(a({ dueAt: zonedToUtc("2026-12-10", null, MX) }), now)).toBe("upcoming");
    expect(classify(a({}), now)).toBe("upcoming");
  });

  it("ordena por fecha más cercana, sin fecha al final y desempata por prioridad", () => {
    const items = [
      a({ dueAt: null, priority: "high" }),
      a({ dueAt: zonedToUtc("2026-12-12", null, MX), priority: "low" }),
      a({ dueAt: zonedToUtc("2026-12-12", null, MX), priority: "high" }),
      a({ dueAt: zonedToUtc("2026-12-08", null, MX) }),
    ];
    const g = groupByBucket(items, now);
    expect(g.upcoming.map((x) => [x.dueAt?.toISOString().slice(0, 10) ?? null, x.priority])).toEqual([
      ["2026-12-09", "medium"],
      ["2026-12-13", "high"],
      ["2026-12-13", "low"],
      [null, "high"],
    ]);
  });

  it("completadas: las más recientes primero", () => {
    const g = groupByBucket(
      [
        a({ status: "completed", completedAt: new Date("2026-11-20T00:00:00Z") }),
        a({ status: "completed", completedAt: new Date("2026-11-28T00:00:00Z") }),
      ],
      now,
    );
    expect(g.completed[0]!.completedAt!.toISOString()).toBe("2026-11-28T00:00:00.000Z");
  });
});

describe("tiempo restante", () => {
  it.each([
    ["2026-12-01", null, "Vence hoy"],
    ["2026-12-02", null, "Vence mañana"],
    ["2026-12-05", null, "Vence en 4 días"],
    ["2026-11-30", null, "Venció ayer"],
    ["2026-11-27", null, "Venció hace 4 días"],
    ["2026-12-01", "13:00", "Vence en 3 h"],
    ["2026-12-01", "10:40", "Vence en 40 min"],
    ["2026-12-01", "08:00", "Venció hace 2 h"],
  ] as const)("%s %s → %s", (date, time, text) => {
    expect(timeRemaining(zonedToUtc(date, time, MX), time !== null, now, MX)).toBe(text);
  });
});
