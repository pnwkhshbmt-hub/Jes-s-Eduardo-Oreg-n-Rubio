import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad aplicadas a todas las rutas.
 * La CSP completa se definirá en la Fase 3 (requiere conocer los orígenes
 * exactos de Supabase Storage y del proveedor de IA).
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

/**
 * Content-Security-Policy (sin nonces: guía de Next.js). Bloquea scripts,
 * estilos, imágenes y conexiones de otros orígenes. La única excepción es el
 * dominio de Supabase, al que el teléfono sube los archivos originales.
 * HTTPS ya se fuerza con HSTS.
 */
function contentSecurityPolicy(): string {
  const isDev = process.env.NODE_ENV === "development";
  let supabase = "";
  try {
    supabase = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "";
  } catch {
    supabase = "";
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${supabase ? ` ${supabase}` : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const nextConfig: NextConfig = {
  // Aplicación 100 % privada: todas las páginas dependen de la sesión y se
  // renderizan por petición. Cache Components queda desactivado para no
  // prerenderizar nada que pueda contener datos académicos.
  cacheComponents: false,
  poweredByHeader: false,
  experimental: {
    // RUBIO recibe hasta 3 copias reducidas para análisis; por debajo del
    // límite de 4.5 MB por petición de Vercel. Los originales van directo a Storage.
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders, { key: "Content-Security-Policy", value: contentSecurityPolicy() }] },
      {
        // El service worker nunca se cachea: las actualizaciones llegan al instante.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
