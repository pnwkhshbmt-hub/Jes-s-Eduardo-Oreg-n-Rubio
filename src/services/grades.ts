import "server-only";
import { withOwnerTx } from "@/lib/db/owner";
import * as grades from "@/data/academic/grades";
import { getSubjectById } from "@/data/academic/subjects";
import { getAssignment } from "@/data/academic/assignments";
import { logActivity } from "@/data/academic/activity";
import type { GradeFormInput } from "@/validation/academic";
import type { Result } from "./assignments";

export async function createGrade(input: GradeFormInput): Promise<Result<string>> {
  try {
    return await withOwnerTx(async (tx, ownerId) => {
      const subject = await getSubjectById(tx, input.subjectId);
      if (!subject) return { ok: false, error: "La materia no existe." };
      if (input.assignmentId) {
        const a = await getAssignment(tx, input.assignmentId);
        if (!a) return { ok: false, error: "La actividad no existe." };
        if (a.subjectId !== input.subjectId) return { ok: false, error: "La actividad pertenece a otra materia." };
      }
      const id = await grades.insertGrade(tx, ownerId, {
        subjectId: input.subjectId,
        assignmentId: input.assignmentId ?? null,
        title: input.title,
        score: input.score,
        maxScore: input.maxScore,
        weight: input.weight ?? null,
        source: input.source,
        gradedOn: input.gradedOn ?? null,
      });
      await logActivity(tx, ownerId, {
        action: "grade.created",
        entityType: input.assignmentId ? "assignment" : "subject",
        entityId: input.assignmentId ?? input.subjectId,
        details: { title: input.title, score: input.score, maxScore: input.maxScore, source: input.source },
      });
      return { ok: true, value: id };
    });
  } catch (e) {
    if ((e as { code?: string })?.code === "23505") return { ok: false, error: "Esa actividad ya tiene una calificación." };
    throw e;
  }
}

export async function deleteGrade(id: string): Promise<Result> {
  return withOwnerTx(async (tx, ownerId) => {
    const g = await grades.deleteGrade(tx, id);
    if (!g) return { ok: false, error: "La calificación no existe." };
    await logActivity(tx, ownerId, { action: "grade.deleted", entityType: "grade", entityId: id, details: { title: g.title } });
    return { ok: true, value: undefined };
  });
}
