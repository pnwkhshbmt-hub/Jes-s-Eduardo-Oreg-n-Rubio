/**
 * Validación de archivos adjuntos por CONTENIDO (firma de bytes), no por
 * la extensión ni el tipo declarado por el navegador.
 */
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

export type AllowedMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/heic"
  | "image/heif"
  | "application/pdf";

export const EXTENSION_BY_MIME: Record<AllowedMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

const ascii = (b: Uint8Array, start: number, end: number) => String.fromCharCode(...b.subarray(start, end));

export function detectMime(bytes: Uint8Array): AllowedMime | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp";
  if (ascii(bytes, 0, 5) === "%PDF-") return "application/pdf";
  // ISO-BMFF: "ftyp" en el byte 4 y la marca principal (fotos de iPhone).
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (["mif1", "msf1", "heif"].includes(brand)) return "image/heif";
  }
  return null;
}

export type FileCheck =
  | { ok: true; mime: AllowedMime; extension: string }
  | { ok: false; error: "empty" | "too_large" | "unsupported_type" };

export function checkAttachment(bytes: Uint8Array): FileCheck {
  if (bytes.length === 0) return { ok: false, error: "empty" };
  if (bytes.length > MAX_ATTACHMENT_BYTES) return { ok: false, error: "too_large" };
  const mime = detectMime(bytes);
  if (!mime) return { ok: false, error: "unsupported_type" };
  return { ok: true, mime, extension: EXTENSION_BY_MIME[mime] };
}

/** Nombre original saneado solo para mostrarlo; nunca se usa como ruta. */
export function sanitizeDisplayName(name: string): string {
  const clean = name.normalize("NFC").replace(/[\u0000-\u001f\u007f/\\]/g, "").trim();
  return (clean || "archivo").slice(0, 255);
}

/** Ruta en Storage: <owner>/<assignment>/<uuid>.<ext> (generada por el servidor). */
export function buildStoragePath(ownerId: string, assignmentId: string, fileId: string, extension: string): string {
  const uuid = /^[0-9a-f-]{36}$/i;
  if (![ownerId, assignmentId, fileId].every((v) => uuid.test(v))) throw new Error("Identificador inválido");
  return `${ownerId}/${assignmentId}/${fileId}.${extension}`;
}

const MIME_BY_EXTENSION: Record<string, AllowedMime> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", heif: "image/heif", pdf: "application/pdf",
};

/**
 * Tipo declarado por el navegador (Safari a veces lo deja vacío para HEIC).
 * Solo sirve para preparar la subida; el tipo real se verifica después por contenido.
 */
export function declaredMime(name: string, type: string): AllowedMime | null {
  if (type && type in EXTENSION_BY_MIME) return type as AllowedMime;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[ext] ?? null;
}
