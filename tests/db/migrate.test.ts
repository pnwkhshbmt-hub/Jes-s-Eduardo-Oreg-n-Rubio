import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { MIGRATIONS } from "@/generated/migrations";
import { applyMigrations, pendingMigrations } from "@/lib/db/migrate";
import { verifyDatabase } from "@/lib/db/verify";
import { createOwner, ownerExists } from "@/lib/db/bootstrap";
import { TEST_DATABASE_URL, createTestDatabase } from "./harness";

describe("migraciones incrustadas", () => {
  it("coinciden exactamente con supabase/migrations (ejecuta npm run migrations:embed si falla)", () => {
    const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
    expect(MIGRATIONS.map((m) => `${m.name}.sql`)).toEqual(files);
    for (const m of MIGRATIONS) {
      expect(m.checksum).toBe(createHash("sha256").update(readFileSync(`supabase/migrations/${m.name}.sql`, "utf8")).digest("hex"));
    }
  });
});

describe.skipIf(!TEST_DATABASE_URL)("configuración inicial: migraciones, verificación y propietario", () => {
  let db: Client;
  let drop: () => Promise<void>;

  beforeAll(async () => {
    const t = await createTestDatabase({ migrations: false });
    drop = async () => {
      await db.end();
      await t.drop();
    };
    await t.client.end().catch(() => {});
    // Igual que en Supabase: se conecta un usuario no superusuario con BYPASSRLS.
    const u = new URL(t.url);
    u.username = "supabase_like_postgres";
    db = new Client({ connectionString: u.toString() });
    await db.connect();
  }, 30_000);

  afterAll(async () => {
    await drop?.();
  });

  it("en una base vacía todas las migraciones están pendientes", async () => {
    expect(await pendingMigrations(db)).toEqual(MIGRATIONS.map((m) => m.name));
  });

  it("aplica todas, y una segunda vez no hace nada", async () => {
    const first = await applyMigrations(db);
    expect(first.error).toBeUndefined();
    expect(first.applied).toEqual(MIGRATIONS.map((m) => m.name));
    const second = await applyMigrations(db);
    expect(second).toEqual({ applied: [], alreadyApplied: MIGRATIONS.map((m) => m.name) });
    expect(await pendingMigrations(db)).toEqual([]);
  });

  it("detecta una migración aplicada que fue modificada", async () => {
    const tampered = MIGRATIONS.map((m, i) => (i === 0 ? { ...m, checksum: "x".repeat(64) } : m));
    const r = await applyMigrations(db, tampered);
    expect(r.error?.migration).toBe(MIGRATIONS[0]!.name);
  });

  it("una migración con error se revierte por completo", async () => {
    const bad = [...MIGRATIONS, { name: "99999999999999_mala", checksum: "y".repeat(64), sql: "create table public.nueva (id int); select 1/0;" }];
    const r = await applyMigrations(db, bad);
    expect(r.error?.migration).toBe("99999999999999_mala");
    expect((await db.query("select to_regclass('public.nueva') as t")).rows[0].t).toBeNull();
  });

  it("la verificación de seguridad pasa completa", async () => {
    const checks = await verifyDatabase(db);
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    expect(checks.length).toBeGreaterThanOrEqual(10);
  });

  it("crea al propietario una sola vez, con sus 12 materias", async () => {
    expect(await ownerExists(db)).toBe(false);
    const r = await createOwner(db, { username: "jesus", displayName: "Jesús", password: "Violín-Concertino-26" });
    expect(r.subjects).toBe(12);
    expect(await ownerExists(db)).toBe(true);
    await expect(createOwner(db, { username: "otro", displayName: "Otro", password: "Otra-Clave-Segura-99" })).rejects.toThrow(/Ya existe un propietario/);
  });
});
