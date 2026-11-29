import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getSupabaseEnv } from "@/config/env";
import { getOwnerDb } from "@/lib/supabase/owner";
import { buildStoragePath, checkAttachment, type FileCheck } from "./file-validation";

/** Vigencia de los enlaces de descarga (segundos). */
export const SIGNED_URL_TTL_SECONDS = 300;

export type UploadResult =
  | {
      ok: true;
      storagePath: string;
      mime: string;
      sizeBytes: number;
      sha256: string;
    }
  | { ok: false; error: Extract<FileCheck, { ok: false }>["error"] | "upload_failed" };

/**
 * Sube el archivo ORIGINAL sin modificarlo a la carpeta del propietario.
 * `upsert: false` impide sobrescribir; el registro en
 * assignment_attachments lo crea el servicio de actividades (Fase 4).
 */
export async function uploadOriginal(assignmentId: string, bytes: Uint8Array): Promise<UploadResult> {
  const check = checkAttachment(bytes);
  if (!check.ok) return check;

  const { db, ownerId } = await getOwnerDb();
  const storagePath = buildStoragePath(ownerId, assignmentId, randomUUID(), check.extension);
  const { error } = await db.storage
    .from(getSupabaseEnv().SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, bytes, { contentType: check.mime, upsert: false, cacheControl: "private, max-age=0" });
  if (error) {
    console.error("[storage] Falló la subida:", error.message);
    return { ok: false, error: "upload_failed" };
  }
  return {
    ok: true,
    storagePath,
    mime: check.mime,
    sizeBytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

/** Enlace temporal de descarga, solo tras verificar la sesión (getOwnerDb). */
export async function createDownloadUrl(storagePath: string): Promise<string | null> {
  const { db, ownerId } = await getOwnerDb();
  if (!storagePath.startsWith(`${ownerId}/`)) return null;
  const { data, error } = await db.storage
    .from(getSupabaseEnv().SUPABASE_STORAGE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
  return error ? null : data.signedUrl;
}
