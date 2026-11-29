"use client";

import { finalizeUploadAction, prepareUploadAction } from "@/actions/attachments";

export interface UploadOutcome {
  name: string;
  ok: boolean;
  error?: string;
}

/**
 * Sube archivos ORIGINALES directo a Supabase Storage con una URL firmada
 * de un solo uso y después pide al servidor que los verifique y registre.
 */
export async function uploadFiles(
  assignmentId: string,
  files: File[],
  onProgress?: (done: number, total: number) => void,
): Promise<UploadOutcome[]> {
  const results: UploadOutcome[] = [];
  for (const [i, file] of files.entries()) {
    try {
      const target = await prepareUploadAction(assignmentId, { name: file.name, size: file.size, type: file.type });
      if (!target.ok) {
        results.push({ name: file.name, ok: false, error: target.error });
        continue;
      }
      const put = await fetch(target.signedUrl, {
        method: "PUT",
        headers: { "content-type": target.contentType, "x-upsert": "false" },
        body: file,
      });
      if (!put.ok) {
        results.push({ name: file.name, ok: false, error: "La subida no se completó." });
        continue;
      }
      const fin = await finalizeUploadAction(assignmentId, target.path, file.name);
      results.push(fin.ok ? { name: file.name, ok: true } : { name: file.name, ok: false, error: fin.error });
    } catch {
      results.push({ name: file.name, ok: false, error: "Error de conexión durante la subida." });
    } finally {
      onProgress?.(i + 1, files.length);
    }
  }
  return results;
}
