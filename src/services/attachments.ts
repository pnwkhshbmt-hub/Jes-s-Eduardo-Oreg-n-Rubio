import "server-only";
import { withOwnerTx } from "@/lib/db/owner";
import { createDownloadUrl, createUploadTarget, inspectUploaded, removeObjects, type UploadTargetResult } from "@/lib/storage/attachments";
import { sanitizeDisplayName } from "@/lib/storage/file-validation";
import { getIntegrationStatus } from "@/config/env";
import * as repo from "@/data/academic/attachments";
import { getAssignment } from "@/data/academic/assignments";
import { logActivity } from "@/data/academic/activity";
import type { Result } from "./assignments";

const NOT_CONFIGURED = "El almacenamiento de archivos no está configurado.";

export async function prepareUpload(assignmentId: string, meta: { name: string; size: number; type: string }): Promise<UploadTargetResult> {
  if (!getIntegrationStatus().storage) return { ok: false, error: NOT_CONFIGURED };
  const ownerId = await withOwnerTx(async (tx, owner) => ((await getAssignment(tx, assignmentId)) ? owner : null));
  if (!ownerId) return { ok: false, error: "La actividad no existe." };
  return createUploadTarget(ownerId, assignmentId, meta);
}

/** Verifica el archivo subido y lo registra. Duplicados (mismo contenido) se descartan. */
export async function finalizeUpload(assignmentId: string, path: string, originalName: string): Promise<Result<string>> {
  if (!getIntegrationStatus().storage) return { ok: false, error: NOT_CONFIGURED };
  const ownerId = await withOwnerTx(async (tx, owner) => ((await getAssignment(tx, assignmentId)) ? owner : null));
  if (!ownerId) return { ok: false, error: "La actividad no existe." };
  if (!path.startsWith(`${ownerId}/${assignmentId}/`)) return { ok: false, error: "Ruta inválida." };

  const inspected = await inspectUploaded(ownerId, path);
  if (!inspected.ok) return inspected;

  const outcome = await withOwnerTx(async (tx) => {
    const existing = await repo.findBySha(tx, assignmentId, inspected.sha256);
    if (existing) return { duplicate: true as const, id: existing.id };
    const id = await repo.insertAttachment(tx, ownerId, {
      assignmentId,
      storagePath: path,
      originalName: sanitizeDisplayName(originalName),
      mimeType: inspected.mime,
      sizeBytes: inspected.sizeBytes,
      sha256: inspected.sha256,
    });
    await logActivity(tx, ownerId, { action: "attachment.added", entityType: "assignment", entityId: assignmentId, details: { name: sanitizeDisplayName(originalName) } });
    return { duplicate: false as const, id };
  });
  if (outcome.duplicate) {
    await removeObjects(ownerId, [path]);
    return { ok: false, error: "Ese archivo ya estaba adjunto a esta actividad." };
  }
  return { ok: true, value: outcome.id };
}

export async function deleteAttachment(id: string): Promise<Result<string>> {
  const outcome = await withOwnerTx(async (tx, ownerId) => {
    const removed = await repo.deleteAttachment(tx, id);
    if (!removed) return null;
    await logActivity(tx, ownerId, { action: "attachment.removed", entityType: "assignment", entityId: removed.assignmentId, details: { name: removed.originalName } });
    return { ownerId, removed };
  });
  if (!outcome) return { ok: false, error: "El archivo no existe." };
  await removeObjects(outcome.ownerId, [outcome.removed.storagePath]);
  return { ok: true, value: outcome.removed.assignmentId };
}

/** URL temporal de descarga tras verificar sesión y pertenencia (RLS). */
export async function downloadUrlFor(id: string): Promise<string | null> {
  if (!getIntegrationStatus().storage) return null;
  const found = await withOwnerTx(async (tx, ownerId) => {
    const a = await repo.getAttachment(tx, id);
    return a ? { ownerId, path: a.storagePath } : null;
  });
  return found ? createDownloadUrl(found.ownerId, found.path) : null;
}
