import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

/**
 * Crea una base de datos desechable, aplica la emulación de Supabase y TODAS
 * las migraciones en orden. Requiere TEST_DATABASE_URL (superusuario).
 */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

export async function createTestDatabase(opts: { migrations?: boolean } = {}): Promise<{ client: Client; url: string; drop: () => Promise<void> }> {
  if (!TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL no definido");
  const name = `oregon_test_${process.pid}_${Date.now()}`;
  const admin = new Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  await admin.query(`create database ${name}`);

  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${name}`;
  const client = new Client({ connectionString: url.toString() });
  await client.connect();

  const root = process.cwd();
  await client.query(readFileSync(join(root, "tests/db/supabase-shim.sql"), "utf8"));
  const dir = join(root, "supabase/migrations");
  for (const file of opts.migrations === false ? [] : readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await client.query(readFileSync(join(dir, file), "utf8"));
    } catch (e) {
      throw new Error(`Falló la migración ${file}: ${(e as Error).message}`);
    }
  }

  return {
    client,
    url: url.toString(),
    drop: async () => {
      await client.end();
      await admin.query(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}

/** Ejecuta `fn` como el rol indicado y con los claims JWT dados, en una transacción revertida. */
export async function as<T>(
  client: Client,
  role: "anon" | "authenticated" | "service_role",
  sub: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await client.query("begin");
  try {
    await client.query(`set local role ${role}`);
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(sub ? { sub, role } : { role }),
    ]);
    return await fn();
  } finally {
    await client.query("rollback");
  }
}
