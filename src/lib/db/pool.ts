import "server-only";
import { Pool } from "pg";
import { resolveDatabaseEnv } from "@/lib/config/database";
import { sslOptions, stripSslParams } from "./ssl";

/**
 * Pool único por proceso. Pensado para el pooler de TRANSACCIONES de
 * Supabase (Supavisor, puerto 6543): todo el estado de sesión se fija con
 * SET LOCAL dentro de una transacción, así que nada se filtra entre
 * peticiones aunque la conexión física se reutilice. No se usan sentencias
 * preparadas con nombre (no soportadas por el pooler de transacciones).
 */
const globalForPool = globalThis as unknown as { oregonPool?: Pool };

export async function getPool(): Promise<Pool> {
  if (!globalForPool.oregonPool) {
    const env = await resolveDatabaseEnv();
    globalForPool.oregonPool = new Pool({
      connectionString: stripSslParams(env.DATABASE_URL),
      ssl: sslOptions(env.DATABASE_SSL, env.DATABASE_SSL_CA),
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
