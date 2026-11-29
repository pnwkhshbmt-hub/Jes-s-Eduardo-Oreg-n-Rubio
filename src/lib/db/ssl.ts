import type { ConnectionOptions } from "node:tls";
import { SUPABASE_ROOT_CA } from "@/config/database-ca";

/** Configuración TLS común (aplicación, configuración inicial y scripts). */
export function sslOptions(mode: string | undefined, caFromEnv: string | undefined): false | ConnectionOptions {
  if (mode === "disable") return false;
  const ca = caFromEnv?.replace(/\\n/g, "\n") || SUPABASE_ROOT_CA || undefined;
  return { rejectUnauthorized: true, ...(ca ? { ca } : {}) };
}

/** La configuración TLS se controla solo con DATABASE_SSL / DATABASE_SSL_CA. */
export function stripSslParams(url: string): string {
  const u = new URL(url);
  for (const k of ["sslmode", "sslcert", "sslkey", "sslrootcert", "ssl"]) u.searchParams.delete(k);
  return u.toString();
}
