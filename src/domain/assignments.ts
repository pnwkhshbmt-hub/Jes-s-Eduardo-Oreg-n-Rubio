import { calendarDaysBetween, localDate } from "./dates";

export type AssignmentStatus = "pending" | "in_progress" | "completed";
export type AssignmentPriority = "low" | "medium" | "high";
export type AssignmentKind = "task" | "project" | "exam" | "presentation" | "activity" | "other";

export const STATUS_LABEL: Record<AssignmentStatus, string> = {
  pending: "Pendiente",
  in_progress: "En proceso",
  completed: "Completada",
};
export const PRIORITY_LABEL: Record<AssignmentPriority, string> = { low: "Baja", medium: "Media", high: "Alta" };
export const KIND_LABEL: Record<AssignmentKind, string> = {
  task: "Tarea",
  project: "Proyecto",
  exam: "Examen",
  presentation: "Presentación",
  activity: "Actividad",
  other: "Otro",
};

/** Lo mínimo que la clasificación necesita de una actividad. */
export interface ClassifiableAssignment {
  status: AssignmentStatus;
  priority: AssignmentPriority;
  dueAt: Date | null;
  dueHasTime: boolean;
  completedAt: Date | null;
  createdAt: Date;
}

export type Bucket = "overdue" | "urgent" | "in_progress" | "upcoming" | "completed";

export const BUCKET_ORDER: Bucket[] = ["overdue", "urgent", "in_progress", "upcoming", "completed"];
export const BUCKET_LABEL: Record<Bucket, string> = {
  overdue: "Vencidas",
  urgent: "Urgentes",
  in_progress: "En proceso",
  upcoming: "Próximas",
  completed: "Completadas",
};

/** Ventana de urgencia: entrega dentro de las próximas 48 horas. */
export const URGENT_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * Clasificación automática. Una actividad completada NUNCA es vencida, y una
 * vencida nunca se presenta como completada: el estado "completed" manda.
 */
export function classify(a: ClassifiableAssignment, now: Date): Bucket {
  if (a.status === "completed") return "completed";
  if (a.dueAt && a.dueAt.getTime() < now.getTime()) return "overdue";
  if (a.dueAt && a.dueAt.getTime() - now.getTime() <= URGENT_WINDOW_MS) return "urgent";
  if (a.status === "in_progress") return "in_progress";
  return "upcoming";
}

const PRIORITY_RANK: Record<AssignmentPriority, number> = { high: 0, medium: 1, low: 2 };

/** Orden por urgencia: fecha más cercana primero; sin fecha al final; luego prioridad. */
export function compareByUrgency(a: ClassifiableAssignment, b: ClassifiableAssignment): number {
  if (a.status === "completed" && b.status === "completed") {
    return (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0);
  }
  const da = a.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const db = b.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  if (da !== db) return da - db;
  const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  return p !== 0 ? p : a.createdAt.getTime() - b.createdAt.getTime();
}

export function groupByBucket<T extends ClassifiableAssignment>(items: T[], now: Date): Record<Bucket, T[]> {
  const groups: Record<Bucket, T[]> = { overdue: [], urgent: [], in_progress: [], upcoming: [], completed: [] };
  for (const item of items) groups[classify(item, now)].push(item);
  for (const b of BUCKET_ORDER) groups[b].sort(compareByUrgency);
  return groups;
}

/**
 * Tiempo restante en lenguaje natural. Sin hora: por días de calendario
 * ("Vence hoy", "Vence mañana"). Con hora y menos de un día: horas/minutos.
 */
export function timeRemaining(dueAt: Date, dueHasTime: boolean, now: Date, timeZone: string): string {
  const diff = dueAt.getTime() - now.getTime();
  if (dueHasTime && Math.abs(diff) < 24 * 3_600_000) {
    const mins = Math.round(Math.abs(diff) / 60_000);
    const amount = mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`;
    return diff >= 0 ? `Vence en ${amount}` : `Venció hace ${amount}`;
  }
  const days = calendarDaysBetween(localDate(now, timeZone), localDate(dueAt, timeZone));
  if (days === 0) return diff >= 0 ? "Vence hoy" : "Venció hoy";
  if (days === 1) return "Vence mañana";
  if (days === -1) return "Venció ayer";
  return days > 0 ? `Vence en ${days} días` : `Venció hace ${-days} días`;
}
