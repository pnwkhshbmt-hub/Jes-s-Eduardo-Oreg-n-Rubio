"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as service from "@/services/grades";
import { GRADE_FIELDS, gradeSchema, uuidSchema } from "@/validation/academic";
import { fieldErrors, formToObject, type FormState } from "@/validation/form-data";

export async function createGradeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = formToObject(form, GRADE_FIELDS);
  const parsed = gradeSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error.issues), values };
  const r = await service.createGrade(parsed.data);
  if (!r.ok) return { status: "error", message: r.error, values };
  revalidatePath("/rendimiento");
  revalidatePath("/materias");
  if (parsed.data.assignmentId) revalidatePath(`/pendientes/${parsed.data.assignmentId}`);
  redirect(parsed.data.assignmentId ? `/pendientes/${parsed.data.assignmentId}?ok=calificada` : "/rendimiento?ok=calificacion");
}

export async function deleteGradeAction(id: string, returnTo: string): Promise<void> {
  if (!uuidSchema.safeParse(id).success) return;
  const r = await service.deleteGrade(id);
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/rendimiento");
  revalidatePath("/materias");
  // Solo rutas internas conocidas.
  redirect(/^\/(rendimiento|materias\/[a-z0-9-]+|pendientes\/[0-9a-f-]{36})$/.test(returnTo) ? returnTo : "/rendimiento");
}
