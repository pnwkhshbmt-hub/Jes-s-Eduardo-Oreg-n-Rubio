"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as service from "@/services/attachments";
import { uuidSchema } from "@/validation/academic";

const metaSchema = z.object({
  name: z.string().min(1).max(255),
  size: z.number().int().positive(),
  type: z.string().max(100),
});

export async function prepareUploadAction(assignmentId: string, meta: unknown) {
  const id = uuidSchema.safeParse(assignmentId);
  const m = metaSchema.safeParse(meta);
  if (!id.success || !m.success) return { ok: false as const, error: "Datos de archivo inválidos." };
  return service.prepareUpload(id.data, m.data);
}

export async function finalizeUploadAction(assignmentId: string, path: unknown, originalName: unknown) {
  const id = uuidSchema.safeParse(assignmentId);
  if (!id.success || typeof path !== "string" || typeof originalName !== "string" || path.length > 300) {
    return { ok: false as const, error: "Datos de archivo inválidos." };
  }
  const r = await service.finalizeUpload(id.data, path, originalName);
  revalidatePath(`/pendientes/${id.data}`);
  return r.ok ? { ok: true as const } : r;
}

export async function deleteAttachmentAction(id: string): Promise<void> {
  if (!uuidSchema.safeParse(id).success) return;
  const r = await service.deleteAttachment(id);
  if (!r.ok) throw new Error(r.error);
  revalidatePath(`/pendientes/${r.value}`);
}
