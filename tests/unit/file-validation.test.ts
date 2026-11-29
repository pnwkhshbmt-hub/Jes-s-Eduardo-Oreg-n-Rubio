import { describe, expect, it } from "vitest";
import {
  MAX_ATTACHMENT_BYTES,
  buildStoragePath,
  checkAttachment,
  detectMime,
  sanitizeDisplayName,
} from "@/lib/storage/file-validation";

const pad = (head: number[] | string) => {
  const h = typeof head === "string" ? [...head].map((c) => c.charCodeAt(0)) : head;
  return new Uint8Array([...h, ...new Array(32).fill(0)]);
};

describe("validación de adjuntos por contenido", () => {
  it.each([
    ["JPEG", pad([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"],
    ["PNG", pad("\x89PNG\r\n\x1a\n"), "image/png"],
    ["WebP", pad("RIFF\0\0\0\0WEBP"), "image/webp"],
    ["PDF", pad("%PDF-1.7"), "application/pdf"],
    ["HEIC (iPhone)", pad("\0\0\0\x18ftypheic"), "image/heic"],
    ["HEIF", pad("\0\0\0\x18ftypmif1"), "image/heif"],
  ])("detecta %s", (_n, bytes, mime) => {
    expect(detectMime(bytes)).toBe(mime);
  });

  it("rechaza ejecutables, HTML y SVG aunque se llamen .jpg", () => {
    expect(checkAttachment(pad("MZ\x90\0"))).toEqual({ ok: false, error: "unsupported_type" });
    expect(checkAttachment(pad("<html><script>"))).toEqual({ ok: false, error: "unsupported_type" });
    expect(checkAttachment(pad("<svg xmlns="))).toEqual({ ok: false, error: "unsupported_type" });
  });

  it("rechaza archivos vacíos y mayores de 15 MiB", () => {
    expect(checkAttachment(new Uint8Array())).toEqual({ ok: false, error: "empty" });
    const big = new Uint8Array(MAX_ATTACHMENT_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(checkAttachment(big)).toEqual({ ok: false, error: "too_large" });
  });

  it("construye rutas solo con identificadores UUID", () => {
    const u = "11111111-1111-1111-1111-111111111111";
    expect(buildStoragePath(u, u, u, "jpg")).toBe(`${u}/${u}/${u}.jpg`);
    expect(() => buildStoragePath("../otro", u, u, "jpg")).toThrow();
  });

  it("sanea el nombre visible sin permitir rutas", () => {
    expect(sanitizeDisplayName("../../tarea\u0000.jpg")).toBe("....tarea.jpg");
    expect(sanitizeDisplayName("   ")).toBe("archivo");
  });
});
