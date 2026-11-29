import "server-only";
import type { Tx } from "@/lib/db/transaction";
import type { PlanProposal } from "@/domain/planning";

export type PlanStatus = "proposed" | "accepted" | "modified" | "rejected";
export type SessionStatus = "planned" | "done" | "skipped";

export interface StoredSession {
  id: string;
  assignmentId: string | null;
  title: string;
  subjectName: string | null;
  assignmentStatus: string | null;
  scheduledOn: string;
  durationMinutes: number | null;
  position: number;
  status: SessionStatus;
  note: string | null;
}

export interface StoredPlan {
  id: string;
  scope: "daily" | "weekly";
  startsOn: string;
  endsOn: string;
  status: PlanStatus;
  summary: string | null;
  sessions: StoredSession[];
}

/** Guarda una propuesta (estado proposed). Sustituye a una propuesta previa del mismo alcance y día. */
export async function savePlan(tx: Tx, ownerId: string, p: PlanProposal, summary: string): Promise<string> {
  await tx.query("update study_plans set status = 'rejected' where scope = $1 and starts_on = $2 and status = 'proposed'", [p.scope, p.startsOn]);
  const plan = await tx.one<{ id: string }>(
    "insert into study_plans (owner_id, scope, starts_on, ends_on, status, summary) values ($1, $2, $3, $4, 'proposed', $5) returning id",
    [ownerId, p.scope, p.startsOn, p.endsOn, summary],
  );
  for (const day of p.days) {
    for (const [i, item] of day.items.entries()) {
      await tx.query(
        `insert into study_sessions (owner_id, plan_id, assignment_id, scheduled_on, duration_minutes, position, note)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [ownerId, plan!.id, item.assignmentId, day.date, item.estimatedMinutes, i, item.reason],
      );
    }
  }
  return plan!.id;
}

/** Plan vigente (no rechazado) del alcance indicado que cubre `today`. */
export async function findActivePlan(tx: Tx, scope: "daily" | "weekly", today: string): Promise<StoredPlan | null> {
  const p = await tx.one(
    `select id, scope, to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on, status, summary
     from study_plans where scope = $1 and status <> 'rejected' and starts_on <= $2 and ends_on >= $2
     order by starts_on desc, created_at desc limit 1`,
    [scope, today],
  );
  if (!p) return null;
  const sessions = await tx.query(
    `select s.id, s.assignment_id, coalesce(a.title, 'Actividad eliminada') as title, sub.name as subject_name, a.status as assignment_status,
            to_char(s.scheduled_on, 'YYYY-MM-DD') as scheduled_on, s.duration_minutes, s.position, s.status, s.note
     from study_sessions s
     left join assignments a on a.id = s.assignment_id
     left join subjects sub on sub.id = a.subject_id
     where s.plan_id = $1 order by s.scheduled_on, s.position`,
    [p.id],
  );
  return {
    id: p.id as string,
    scope: p.scope as StoredPlan["scope"],
    startsOn: p.starts_on as string,
    endsOn: p.ends_on as string,
    status: p.status as PlanStatus,
    summary: (p.summary as string | null) ?? null,
    sessions: sessions.map((s) => ({
      id: s.id as string,
      assignmentId: (s.assignment_id as string | null) ?? null,
      title: s.title as string,
      subjectName: (s.subject_name as string | null) ?? null,
      assignmentStatus: (s.assignment_status as string | null) ?? null,
      scheduledOn: s.scheduled_on as string,
      durationMinutes: (s.duration_minutes as number | null) ?? null,
      position: s.position as number,
      status: s.status as SessionStatus,
      note: (s.note as string | null) ?? null,
    })),
  };
}

export async function setPlanStatus(tx: Tx, planId: string, status: PlanStatus): Promise<boolean> {
  return (await tx.query("update study_plans set status = $2 where id = $1 and status <> 'rejected' returning id", [planId, status])).length === 1;
}

/** Mover una sesión a otro día del mismo plan. Un plan ya aceptado pasa a "modificado"; una propuesta sigue siendo propuesta. */
export async function moveSession(tx: Tx, sessionId: string, date: string): Promise<boolean> {
  const rows = await tx.query(
    `update study_sessions s set scheduled_on = $2,
            position = coalesce((select max(position) + 1 from study_sessions x where x.plan_id = s.plan_id and x.scheduled_on = $2), 0)
     from study_plans p
     where s.id = $1 and p.id = s.plan_id and p.status <> 'rejected' and $2::date between p.starts_on and p.ends_on
     returning s.plan_id`,
    [sessionId, date],
  );
  if (rows.length !== 1) return false;
  await markModified(tx, rows[0]!.plan_id as string);
  return true;
}

async function markModified(tx: Tx, planId: string) {
  await tx.query("update study_plans set status = 'modified' where id = $1 and status = 'accepted'", [planId]);
}

export async function removeSession(tx: Tx, sessionId: string): Promise<boolean> {
  const rows = await tx.query(
    `delete from study_sessions s using study_plans p
     where s.id = $1 and p.id = s.plan_id and p.status <> 'rejected' returning s.plan_id`,
    [sessionId],
  );
  if (rows.length !== 1) return false;
  await markModified(tx, rows[0]!.plan_id as string);
  return true;
}

export async function setSessionStatus(tx: Tx, sessionId: string, status: SessionStatus): Promise<boolean> {
  return (await tx.query("update study_sessions set status = $2 where id = $1 returning id", [sessionId, status])).length === 1;
}
