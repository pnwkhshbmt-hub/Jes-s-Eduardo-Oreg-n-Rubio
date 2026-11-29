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
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
