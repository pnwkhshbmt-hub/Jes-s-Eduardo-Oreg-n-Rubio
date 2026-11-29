import { classify, compareByUrgency, type AssignmentKind, type ClassifiableAssignment } from "./assignments";
import { addDays, calendarDaysBetween, localDate } from "./dates";

/**
 * Planificación diaria y semanal.
 *
 * Sin disponibilidad registrada NO se inventan horarios ni duraciones: el plan
 * es un orden de trabajo por día. Con disponibilidad (minutos por día de la
 * semana) se asignan duraciones ESTIMADAS por tipo de actividad, marcadas como
 * estimadas, y se respeta la capacidad de cada día.
 */
export interface PlanAssignment extends ClassifiableAssignment {
  id: string;
  title: string;
  subjectName: string;
  kind: AssignmentKind;
}

export interface PlannedItem {
  assignmentId: string;
  title: string;
  subjectName: string;
  /** Solo con disponibilidad registrada; siempre estimado. */
  estimatedMinutes: number | null;
  reason: string;
}

export interface PlanDay {
  date: string;
  /** Minutos disponibles ese día, si se conocen. */
  availableMinutes: number | null;
  items: PlannedItem[];
}

export interface PlanConflict {
  assignmentId: string;
  title: string;
  detail: string;
}

export interface PlanProposal {
  scope: "daily" | "weekly";
  startsOn: string;
  endsOn: string;
  days: PlanDay[];
  conflicts: PlanConflict[];
  usesAvailability: boolean;
}

/** Duración estimada por tipo (minutos). Se presenta siempre como estimación. */
export const ESTIMATED_MINUTES: Record<AssignmentKind, number> = {
  task: 45,
  activity: 30,
  presentation: 60,
  project: 90,
  exam: 90,
  other: 45,
};

/** Máximo de actividades por día cuando no se conoce la disponibilidad. */
export const MAX_ITEMS_PER_DAY_WITHOUT_AVAILABILITY = 3;

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

function reasonFor(a: PlanAssignment, now: Date, timeZone: string): string {
  const b = classify(a, now);
  if (b === "overdue") return "Vencida: atender primero";
  if (!a.dueAt) return "Sin fecha de entrega";
  const days = calendarDaysBetween(localDate(now, timeZone), localDate(a.dueAt, timeZone));
  if (days <= 0) return "Se entrega hoy";
  if (days === 1) return "Se entrega mañana";
  return `Se entrega en ${days} días`;
}

/**
 * @param availability minutos por día de la semana (0 = domingo … 6 = sábado), o null.
 */
export function buildPlan(params: {
  assignments: PlanAssignment[];
  scope: "daily" | "weekly";
  now: Date;
  timeZone: string;
  availability: number[] | null;
}): PlanProposal {
  const { now, timeZone, availability } = params;
  const today = localDate(now, timeZone);
  const length = params.scope === "daily" ? 1 : 7;
  const endsOn = addDays(today, length - 1);
  const usesAvailability = Array.isArray(availability) && availability.length === 7 && availability.some((m) => m > 0);

  const days: PlanDay[] = Array.from({ length }, (_, i) => {
    const date = addDays(today, i);
    return { date, availableMinutes: usesAvailability ? availability![weekday(date)]! : null, items: [] };
  });
  const remaining = days.map((d) => d.availableMinutes ?? Number.POSITIVE_INFINITY);
  const conflicts: PlanConflict[] = [];

  const candidates = params.assignments
    .filter((a) => a.status !== "completed")
    .filter((a) => {
      // Diario: lo vencido, lo que vence en los próximos 2 días y lo que está en proceso.
      if (params.scope === "daily") {
        const b = classify(a, now);
        return b === "overdue" || b === "urgent" || a.status === "in_progress";
      }
      // Semanal: lo que vence dentro de la semana (o ya venció) y lo que está en proceso.
      return !a.dueAt || localDate(a.dueAt, timeZone) <= endsOn || a.status === "in_progress";
    })
    .filter((a) => params.scope === "daily" || a.dueAt || a.status === "in_progress")
    .sort(compareByUrgency);

  for (const a of candidates) {
    const minutes = usesAvailability ? ESTIMATED_MINUTES[a.kind] : null;
    const dueIndex = a.dueAt ? Math.min(length - 1, calendarDaysBetween(today, localDate(a.dueAt, timeZone))) : length - 1;
    // Se trabaja ANTES del día de entrega cuando es posible (un día de margen).
    const latest = Math.max(0, Math.min(length - 1, dueIndex - (dueIndex > 0 ? 1 : 0)));
    let placed = -1;

    if (usesAvailability) {
      for (let i = 0; i <= latest; i++) {
        if (remaining[i]! >= minutes!) {
          placed = i;
          break;
        }
      }
    } else {
      // Sin disponibilidad: lo más cercano a la fecha límite, sin pasar de 3 por día.
      for (let i = latest; i >= 0; i--) {
        if (days[i]!.items.length < MAX_ITEMS_PER_DAY_WITHOUT_AVAILABILITY) {
          placed = i;
          break;
        }
      }
    }

    if (placed === -1) {
      conflicts.push({
        assignmentId: a.id,
        title: a.title,
        detail: usesAvailability
          ? `No cabe antes de su entrega con el tiempo disponible (estimado ${minutes} min).`
          : "Demasiadas actividades para los días previos a su entrega.",
      });
      continue;
    }
    if (minutes !== null) remaining[placed]! -= minutes;
    days[placed]!.items.push({ assignmentId: a.id, title: a.title, subjectName: a.subjectName, estimatedMinutes: minutes, reason: reasonFor(a, now, timeZone) });
  }

  return { scope: params.scope, startsOn: today, endsOn, days, conflicts, usesAvailability };
}
