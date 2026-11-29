/**
 * Conexión para scripts locales (fuera de Next.js). Misma política TLS que
 * la aplicación: DATABASE_SSL=verify (defecto) | disable (solo BD local).
 */
import { Client } from "pg";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta la variable ${name} en .env.local`);
    process.exit(1);
  }
  return value;
}

export async function connect(): Promise<Client> {
  const url = new URL(requireEnv("DATABASE_URL"));
  for (const k of ["sslmode", "sslcert", "sslkey", "sslrootcert", "ssl"]) url.searchParams.delete(k);
  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/g, "\n");
  const client = new Client({
    connectionString: url.toString(),
    ssl: process.env.DATABASE_SSL === "disable" ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    application_name: "oregon-intelligence-script",
  });
  await client.connect();
  return client;
}
