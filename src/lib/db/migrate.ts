import type { ClientBase } from "pg";
import { MIGRATIONS, type EmbeddedMigration } from "@/generated/migrations";

/**
 * Aplica las migraciones versionadas pendientes, cada una en su propia
 * transacción, y registra cuáles se aplicaron (con su huella SHA-256).
 * Una migración ya aplicada que cambió se detecta y detiene el proceso.
 * Debe ejecutarse con el usuario administrador de la base de datos.
 */
export interface MigrationReport {
  applied: string[];
  alreadyApplied: string[];
  error?: { migration: string; message: string };
}

export async function pendingMigrations(client: ClientBase, all: EmbeddedMigration[] = MIGRATIONS): Promise<string[]> {
  const exists = await client.query("select to_regclass('private.oregon_migrations') as t");
  if (!exists.rows[0]?.t) return all.map((m) => m.name);
  const done = new Set((await client.query<{ name: string }>("select name from private.oregon_migrations")).rows.map((r) => r.name));
  return all.filter((m) => !done.has(m.name)).map((m) => m.name);
}

export async function applyMigrations(client: ClientBase, all: EmbeddedMigration[] = MIGRATIONS): Promise<MigrationReport> {
  await client.query(`
    create schema if not exists private;
    revoke all on schema private from public;
    create table if not exists private.oregon_migrations (
      name text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    );`);
  const done = new Map(
    (await client.query<{ name: string; checksum: string }>("select name, checksum from private.oregon_migrations")).rows.map((r) => [r.name, r.checksum]),
  );
  const report: MigrationReport = { applied: [], alreadyApplied: [] };
  for (const m of all) {
    const prev = done.get(m.name);
    if (prev) {
      if (prev !== m.checksum) {
        report.error = { migration: m.name, message: "La migración ya aplicada fue modificada. Crea una migración nueva en lugar de editarla." };
        return report;
      }
      report.alreadyApplied.push(m.name);
      continue;
    }
    try {
      await client.query("BEGIN");
      await client.query(m.sql);
      await client.query("insert into private.oregon_migrations (name, checksum) values ($1, $2)", [m.name, m.checksum]);
      await client.query("COMMIT");
      report.applied.push(m.name);
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      report.error = { migration: m.name, message: (e as Error).message };
      return report;
    }
  }
  return report;
}
