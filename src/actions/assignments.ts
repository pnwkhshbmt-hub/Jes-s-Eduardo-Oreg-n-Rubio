"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as service from "@/services/assignments";
import { ASSIGNMENT_FIELDS, assignmentSchema, uuidSchema } from "@/validation/academic";
import { fieldErrors, formToObject, type FormState } from "@/validation/form-data";

function revalidateAcademic() {
  for (const p of ["/", "/pendientes", "/rendimiento", "/materias"]) revalidatePath(p);
}

export async function createAssignmentAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = formToObject(form, ASSIGNMENT_FIELDS);
  const parsed = assignmentSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error.issues), values };
  const r = await service.createAssignment(parsed.data);
  if (!r.ok) return { status: "error", message: r.error, values };
  revalidateAcademic();
  return { status: "success", message: "Actividad registrada.", id: r.value };
}

export async function updateAssignmentAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  if (!uuidSchema.safeParse(id).success) return { status: "error", message: "Actividad inválida." };
  const values = formToObject(form, ASSIGNMENT_FIELDS);
  const parsed = assignmentSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error.issues), values };
  const r = await service.updateAssignment(id, parsed.data);
  if (!r.ok) return { status: "error", message: r.error, values };
  revalidateAcademic();
  redirect(`/pendientes/${id}?ok=actualizada`);
}

const STATUSES = new Set(["pending", "in_progress", "completed"]);

export async function setStatusAction(id: string, status: string, returnTo?: string): Promise<void> {
  if (!uuidSchema.safeParse(id).success || !STATUSES.has(status)) return;
  const r = await service.setStatus(id, status as "pending" | "in_progress" | "completed");
  if (!r.ok) throw new Error(r.error);
  revalidateAcademic();
  revalidatePath(`/pendientes/${id}`);
  if (returnTo === "detail") redirect(`/pendientes/${id}`);
}

export async function deleteAssignmentAction(id: string): Promise<FormState> {
  if (!uuidSchema.safeParse(id).success) return { status: "error", message: "Actividad inválida." };
  const r = await service.deleteAssignment(id);
  if (!r.ok) return { status: "error", message: r.error };
  revalidateAcademic();
  redirect("/pendientes?ok=eliminada");
}
