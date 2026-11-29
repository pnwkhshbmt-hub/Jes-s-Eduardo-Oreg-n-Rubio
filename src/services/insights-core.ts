import "server-only";
import type { Tx } from "@/lib/db/transaction";
import { classify } from "@/domain/assignments";
import { addDays, localDate } from "@/domain/dates";
import { buildPlan, type PlanProposal } from "@/domain/planning";
import { detectRisks, type Risk } from "@/domain/risks";
import { computeReminders } from "@/domain/reminders";
import { subjectPerformance, overallAverage, completionRate, type GradeInput } from "@/domain/grades";
import { listAssignments } from "@/data/academic/assignments";
import { listGrades } from "@/data/academic/grades";
import { listSubjects } from "@/data/academic/subjects";
import { getPreferences } from "@/data/preferences";
import * as plans from "@/data/plans";
import * as notices from "@/data/notifications";

/**
 * Inteligencia y automatización sobre datos reales. Todas las funciones
 * reciben una transacción ya abierta bajo RLS (las usan la interfaz, RUBIO,
 * el proceso programado y las pruebas).
 */

const toGradeInputs = (grades: Awaited<ReturnType<typeof listGrades>>): GradeInput[] =>
  grades.map((g) => ({ subjectId: g.subjectId, score: g.score, maxScore: g.maxScore, weight: g.weight, source: g.source, date: g.gradedOn ?? g.createdAt.toISOString().slice(0, 10) }));

export async function computeRisks(tx: Tx, now: Date, timeZone: string): Promise<Risk[]> {
  const [assignments, subjects, grades] = [await listAssignments(tx), await listSubjects(tx), await listGrades(tx)];
  const g = toGradeInputs(grades);
  return detectRisks(
    assignments,
    subjects.map((s) => ({ id: s.id, name: s.name, average: subjectPerformance(s.id, g).registered?.value ?? null })),
    now,
    timeZone,
  );
}

export function planSummary(p: PlanProposal): string {
  const total = p.days.reduce((n, d) => n + d.items.length, 0);
  const base = `${total} actividad${total === 1 ? "" : "es"} ${p.scope === "daily" ? "para hoy" : "en 7 días"}`;
  return `${base}${p.conflicts.length ? `; ${p.conflicts.length} no caben antes de su entrega` : ""}${p.usesAvailability ? "" : "; sin horarios (no hay disponibilidad registrada)"}.`;
}

export type GenerateResult =
  | { ok: true; planId: string; proposal: PlanProposal; summary: string }
  | { ok: false; error: string; planId?: string };

/** Genera y guarda una propuesta. Si ya hay un plan aceptado vigente, no lo sustituye. */
export async function generatePlan(tx: Tx, ownerId: string, scope: "daily" | "weekly", now: Date, timeZone: string): Promise<GenerateResult> {
  const today = localDate(now, timeZone);
  const existing = await plans.findActivePlan(tx, scope, today);
  if (existing && existing.status !== "proposed" && existing.startsOn === today) {
    return { ok: false, error: "Ya tienes un plan aceptado para este periodo. Recházalo si quieres generar otro.", planId: existing.id };
  }
  const prefs = await getPreferences(tx);
  const proposal = buildPlan({ assignments: await listAssignments(tx), scope, now, timeZone, availability: prefs.studyMinutes });
  const summary = planSummary(proposal);
  const planId = await plans.savePlan(tx, ownerId, proposal, summary);
  return { ok: true, planId, proposal, summary };
}

/** Crea los avisos que correspondan (sin duplicar). Devuelve cuántos son nuevos. */
export async function syncReminders(tx: Tx, ownerId: string, now: Date, timeZone: string): Promise<number> {
  const prefs = await getPreferences(tx);
  const drafts = computeReminders(await listAssignments(tx), prefs, now, timeZone);
  return notices.insertReminders(tx, ownerId, drafts);
}

export interface WeeklyReport {
  from: string;
  to: string;
  completed: { title: string; subjectName: string; completedAt: Date }[];
  upcoming: { id: string; title: string; subjectName: string; dueAt: Date; dueHasTime: boolean }[];
  overdue: { id: string; title: string; subjectName: string; dueAt: Date }[];
  gradesInPeriod: { title: string; subjectName: string; score: number; maxScore: number; source: string }[];
  overall: { value: number; subjects: number } | null;
  completion: number | null;
  subjects: { name: string; average: number | null; open: number; overdue: number }[];
  risks: Risk[];
}

/** Reporte de los últimos 7 días y de lo que viene en los próximos 7. */
export async function buildWeeklyReport(tx: Tx, now: Date, timeZone: string): Promise<WeeklyReport> {
  const today = localDate(now, timeZone);
  const from = addDays(today, -6);
  const nextEnd = addDays(today, 7);
  const [assignments, subjects, grades] = [await listAssignments(tx), await listSubjects(tx), await listGrades(tx)];
  const g = toGradeInputs(grades);
  const inRange = (d: Date | null, a: string, b: string) => d !== null && localDate(d, timeZone) >= a && localDate(d, timeZone) <= b;
  const perf = subjects.map((s) => subjectPerformance(s.id, g));
  const completedCount = assignments.filter((a) => a.status === "completed").length;
  const overdue = assignments.filter((a) => classify(a, now) === "overdue");

  return {
    from,
    to: today,
    completed: assignments
      .filter((a) => a.status === "completed" && inRange(a.completedAt, from, today))
      .map((a) => ({ title: a.title, subjectName: a.subjectName, completedAt: a.completedAt! })),
    upcoming: assignments
      .filter((a) => a.status !== "completed" && a.dueAt && a.dueAt.getTime() >= now.getTime() && inRange(a.dueAt, today, nextEnd))
      .sort((x, y) => x.dueAt!.getTime() - y.dueAt!.getTime())
      .map((a) => ({ id: a.id, title: a.title, subjectName: a.subjectName, dueAt: a.dueAt!, dueHasTime: a.dueHasTime })),
    overdue: overdue.map((a) => ({ id: a.id, title: a.title, subjectName: a.subjectName, dueAt: a.dueAt! })),
    gradesInPeriod: grades
      .filter((x) => (x.gradedOn ?? x.createdAt.toISOString().slice(0, 10)) >= from)
      .map((x) => ({ title: x.title, subjectName: x.subjectName, score: x.score, maxScore: x.maxScore, source: x.source })),
    overall: overallAverage(perf),
    completion: completionRate(completedCount, overdue.length),
    subjects: subjects
      .map((s, i) => {
        const list = assignments.filter((a) => a.subjectId === s.id);
        return {
          name: s.name,
          average: perf[i]!.registered?.value ?? null,
          open: list.filter((a) => a.status !== "completed").length,
          overdue: list.filter((a) => classify(a, now) === "overdue").length,
        };
      })
      .filter((s) => s.average !== null || s.open > 0),
    risks: await computeRisks(tx, now, timeZone),
  };
}
