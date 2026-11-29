/**
 * Conexión para scripts locales (fuera de Next.js). Misma política TLS que
 * la aplicación: DATABASE_SSL=verify (defecto) | disable (solo BD local).
 */
import { Client } from "pg";
import { sslOptions, stripSslParams } from "../../src/lib/db/ssl";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta la variable ${name} en .env.local`);
    process.exit(1);
  }
  return value;
}

export async function connect(): Promise<Client> {
  const client = new Client({
    connectionString: stripSslParams(requireEnv("DATABASE_URL")),
    ssl: sslOptions(process.env.DATABASE_SSL, process.env.DATABASE_SSL_CA),
    application_name: "oregon-intelligence-script",
  });
  await client.connect();
  return client;
}
