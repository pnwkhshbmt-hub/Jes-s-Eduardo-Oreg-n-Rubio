"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as service from "@/services/subjects";
import { subjectNotesSchema, subjectSchema, uuidSchema } from "@/validation/academic";
import { fieldErrors, type FormState } from "@/validation/form-data";

export async function createSubjectAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = subjectSchema.safeParse({ name: form.get("name") ?? "" });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error.issues) };
  const r = await service.createSubject(parsed.data.name);
  if (!r.ok) return { status: "error", message: r.error, values: { name: parsed.data.name } };
  revalidatePath("/materias");
  return { status: "success", message: `Materia "${r.value.name}" creada.` };
}

export async function renameSubjectAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  if (!uuidSchema.safeParse(id).success) return { status: "error", message: "Materia inválida." };
  const parsed = subjectSchema.safeParse({ name: form.get("name") ?? "" });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error.issues) };
  const r = await service.renameSubject(id, parsed.data.name);
  if (!r.ok) return { status: "error", message: r.error };
  revalidatePath("/materias");
  revalidatePath(`/materias/${r.value.slug}`);
  return { status: "success", message: "Nombre actualizado." };
}

export async function updateNotesAction(id: string, slug: string, _prev: FormState, form: FormData): Promise<FormState> {
  if (!uuidSchema.safeParse(id).success) return { status: "error", message: "Materia inválida." };
  const raw = String(form.get("notes") ?? "").trim();
  const parsed = subjectNotesSchema.safeParse({ notes: raw || undefined });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error.issues) };
  const r = await service.updateNotes(id, parsed.data.notes ?? null);
  if (!r.ok) return { status: "error", message: r.error };
  revalidatePath(`/materias/${slug}`);
  return { status: "success", message: "Observaciones guardadas." };
}

export async function setArchivedAction(id: string, archived: boolean): Promise<void> {
  if (!uuidSchema.safeParse(id).success) return;
  const r = await service.setArchived(id, archived);
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/materias");
  redirect("/materias");
}
