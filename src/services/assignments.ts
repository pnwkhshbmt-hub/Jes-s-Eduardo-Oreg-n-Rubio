import "server-only";
import { getCoreEnv } from "@/config/env";
import { zonedToUtc } from "@/domain/dates";
import type { AssignmentStatus } from "@/domain/assignments";
import { withOwnerTx } from "@/lib/db/owner";
import { removeObjects } from "@/lib/storage/attachments";
import * as assignments from "@/data/academic/assignments";
import * as attachmentsRepo from "@/data/academic/attachments";
import * as activity from "@/data/academic/activity";
import { getGradeForAssignment } from "@/data/academic/grades";
import { getSubjectById } from "@/data/academic/subjects";
import type { AssignmentInput } from "@/validation/academic";

/** Resultado explícito: nunca se finge una operación que no ocurrió. */
export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

export function toWrite(input: AssignmentInput): assignments.AssignmentWrite {
  const tz = getCoreEnv().APP_TIMEZONE;
  return {
    subjectId: input.subjectId,
    title: input.title,
    description: input.description ?? null,
    kind: input.kind,
    priority: input.priority,
    status: input.status,
    assignedOn: input.assignedOn ?? null,
    dueAt: input.dueDate ? zonedToUtc(input.dueDate, input.dueTime ?? null, tz) : null,
    dueHasTime: Boolean(input.dueDate && input.dueTime),
    points: input.points ?? null,
  };
}

export async function createAssignment(input: AssignmentInput, source: assignments.Assignment["source"] = "form"): Promise<Result<string>> {
  return withOwnerTx(async (tx, ownerId) => {
    const subject = await getSubjectById(tx, input.subjectId);
    if (!subject) return { ok: false, error: "La materia no existe." };
    const id = await assignments.insertAssignment(tx, ownerId, toWrite(input), source);
    await activity.logActivity(tx, ownerId, {
      action: "assignment.created",
      entityType: "assignment",
      entityId: id,
      details: { title: input.title, subject: subject.name },
    });
    return { ok: true, value: id };
  });
}

export async function updateAssignment(id: string, input: AssignmentInput): Promise<Result> {
  return withOwnerTx(async (tx, ownerId) => {
    if (!(await getSubjectById(tx, input.subjectId))) return { ok: false, error: "La materia no existe." };
    if (!(await assignments.updateAssignment(tx, id, toWrite(input)))) return { ok: false, error: "La actividad no existe." };
    await activity.logActivity(tx, ownerId, { action: "assignment.updated", entityType: "assignment", entityId: id, details: { title: input.title } });
    return { ok: true, value: undefined };
  });
}

export async function setStatus(id: string, status: AssignmentStatus): Promise<Result> {
  return withOwnerTx(async (tx, ownerId) => {
    if (!(await assignments.setAssignmentStatus(tx, id, status))) return { ok: false, error: "La actividad no existe." };
    await activity.logActivity(tx, ownerId, { action: "assignment.status_changed", entityType: "assignment", entityId: id, details: { status } });
    return { ok: true, value: undefined };
  });
}

/** Elimina la actividad (y en cascada sus registros de adjuntos) y después sus archivos. */
export async function deleteAssignment(id: string): Promise<Result> {
  const outcome = await withOwnerTx(async (tx, ownerId) => {
    const files = await attachmentsRepo.listAttachments(tx, id);
    const deleted = await assignments.deleteAssignment(tx, id);
    if (!deleted) return { ok: false as const, error: "La actividad no existe." };
    await activity.logActivity(tx, ownerId, {
      action: "assignment.deleted",
      entityType: "assignment",
      entityId: id,
      details: { title: deleted.title, files: files.length },
    });
    return { ok: true as const, ownerId, paths: files.map((f) => f.storagePath) };
  });
  if (!outcome.ok) return outcome;
  // Tras confirmar en la BD; un fallo aquí deja archivos huérfanos (se registra).
  await removeObjects(outcome.ownerId, outcome.paths).catch((e) => console.error("[storage]", e));
  return { ok: true, value: undefined };
}

export async function getAssignmentDetail(id: string) {
  return withOwnerTx(async (tx) => {
    const assignment = await assignments.getAssignment(tx, id);
    if (!assignment) return null;
    // Secuencial: una transacción usa una sola conexión.
    const files = await attachmentsRepo.listAttachments(tx, id);
    const history = await activity.listActivityForEntity(tx, "assignment", id);
    const grade = await getGradeForAssignment(tx, id);
    return { assignment, files, history, grade };
  });
}

export async function listAllAssignments() {
  return withOwnerTx((tx) => assignments.listAssignments(tx));
}
