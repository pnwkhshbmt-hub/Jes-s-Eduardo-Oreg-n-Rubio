/**
 * Cálculos de rendimiento. Escala de presentación 0–10.
 * Reglas:
 *  · Promedio "registrado": solo calificaciones confirmadas (source=registered).
 *  · Promedio "estimado": registradas + estimadas; se muestra aparte.
 *  · "Pendientes de confirmar" nunca entran en un promedio.
 *  · Ponderación: si TODAS las calificaciones consideradas tienen peso, se
 *    pondera; si ninguna, promedio simple; si es mixto, promedio simple y se
 *    avisa que la ponderación está incompleta.
 */

export type GradeSource = "registered" | "estimated" | "pending_confirmation";

export const GRADE_SOURCE_LABEL: Record<GradeSource, string> = {
  registered: "Registrada",
  estimated: "Estimada",
  pending_confirmation: "Pendiente de confirmar",
};

export interface GradeInput {
  subjectId: string;
  score: number;
  maxScore: number;
  weight: number | null;
  source: GradeSource;
  /** "YYYY-MM-DD" */
  date: string;
}

export interface AverageResult {
  value: number;
  count: number;
  weighted: boolean;
  weightsIncomplete: boolean;
}

export const toTen = (g: Pick<GradeInput, "score" | "maxScore">) => (g.score / g.maxScore) * 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function average(grades: GradeInput[]): AverageResult | null {
  if (grades.length === 0) return null;
  const withWeight = grades.filter((g) => g.weight !== null && g.weight > 0);
  if (withWeight.length === grades.length) {
    const total = withWeight.reduce((s, g) => s + (g.weight as number), 0);
    const value = withWeight.reduce((s, g) => s + toTen(g) * (g.weight as number), 0) / total;
    return { value: round2(value), count: grades.length, weighted: true, weightsIncomplete: false };
  }
  const value = grades.reduce((s, g) => s + toTen(g), 0) / grades.length;
  return { value: round2(value), count: grades.length, weighted: false, weightsIncomplete: withWeight.length > 0 };
}

export interface SubjectPerformance {
  subjectId: string;
  registered: AverageResult | null;
  estimated: AverageResult | null;
  pendingConfirmation: number;
}

export function subjectPerformance(subjectId: string, grades: GradeInput[]): SubjectPerformance {
  const own = grades.filter((g) => g.subjectId === subjectId);
  const registered = own.filter((g) => g.source === "registered");
  const withEstimates = own.filter((g) => g.source !== "pending_confirmation");
  const hasEstimates = own.some((g) => g.source === "estimated");
  return {
    subjectId,
    registered: average(registered),
    estimated: hasEstimates ? average(withEstimates) : null,
    pendingConfirmation: own.filter((g) => g.source === "pending_confirmation").length,
  };
}

/** Promedio general: media de los promedios registrados de cada materia con datos. */
export function overallAverage(perf: SubjectPerformance[]): { value: number; subjects: number } | null {
  const withData = perf.filter((p) => p.registered);
  if (withData.length === 0) return null;
  const value = withData.reduce((s, p) => s + p.registered!.value, 0) / withData.length;
  return { value: round2(value), subjects: withData.length };
}

/**
 * Cumplimiento: completadas / (completadas + vencidas sin completar).
 * Las pendientes que aún no vencen no cuentan. null si no hay base.
 */
export function completionRate(completed: number, overdue: number): number | null {
  const base = completed + overdue;
  return base === 0 ? null : Math.round((completed / base) * 100);
}

/** Umbral bajo el cual una materia requiere atención (escala 0–10). */
export const ATTENTION_THRESHOLD = 7;

/** Evolución mensual del promedio registrado ("YYYY-MM" → promedio). */
export function monthlyEvolution(grades: GradeInput[]): Array<{ month: string; value: number; count: number }> {
  const byMonth = new Map<string, GradeInput[]>();
  for (const g of grades.filter((x) => x.source === "registered")) {
    const m = g.date.slice(0, 7);
    byMonth.set(m, [...(byMonth.get(m) ?? []), g]);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, gs]) => {
      const avg = average(gs)!;
      return { month, value: avg.value, count: avg.count };
    });
}
