import { spawn, type ChildProcess } from "node:child_process";
import type { Client } from "pg";
import { createTestDatabase } from "../db/harness";
import { hashPassword } from "../../src/lib/auth/password";
import { INITIAL_SUBJECTS } from "../../src/config/subjects";

export const PASSWORD = "Violín-Concertino-26";

/** BD desechable + propietario + `next start` conectado como usuario tipo Supabase. */
export async function startStack(
  port: number,
  extraEnv: Record<string, string> = {},
  opts: { bare?: boolean; withoutDatabaseEnv?: boolean } = {},
): Promise<{ app: string; db: Client; ownerId: string; dbUrl: string; stop: () => Promise<void> }> {
  const app = `http://127.0.0.1:${port}`;
  if (await fetch(`${app}/api/health`).then(() => true, () => false)) throw new Error(`Puerto ${port} ocupado.`);
  // bare: base de datos vacía (solo la emulación de Supabase), sin migraciones ni propietario.
  const { client: db, url, drop } = await createTestDatabase({ migrations: !opts.bare });
  let ownerId = "";
  if (!opts.bare) {
    await db.query("BEGIN; SET LOCAL ROLE service_role");
    ownerId = (await db.query("select public.admin_create_owner('jesus', 'Jesús Eduardo', $1) as id", [await hashPassword(PASSWORD)])).rows[0].id;
    await db.query("select public.admin_seed_subjects($1, $2)", [ownerId, JSON.stringify(INITIAL_SUBJECTS)]);
    await db.query("COMMIT");
  }

  const dbUrl = new URL(url);
  dbUrl.username = "supabase_like_postgres";
  dbUrl.password = "clave-local-de-prueba";
  const proc: ChildProcess = spawn("node_modules/.bin/next", ["start", "-p", String(port), "-H", "127.0.0.1"], {
    detached: true,
    env: {
      ...process.env,
      NODE_ENV: "production",
      AUTH_SECRET: "a".repeat(48),
      AUTH_TRUST_HOST: "true",
      ...(opts.withoutDatabaseEnv ? {} : { DATABASE_URL: dbUrl.toString() }),
      DATABASE_SSL: "disable",
      ...extraEnv,
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const end = Date.now() + 30_000;
  for (;;) {
    if (await fetch(`${app}/api/health`).then((r) => r.ok, () => false)) break;
    if (Date.now() > end) throw new Error("La aplicación no arrancó.");
    await new Promise((r) => setTimeout(r, 300));
  }
  return {
    app,
    db,
    ownerId,
    dbUrl: dbUrl.toString(),
    stop: async () => {
      if (proc.pid) process.kill(-proc.pid, "SIGTERM");
      await drop();
    },
  };
}
