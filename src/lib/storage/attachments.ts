import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getOwnerStorage } from "@/lib/supabase/storage";
import {
  EXTENSION_BY_MIME,
  MAX_ATTACHMENT_BYTES,
  buildStoragePath,
  checkAttachment,
  declaredMime,
  type AllowedMime,
} from "./file-validation";

/**
 * Archivos originales en Supabase Storage.
 *
 * Flujo (compatible con el límite de 4.5 MB por petición de Vercel):
 *  1. createUploadTarget: el servidor genera una URL firmada de un solo uso
 *     para una ruta que él decide, dentro de la carpeta del propietario.
 *  2. El navegador sube el archivo ORIGINAL directo a Storage (sin pasar
 *     por el servidor y sin modificarlo).
 *  3. inspectUploaded: el servidor lo descarga y verifica tamaño y tipo real
 *     por contenido; si no es válido lo elimina.
 */
export const SIGNED_URL_TTL_SECONDS = 300;

export type UploadTargetResult =
  | { ok: true; path: string; signedUrl: string; contentType: AllowedMime }
  | { ok: false; error: string };

export async function createUploadTarget(
  ownerId: string,
  assignmentId: string,
  meta: { name: string; size: number; type: string },
): Promise<UploadTargetResult> {
  if (!Number.isFinite(meta.size) || meta.size <= 0) return { ok: false, error: "El archivo está vacío." };
  if (meta.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: "El archivo supera 15 MB." };
  const mime = declaredMime(meta.name, meta.type);
  if (!mime) return { ok: false, error: "Solo se aceptan fotografías (JPEG, PNG, WebP, HEIC) y PDF." };

  const path = buildStoragePath(ownerId, assignmentId, randomUUID(), EXTENSION_BY_MIME[mime]);
  const storage = await getOwnerStorage(ownerId);
  const { data, error } = await storage.createSignedUploadUrl(path, { upsert: false });
  if (error || !data) {
    console.error("[storage] createSignedUploadUrl:", error?.message);
    return { ok: false, error: "No se pudo preparar la subida." };
  }
  return { ok: true, path, signedUrl: data.signedUrl, contentType: mime };
}

export type InspectResult =
  | { ok: true; mime: AllowedMime; sizeBytes: number; sha256: string }
  | { ok: false; error: string };

/** Descarga y verifica lo subido. Si no es válido, lo elimina. */
export async function inspectUploaded(ownerId: string, path: string): Promise<InspectResult> {
  if (!path.startsWith(`${ownerId}/`)) return { ok: false, error: "Ruta inválida." };
  const storage = await getOwnerStorage(ownerId);
  const { data, error } = await storage.download(path);
  if (error || !data) return { ok: false, error: "No se encontró el archivo subido." };
  const bytes = new Uint8Array(await data.arrayBuffer());
  const check = checkAttachment(bytes);
  if (!check.ok) {
    await storage.remove([path]);
    const reason = { empty: "está vacío", too_large: "supera 15 MB", unsupported_type: "no es una imagen o PDF válido" };
    return { ok: false, error: `El archivo ${reason[check.error]}; se descartó.` };
  }
  return { ok: true, mime: check.mime, sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}

/** Elimina objetos (mejor esfuerzo: un fallo se registra, no interrumpe). */
export async function removeObjects(ownerId: string, paths: string[]): Promise<void> {
  const own = paths.filter((p) => p.startsWith(`${ownerId}/`));
  if (own.length === 0) return;
  const storage = await getOwnerStorage(ownerId);
  const { error } = await storage.remove(own);
  if (error) console.error("[storage] No se pudieron eliminar archivos:", error.message);
}

export async function createDownloadUrl(ownerId: string, path: string): Promise<string | null> {
  if (!path.startsWith(`${ownerId}/`)) return null;
  const storage = await getOwnerStorage(ownerId);
  const { data, error } = await storage.createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  return error ? null : data.signedUrl;
}
