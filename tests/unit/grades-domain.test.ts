import { describe, expect, it } from "vitest";
import {
  average,
  completionRate,
  monthlyEvolution,
  overallAverage,
  subjectPerformance,
  type GradeInput,
} from "@/domain/grades";

const g = (over: Partial<GradeInput>): GradeInput => ({
  subjectId: "mate",
  score: 8,
  maxScore: 10,
  weight: null,
  source: "registered",
  date: "2026-11-10",
  ...over,
});

describe("promedios", () => {
  it("sin datos no inventa un promedio", () => {
    expect(average([])).toBeNull();
    expect(overallAverage([])).toBeNull();
  });

  it("normaliza a escala 0–10 con distintos máximos", () => {
    expect(average([g({ score: 18, maxScore: 20 }), g({ score: 70, maxScore: 100 })])!.value).toBe(8);
  });

  it("pondera cuando todas tienen peso", () => {
    const r = average([g({ score: 10, weight: 60 }), g({ score: 5, weight: 40 })])!;
    expect(r).toEqual({ value: 8, count: 2, weighted: true, weightsIncomplete: false });
  });

  it("ponderación mixta: promedio simple y aviso", () => {
    const r = average([g({ score: 10, weight: 60 }), g({ score: 5 })])!;
    expect(r).toEqual({ value: 7.5, count: 2, weighted: false, weightsIncomplete: true });
  });

  it("separa registradas, estimadas y pendientes de confirmar", () => {
    const p = subjectPerformance("mate", [
      g({ score: 9 }),
      g({ score: 5, source: "estimated" }),
      g({ score: 0, source: "pending_confirmation" }),
      g({ subjectId: "otra", score: 2 }),
    ]);
    expect(p.registered!.value).toBe(9);
    expect(p.estimated!.value).toBe(7);
    expect(p.pendingConfirmation).toBe(1);
  });

  it("sin estimadas, el promedio estimado no existe", () => {
    expect(subjectPerformance("mate", [g({})]).estimated).toBeNull();
  });

  it("las pendientes de confirmar nunca producen promedio", () => {
    expect(subjectPerformance("mate", [g({ source: "pending_confirmation" })]).registered).toBeNull();
  });

  it("promedio general = media de las materias con datos registrados", () => {
    const perf = [
      subjectPerformance("a", [g({ subjectId: "a", score: 10 }), g({ subjectId: "a", score: 8 })]),
      subjectPerformance("b", [g({ subjectId: "b", score: 6 })]),
      subjectPerformance("c", []),
    ];
    expect(overallAverage(perf)).toEqual({ value: 7.5, subjects: 2 });
  });
});

describe("cumplimiento y evolución", () => {
  it("cumplimiento = completadas / (completadas + vencidas)", () => {
    expect(completionRate(3, 1)).toBe(75);
    expect(completionRate(0, 0)).toBeNull();
  });

  it("evolución mensual solo con registradas y en orden", () => {
    expect(
      monthlyEvolution([
        g({ date: "2026-11-02", score: 6 }),
        g({ date: "2026-10-15", score: 8 }),
        g({ date: "2026-11-20", score: 10 }),
        g({ date: "2026-12-01", score: 1, source: "estimated" }),
      ]),
    ).toEqual([
      { month: "2026-10", value: 8, count: 1 },
      { month: "2026-11", value: 8, count: 2 },
    ]);
  });
});
