import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

/** Manifiesto de la PWA (instalación desde Safari, Chrome y Edge). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: brand.platform,
    short_name: "ORÉGON",
    description: `${brand.platform} — ${brand.tagline}`,
    lang: "es-MX",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: brand.colors.ink,
    theme_color: brand.colors.ink,
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Agregar trabajo", url: "/agregar", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Mis pendientes", url: "/pendientes", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "RUBIO ASSISTANT", url: "/asistente", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
