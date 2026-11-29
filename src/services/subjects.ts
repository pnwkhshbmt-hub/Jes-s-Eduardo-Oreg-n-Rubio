import "server-only";
import { withOwnerTx } from "@/lib/db/owner";
import * as subjects from "@/data/academic/subjects";
import { listAssignments } from "@/data/academic/assignments";
import { listGrades } from "@/data/academic/grades";
import { listAttachmentsForSubject } from "@/data/academic/attachments";
import { logActivity } from "@/data/academic/activity";
import { slugify } from "@/validation/academic";
import type { Result } from "./assignments";

function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: string })?.code === "23505";
}

export async function listSubjects(opts: { includeArchived?: boolean } = {}) {
  return withOwnerTx((tx) => subjects.listSubjects(tx, opts));
}

export async function createSubject(name: string): Promise<Result<subjects.Subject>> {
  try {
    return await withOwnerTx(async (tx, ownerId) => {
      const s = await subjects.insertSubject(tx, ownerId, name, slugify(name));
      await logActivity(tx, ownerId, { action: "subject.created", entityType: "subject", entityId: s.id, details: { name } });
      return { ok: true, value: s };
    });
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "Ya existe una materia con ese nombre." };
    throw e;
  }
}

export async function renameSubject(id: string, name: string): Promise<Result<subjects.Subject>> {
  try {
    return await withOwnerTx(async (tx, ownerId) => {
      const s = await subjects.renameSubject(tx, id, name);
      if (!s) return { ok: false, error: "La materia no existe." };
      await logActivity(tx, ownerId, { action: "subject.renamed", entityType: "subject", entityId: id, details: { name } });
      return { ok: true, value: s };
    });
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "Ya existe una materia con ese nombre." };
    throw e;
  }
}

export async function updateNotes(id: string, notes: string | null): Promise<Result> {
  return withOwnerTx(async (tx, ownerId) => {
    if (!(await subjects.updateSubjectNotes(tx, id, notes))) return { ok: false, error: "La materia no existe." };
    await logActivity(tx, ownerId, { action: "subject.notes_updated", entityType: "subject", entityId: id });
    return { ok: true, value: undefined };
  });
}

export async function setArchived(id: string, archived: boolean): Promise<Result> {
  return withOwnerTx(async (tx, ownerId) => {
    if (!(await subjects.setSubjectArchived(tx, id, archived))) return { ok: false, error: "La materia no existe." };
    await logActivity(tx, ownerId, { action: archived ? "subject.archived" : "subject.restored", entityType: "subject", entityId: id });
    return { ok: true, value: undefined };
  });
}

/** Expediente completo de una materia. */
export async function getSubjectRecord(slug: string) {
  return withOwnerTx(async (tx) => {
    const subject = await subjects.getSubjectBySlug(tx, slug);
    if (!subject) return null;
    // Secuencial: una transacción usa una sola conexión.
    const assignments = await listAssignments(tx, { subjectId: subject.id });
    const grades = await listGrades(tx, { subjectId: subject.id });
    const files = await listAttachmentsForSubject(tx, subject.id);
    return { subject, assignments, grades, files };
  });
}
