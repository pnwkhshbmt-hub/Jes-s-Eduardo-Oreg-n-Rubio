import "server-only";
import type { Tx } from "@/lib/db/transaction";
import { zonedToUtc } from "@/domain/dates";
import * as store from "@/data/assistant";
import * as assignments from "@/data/academic/assignments";
import { listAttachments } from "@/data/academic/attachments";
import { insertGrade } from "@/data/academic/grades";
import { logActivity } from "@/data/academic/activity";

export type ApplyResult =
  | { ok: true; message: string; assignmentId?: string; removePaths: string[] }
  | { ok: false; error: string };

/**
 * Aplica una acción pendiente confirmada por el propietario. Debe llamarse
 * dentro de UNA transacción: la marca de "confirmada" y el cambio de datos se
 * confirman juntos; la fila se bloquea (FOR UPDATE) para evitar dobles clics.
 */
export async function applyPendingAction(tx: Tx, ownerId: string, id: string, timeZone: string): Promise<ApplyResult> {
  const row = await store.getPending(tx, id);
  if (!row) return { ok: false, error: "La acción no existe." };
  if (row.payload.status !== "pending") return { ok: false, error: "Esta acción ya fue resuelta." };
  const action = row.payload.action;
  let message: string;
  let assignmentId: string | undefined;
  let removePaths: string[] = [];

  if (action.type === "create_assignment") {
    const a = action.input;
    assignmentId = await assignments.insertAssignment(
      tx,
      ownerId,
      {
        subjectId: a.subjectId,
        title: a.title,
        description: a.description ?? null,
        kind: a.kind,
        priority: a.priority,
        status: "pending",
        assignedOn: a.assignedOn ?? null,
        dueAt: a.dueDate ? zonedToUtc(a.dueDate, a.dueTime ?? null, timeZone) : null,
        dueHasTime: Boolean(a.dueTime),
        points: a.points ?? null,
      },
      "assistant",
    );
    await logActivity(tx, ownerId, { actor: "owner", action: "assignment.created", entityType: "assignment", entityId: assignmentId, details: { title: a.title, subject: a.subjectName, via: "RUBIO" } });
    message = "Actividad registrada.";
  } else if (action.type === "delete_assignment") {
    const files = await listAttachments(tx, action.input.id);
    const deleted = await assignments.deleteAssignment(tx, action.input.id);
    if (!deleted) return { ok: false, error: "La actividad ya no existe." };
    await logActivity(tx, ownerId, { actor: "owner", action: "assignment.deleted", entityType: "assignment", entityId: action.input.id, details: { title: deleted.title, via: "RUBIO" } });
    removePaths = files.map((f) => f.storagePath);
    message = "Actividad eliminada.";
  } else {
    const g = action.input;
    if (g.assignmentId) {
      const a = await assignments.getAssignment(tx, g.assignmentId);
      if (!a || a.subjectId !== g.subjectId) return { ok: false, error: "La actividad indicada no corresponde a esa materia." };
    }
    await insertGrade(tx, ownerId, { subjectId: g.subjectId, assignmentId: g.assignmentId ?? null, title: g.title, score: g.score, maxScore: g.maxScore, weight: g.weight ?? null, source: g.source, gradedOn: g.gradedOn ?? null });
    await logActivity(tx, ownerId, { actor: "owner", action: "grade.created", entityType: g.assignmentId ? "assignment" : "subject", entityId: g.assignmentId ?? g.subjectId, details: { title: g.title, score: g.score, maxScore: g.maxScore, via: "RUBIO" } });
    message = "Calificación registrada.";
  }

  await store.updatePending(tx, id, { ...row.payload, status: "confirmed", outcome: message, createdAssignmentId: assignmentId });
  return { ok: true, message, assignmentId, removePaths };
}

export async function cancelPendingAction(tx: Tx, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const row = await store.getPending(tx, id);
  if (!row) return { ok: false, error: "La acción no existe." };
  if (row.payload.status !== "pending") return { ok: false, error: "Esta acción ya fue resuelta." };
  await store.updatePending(tx, id, { ...row.payload, status: "cancelled" });
  return { ok: true };
}

export async function markPendingFailed(tx: Tx, id: string, error: string): Promise<void> {
  const row = await store.getPending(tx, id);
  if (row?.payload.status === "pending") await store.updatePending(tx, id, { ...row.payload, status: "failed", outcome: error });
}
