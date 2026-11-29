/**
 * Genera los iconos PNG de la aplicación a partir del logotipo vectorial.
 *   npx tsx scripts/generate-icons.ts
 * Usa Chromium (Playwright) para rasterizar el SVG con nitidez exacta.
 */
import { chromium } from "playwright";

const RING = `<path d="M38.72 15.5 A17 17 0 1 1 32.5 9.28" fill="none" stroke="#E8E1D5" stroke-width="2.25" stroke-linecap="round"/><circle cx="36.02" cy="11.98" r="3.2" fill="#C5A46D"/>`;

/** `inset`: fracción del lienzo que ocupa el logotipo (las versiones adaptables necesitan margen). */
const svg = (inset: number, radius: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="${radius}" fill="#101113"/>` +
  `<g transform="translate(${24 - 24 * inset} ${24 - 24 * inset}) scale(${inset})">${RING}</g></svg>`;

const TARGETS: { file: string; size: number; inset: number; radius: number }[] = [
  { file: "public/icons/icon-192.png", size: 192, inset: 0.78, radius: 0 },
  { file: "public/icons/icon-512.png", size: 512, inset: 0.78, radius: 0 },
  // Adaptable (Android): el contenido debe caber en el círculo seguro del 80 %.
  { file: "public/icons/maskable-512.png", size: 512, inset: 0.6, radius: 0 },
  // iPhone/iPad: iOS aplica sus propias esquinas redondeadas.
  { file: "src/app/apple-icon.png", size: 180, inset: 0.74, radius: 0 },
  // Insignia monocroma para notificaciones.
  { file: "public/icons/badge-96.png", size: 96, inset: 0.9, radius: 0 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const t of TARGETS) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(t.inset, t.radius).replace("<svg ", `<svg width="${t.size}" height="${t.size}" `)}</body></html>`);
  await page.locator("svg").screenshot({ path: t.file, omitBackground: true });
  console.log(`✓ ${t.file} (${t.size}×${t.size})`);
}
await browser.close();
