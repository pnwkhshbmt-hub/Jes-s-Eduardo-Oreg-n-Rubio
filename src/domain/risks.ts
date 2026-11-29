import { classify, type AssignmentKind, type ClassifiableAssignment } from "./assignments";
import { localDate } from "./dates";
import { ATTENTION_THRESHOLD } from "./grades";

/**
 * Detección de riesgos académicos a partir de datos reales.
 * Severidad: critical > serious > warning. Cada riesgo explica su causa y
 * enlaza las actividades o la materia involucradas.
 */
export type Severity = "critical" | "serious" | "warning";
export type RiskKind = "overdue" | "due_soon" | "overloaded_day" | "accumulation" | "low_performance";

export interface Risk {
  kind: RiskKind;
  severity: Severity;
  title: string;
  detail: string;
  assignmentIds: string[];
  subjectId?: string;
  /** Fecha local afectada (días con exceso de trabajo). */
  date?: string;
}

export interface RiskAssignment extends ClassifiableAssignment {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  kind: AssignmentKind;
}

export interface RiskSubject {
  id: string;
  name: string;
  /** Promedio registrado 0–10, o null si no hay calificaciones registradas. */
  average: number | null;
}

/** Entregas el mismo día a partir de las cuales el día se considera sobrecargado. */
export const OVERLOAD_THRESHOLD = 3;
/** Actividades abiertas en una materia a partir de las cuales hay acumulación. */
export const ACCUMULATION_THRESHOLD = 4;
/** Horizonte para buscar días sobrecargados. */
export const OVERLOAD_HORIZON_DAYS = 14;

const RANK: Record<Severity, number> = { critical: 0, serious: 1, warning: 2 };

export function detectRisks(assignments: RiskAssignment[], subjects: RiskSubject[], now: Date, timeZone: string): Risk[] {
  const risks: Risk[] = [];
  const open = assignments.filter((a) => a.status !== "completed");

  for (const a of open) {
    const bucket = classify(a, now);
    if (bucket === "overdue") {
      risks.push({ kind: "overdue", severity: "critical", title: `Vencida: ${a.title}`, detail: `${a.subjectName}. No se ha marcado como completada.`, assignmentIds: [a.id], subjectId: a.subjectId });
    } else if (bucket === "urgent" && a.status !== "in_progress") {
      risks.push({ kind: "due_soon", severity: "serious", title: `Entrega cercana sin empezar: ${a.title}`, detail: `${a.subjectName}. Vence en menos de 48 horas y sigue pendiente.`, assignmentIds: [a.id], subjectId: a.subjectId });
    }
  }

  // Días con exceso de entregas (solo futuro cercano).
  const horizon = now.getTime() + OVERLOAD_HORIZON_DAYS * 86_400_000;
  const byDay = new Map<string, RiskAssignment[]>();
  for (const a of open) {
    if (!a.dueAt || a.dueAt.getTime() < now.getTime() || a.dueAt.getTime() > horizon) continue;
    const d = localDate(a.dueAt, timeZone);
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }
  for (const [date, list] of [...byDay.entries()].sort(([x], [y]) => x.localeCompare(y))) {
    if (list.length >= OVERLOAD_THRESHOLD) {
      risks.push({
        kind: "overloaded_day",
        severity: list.length > OVERLOAD_THRESHOLD ? "serious" : "warning",
        title: `${list.length} entregas el mismo día`,
        detail: list.map((a) => `${a.title} (${a.subjectName})`).join(", "),
        assignmentIds: list.map((a) => a.id),
        date,
      });
    }
  }

  // Acumulación por materia.
  const bySubject = new Map<string, RiskAssignment[]>();
  for (const a of open) bySubject.set(a.subjectId, [...(bySubject.get(a.subjectId) ?? []), a]);
  for (const [subjectId, list] of bySubject) {
    if (list.length >= ACCUMULATION_THRESHOLD) {
      risks.push({ kind: "accumulation", severity: "warning", title: `Acumulación en ${list[0]!.subjectName}`, detail: `${list.length} actividades abiertas.`, assignmentIds: list.map((a) => a.id), subjectId });
    }
  }

  // Bajo rendimiento (solo con calificaciones registradas).
  for (const s of subjects) {
    if (s.average !== null && s.average < ATTENTION_THRESHOLD) {
      risks.push({
        kind: "low_performance",
        severity: s.average < 6 ? "critical" : "serious",
        title: `Rendimiento bajo en ${s.name}`,
        detail: `Promedio registrado ${s.average.toFixed(1)} de 10.`,
        assignmentIds: [],
        subjectId: s.id,
      });
    }
  }

  return risks.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
