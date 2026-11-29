import "server-only";
import { Pool } from "pg";
import { getDatabaseEnv } from "@/config/env";

/**
 * Pool único por proceso. Pensado para el pooler de TRANSACCIONES de
 * Supabase (Supavisor, puerto 6543): todo el estado de sesión se fija con
 * SET LOCAL dentro de una transacción, así que nada se filtra entre
 * peticiones aunque la conexión física se reutilice. No se usan sentencias
 * preparadas con nombre (no soportadas por el pooler de transacciones).
 */
const globalForPool = globalThis as unknown as { oregonPool?: Pool };

export function getPool(): Pool {
  if (!globalForPool.oregonPool) {
    const env = getDatabaseEnv();
    const ca = env.DATABASE_SSL_CA?.replace(/\\n/g, "\n");
    globalForPool.oregonPool = new Pool({
      connectionString: stripSslParams(env.DATABASE_URL),
      ssl: env.DATABASE_SSL === "disable" ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      // Ninguna consulta de la aplicación debe tardar tanto; corta bloqueos.
      statement_timeout: 15_000,
      application_name: "oregon-intelligence",
    });
  }
  return globalForPool.oregonPool;
}

/** La configuración TLS se controla solo con DATABASE_SSL / DATABASE_SSL_CA. */
function stripSslParams(url: string): string {
  const u = new URL(url);
  for (const k of ["sslmode", "sslcert", "sslkey", "sslrootcert", "ssl"]) u.searchParams.delete(k);
  return u.toString();
}
