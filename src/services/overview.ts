import "server-only";
import { withOwnerTx } from "@/lib/db/owner";
import { classify, groupByBucket, type Bucket } from "@/domain/assignments";
import {
  ATTENTION_THRESHOLD,
  completionRate,
  monthlyEvolution,
  overallAverage,
  subjectPerformance,
  type GradeInput,
} from "@/domain/grades";
import { listAssignments, type Assignment } from "@/data/academic/assignments";
import { listGrades } from "@/data/academic/grades";
import { listSubjects } from "@/data/academic/subjects";

/** Pendientes agrupados y ordenados (consulta real a la BD). */
export async function getPendingOverview(now: Date) {
  const items = await withOwnerTx((tx) => listAssignments(tx));
  return groupByBucket(items, now);
}

/** Resumen breve para el inicio. */
export async function getDashboardSummary(now: Date) {
  const groups = await getPendingOverview(now);
  const counts = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])) as Record<Bucket, number>;
  const next = [...groups.overdue, ...groups.urgent, ...groups.in_progress, ...groups.upcoming].slice(0, 3);
  return { counts, next, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

export interface SubjectRow {
  id: string;
  slug: string;
  name: string;
  perf: ReturnType<typeof subjectPerformance>;
  completed: number;
  open: number;
  overdue: number;
  attentionReasons: string[];
}

export async function getPerformance(now: Date) {
  const { subjects, assignments, grades } = await withOwnerTx(async (tx) => ({
    subjects: await listSubjects(tx),
    assignments: await listAssignments(tx),
    grades: await listGrades(tx),
  }));

  const gradeInputs: GradeInput[] = grades.map((g) => ({
    subjectId: g.subjectId,
    score: g.score,
    maxScore: g.maxScore,
    weight: g.weight,
    source: g.source,
    date: g.gradedOn ?? g.createdAt.toISOString().slice(0, 10),
  }));

  const bySubject = (id: string) => assignments.filter((a) => a.subjectId === id);
  const count = (list: Assignment[], b: Bucket) => list.filter((a) => classify(a, now) === b).length;

  const rows: SubjectRow[] = subjects.map((s) => {
    const list = bySubject(s.id);
    const perf = subjectPerformance(s.id, gradeInputs);
    const overdue = count(list, "overdue");
    const reasons: string[] = [];
    if (perf.registered && perf.registered.value < ATTENTION_THRESHOLD) reasons.push(`Promedio ${perf.registered.value.toFixed(1)}`);
    if (overdue > 0) reasons.push(overdue === 1 ? "1 actividad vencida" : `${overdue} actividades vencidas`);
    return {
      id: s.id,
      slug: s.slug,
      name: s.name,
      perf,
      completed: count(list, "completed"),
      open: list.length - count(list, "completed"),
      overdue,
      attentionReasons: reasons,
    };
  });

  const completed = rows.reduce((n, r) => n + r.completed, 0);
  const overdue = rows.reduce((n, r) => n + r.overdue, 0);
  const ranked = rows.filter((r) => r.perf.registered).sort((a, b) => b.perf.registered!.value - a.perf.registered!.value);

  return {
    rows,
    overall: overallAverage(rows.map((r) => r.perf)),
    completion: completionRate(completed, overdue),
    completed,
    open: rows.reduce((n, r) => n + r.open, 0),
    overdue,
    best: ranked.filter((r) => r.perf.registered!.value >= ATTENTION_THRESHOLD).slice(0, 3),
    attention: rows.filter((r) => r.attentionReasons.length > 0),
    evolution: monthlyEvolution(gradeInputs),
    grades,
    pendingConfirmation: grades.filter((g) => g.source === "pending_confirmation").length,
  };
}
