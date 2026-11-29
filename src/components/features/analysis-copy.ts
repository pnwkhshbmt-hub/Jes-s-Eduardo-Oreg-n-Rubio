"use client";

/**
 * Copia para ANÁLISIS (nunca reemplaza al original): las fotos se reducen a
 * JPEG de 1600 px como máximo, lo que además convierte HEIC de iPhone a un
 * formato que el modelo puede leer. Los PDF se envían tal cual (máx. 2.5 MB).
 */
const MAX_SIDE = 1600;
const MAX_PDF = 2_500_000;

export interface AnalysisCopy {
  name: string;
  data: string; // base64
  preview: string | null; // data URL para la miniatura
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo leer la imagen."));
    img.src = url;
  });
}

export async function makeAnalysisCopy(file: File): Promise<AnalysisCopy> {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (isPdf) {
    if (file.size > MAX_PDF) throw new Error(`${file.name}: el PDF supera 2.5 MB para análisis.`);
    return { name: file.name, data: await toBase64(file), preview: null };
  }
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(img.src);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo procesar la imagen."))), "image/jpeg", 0.82),
  );
  const data = await toBase64(blob);
  return { name: file.name, data, preview: `data:image/jpeg;base64,${data}` };
}
