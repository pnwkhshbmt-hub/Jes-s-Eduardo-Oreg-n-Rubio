"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { UserAttachment } from "@/ai/types";
import { detectMime } from "@/lib/storage/file-validation";
import * as service from "@/services/assistant";
import { uuidSchema } from "@/validation/academic";

/** Límites de adjuntos para análisis (copias reducidas; el original no viaja aquí). */
const MAX_ATTACHMENTS = 3;
const MAX_IMAGE_BYTES = 1_500_000;
const MAX_PDF_BYTES = 2_500_000;

const inputSchema = z.object({
  conversationId: uuidSchema.optional(),
  text: z.string().max(4000, "El mensaje es demasiado largo."),
  attachments: z.array(z.object({ data: z.string().max(4_000_000) })).max(MAX_ATTACHMENTS, `Máximo ${MAX_ATTACHMENTS} archivos por mensaje.`),
});

export type SendResult = { ok: true; conversationId: string; createdAssignmentIds: string[] } | { ok: false; error: string; conversationId?: string };

export async function sendMessageAction(raw: unknown): Promise<SendResult> {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Mensaje inválido." };
  const { conversationId, text, attachments } = parsed.data;
  if (!text.trim() && attachments.length === 0) return { ok: false, error: "Escribe un mensaje o adjunta una fotografía." };

  // El tipo se determina por el CONTENIDO, no por lo que declare el navegador.
  const checked: UserAttachment[] = [];
  for (const a of attachments) {
    const bytes = Buffer.from(a.data, "base64");
    const mime = detectMime(bytes);
    if (mime === "application/pdf") {
      if (bytes.length > MAX_PDF_BYTES) return { ok: false, error: "El PDF es demasiado grande para analizarlo (máx. 2.5 MB)." };
      checked.push({ kind: "pdf", mediaType: mime, data: a.data });
    } else if (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp") {
      if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: "La imagen es demasiado grande para analizarla." };
      checked.push({ kind: "image", mediaType: mime, data: a.data });
    } else {
      return { ok: false, error: "Solo se pueden analizar fotografías (JPEG, PNG, WebP) y PDF." };
    }
  }

  const r = await service.sendMessage({ conversationId, text, attachments: checked });
  revalidatePath("/asistente");
  if (r.ok && r.createdAssignmentIds.length) {
    revalidatePath("/");
    revalidatePath("/pendientes");
  }
  return r;
}

export async function confirmPendingAction(id: string): Promise<service.ConfirmResult> {
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Acción inválida." };
  const r = await service.confirmPending(id);
  for (const p of ["/asistente", "/", "/pendientes", "/rendimiento"]) revalidatePath(p);
  return r;
}

export async function cancelPendingAction(id: string): Promise<service.ConfirmResult> {
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Acción inválida." };
  const r = await service.cancelPending(id);
  revalidatePath("/asistente");
  return r;
}

export async function setAutoRegisterAction(value: boolean): Promise<void> {
  await service.setAutoRegister(value === true);
  revalidatePath("/asistente");
}

export async function archiveConversationAction(id: string): Promise<void> {
  if (!uuidSchema.safeParse(id).success) return;
  await service.archiveConversation(id);
  revalidatePath("/asistente");
}
