import "server-only";
import type { Tx } from "@/lib/db/transaction";
import type { AssignmentKind, AssignmentPriority, AssignmentStatus } from "@/domain/assignments";

export interface Assignment {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectSlug: string;
  title: string;
  description: string | null;
  kind: AssignmentKind;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  assignedOn: string | null;
  dueAt: Date | null;
  dueHasTime: boolean;
  points: number | null;
  source: "form" | "assistant" | "photo";
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  attachmentCount: number;
}

export interface AssignmentWrite {
  subjectId: string;
  title: string;
  description: string | null;
  kind: AssignmentKind;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  assignedOn: string | null;
  dueAt: Date | null;
  dueHasTime: boolean;
  points: number | null;
}

const SELECT = `
  select a.id, a.subject_id, s.name as subject_name, s.slug as subject_slug, a.title, a.description,
         a.kind, a.priority, a.status, to_char(a.assigned_on, 'YYYY-MM-DD') as assigned_on, a.due_at,
         a.due_has_time, a.points::float8 as points, a.source, a.completed_at, a.created_at, a.updated_at,
         (select count(*)::int from assignment_attachments x where x.assignment_id = a.id) as attachment_count
  from assignments a
  join subjects s on s.id = a.subject_id`;

const map = (r: Record<string, unknown>): Assignment => ({
  id: r.id as string,
  subjectId: r.subject_id as string,
  subjectName: r.subject_name as string,
  subjectSlug: r.subject_slug as string,
  title: r.title as string,
  description: (r.description as string | null) ?? null,
  kind: r.kind as AssignmentKind,
  priority: r.priority as AssignmentPriority,
  status: r.status as AssignmentStatus,
  assignedOn: (r.assigned_on as string | null) ?? null,
  dueAt: (r.due_at as Date | null) ?? null,
  dueHasTime: r.due_has_time as boolean,
  points: (r.points as number | null) ?? null,
  source: r.source as Assignment["source"],
  completedAt: (r.completed_at as Date | null) ?? null,
  createdAt: r.created_at as Date,
  updatedAt: r.updated_at as Date,
  attachmentCount: r.attachment_count as number,
});

export async function listAssignments(tx: Tx, filter: { subjectId?: string } = {}): Promise<Assignment[]> {
  const rows = filter.subjectId
    ? await tx.query(`${SELECT} where a.subject_id = $1`, [filter.subjectId])
    : await tx.query(SELECT);
  return rows.map(map);
}

export async function getAssignment(tx: Tx, id: string): Promise<Assignment | null> {
  const r = await tx.one(`${SELECT} where a.id = $1`, [id]);
  return r ? map(r) : null;
}

const completedAtExpr = (statusParam: string) =>
  `case when ${statusParam}::assignment_status = 'completed' then now() else null end`;

export async function insertAssignment(
  tx: Tx,
  ownerId: string,
  w: AssignmentWrite,
  source: Assignment["source"] = "form",
): Promise<string> {
  const r = await tx.one<{ id: string }>(
    `insert into assignments (owner_id, subject_id, title, description, kind, priority, status,
                              assigned_on, due_at, due_has_time, points, source, completed_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, ${completedAtExpr("$7")})
     returning id`,
    [ownerId, w.subjectId, w.title, w.description, w.kind, w.priority, w.status, w.assignedOn, w.dueAt, w.dueHasTime, w.points, source],
  );
  return r!.id;
}

/** Conserva la fecha de completado si ya estaba completada y sigue así. */
export async function updateAssignment(tx: Tx, id: string, w: AssignmentWrite): Promise<boolean> {
  const rows = await tx.query(
    `update assignments set subject_id = $2, title = $3, description = $4, kind = $5, priority = $6,
            status = $7, assigned_on = $8, due_at = $9, due_has_time = $10, points = $11,
            completed_at = case when $7::assignment_status = 'completed' then coalesce(completed_at, now()) else null end
     where id = $1 returning id`,
    [id, w.subjectId, w.title, w.description, w.kind, w.priority, w.status, w.assignedOn, w.dueAt, w.dueHasTime, w.points],
  );
  return rows.length === 1;
}

export async function setAssignmentStatus(tx: Tx, id: string, status: AssignmentStatus): Promise<boolean> {
  const rows = await tx.query(
    `update assignments set status = $2,
            completed_at = case when $2::assignment_status = 'completed' then coalesce(completed_at, now()) else null end
     where id = $1 returning id`,
    [id, status],
  );
  return rows.length === 1;
}

export async function deleteAssignment(tx: Tx, id: string): Promise<{ title: string } | null> {
  return tx.one<{ title: string }>("delete from assignments where id = $1 returning title", [id]);
}
