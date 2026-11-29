import "server-only";
import { getDatabaseEnv, type DatabaseEnv } from "@/config/env";
import { getSecret } from "./secret-store";

/**
 * DATABASE_URL: primero la variable de entorno; si no existe, la que el
 * propietario guardó (cifrada) desde la página de configuración inicial.
 */
export async function resolveDatabaseEnv(): Promise<DatabaseEnv> {
  if (process.env.DATABASE_URL) return getDatabaseEnv();
  const stored = await getSecret("DATABASE_URL");
  return getDatabaseEnv({ ...process.env, DATABASE_URL: stored ?? undefined });
}

export async function databaseConfigured(): Promise<boolean> {
  try {
    await resolveDatabaseEnv();
    return true;
  } catch {
    return false;
  }
}
