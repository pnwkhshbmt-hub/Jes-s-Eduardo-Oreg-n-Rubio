import type { ClassifiableAssignment } from "./assignments";
import { addDays, formatDue, localDate, zonedToUtc } from "./dates";

/**
 * Recordatorios. Cada uno tiene una clave de deduplicación: aunque el proceso
 * se ejecute muchas veces, nunca se crea el mismo aviso dos veces.
 * Solo se generan avisos útiles: nada para actividades completadas ni
 * recordatorios cuyo momento ya pasó sin relevancia.
 */
export interface ReminderAssignment extends ClassifiableAssignment {
  id: string;
  title: string;
  subjectName: string;
}

export interface ReminderPrefs {
  leadHours: number[];
  dailySummary: boolean;
  weeklySummary: boolean;
}

export interface ReminderDraft {
  kind: "due_reminder" | "overdue" | "daily_summary" | "weekly_summary";
  assignmentId: string | null;
  title: string;
  body: string | null;
  scheduledFor: Date;
  dedupeKey: string;
}

/** Hora local del resumen diario y semanal (lunes). */
export const SUMMARY_TIME = "07:00";

function isoWeek(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function computeReminders(assignments: ReminderAssignment[], prefs: ReminderPrefs, now: Date, timeZone: string): ReminderDraft[] {
  const out: ReminderDraft[] = [];
  const open = assignments.filter((a) => a.status !== "completed" && a.dueAt);

  for (const a of open) {
    const due = a.dueAt!.getTime();
    for (const h of prefs.leadHours) {
      const at = due - h * 3_600_000;
      // Solo mientras aún sea útil: entre el momento del aviso y la entrega.
      if (at <= now.getTime() && now.getTime() < due) {
        out.push({
          kind: "due_reminder",
          assignmentId: a.id,
          // Fecha exacta de entrega (siempre cierta), no la anticipación del aviso.
          title: `${a.title} — entrega ${formatDue(a.dueAt!, a.dueHasTime, timeZone)}`,
          body: a.subjectName,
          scheduledFor: new Date(at),
          dedupeKey: `due:${a.id}:${h}`,
        });
      }
    }
    if (due < now.getTime()) {
      out.push({ kind: "overdue", assignmentId: a.id, title: `${a.title} está vencida`, body: a.subjectName, scheduledFor: new Date(due), dedupeKey: `overdue:${a.id}` });
    }
  }

  const today = localDate(now, timeZone);
  const summaryAt = zonedToUtc(today, SUMMARY_TIME, timeZone);
  if (now >= summaryAt) {
    const todayCount = open.filter((a) => localDate(a.dueAt!, timeZone) === today).length;
    const overdue = open.filter((a) => a.dueAt!.getTime() < now.getTime()).length;
    if (prefs.dailySummary && (todayCount > 0 || overdue > 0)) {
      out.push({
        kind: "daily_summary",
        assignmentId: null,
        title: "Resumen del día",
        body: [todayCount ? `${todayCount} entrega${todayCount === 1 ? "" : "s"} hoy` : null, overdue ? `${overdue} vencida${overdue === 1 ? "" : "s"}` : null].filter(Boolean).join(" · "),
        scheduledFor: summaryAt,
        dedupeKey: `daily:${today}`,
      });
    }
    const isMonday = new Date(`${today}T12:00:00Z`).getUTCDay() === 1;
    if (prefs.weeklySummary && isMonday) {
      const weekEnd = addDays(today, 6);
      const thisWeek = open.filter((a) => {
        const d = localDate(a.dueAt!, timeZone);
        return d >= today && d <= weekEnd;
      }).length;
      out.push({
        kind: "weekly_summary",
        assignmentId: null,
        title: "Resumen de la semana",
        body: `${thisWeek} entrega${thisWeek === 1 ? "" : "s"} esta semana${overdue ? ` · ${overdue} vencida${overdue === 1 ? "" : "s"}` : ""}`,
        scheduledFor: summaryAt,
        dedupeKey: `weekly:${isoWeek(today)}`,
      });
    }
  }
  return out;
}

export { isoWeek };
