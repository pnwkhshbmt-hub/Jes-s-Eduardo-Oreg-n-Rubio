import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import { TEST_DATABASE_URL, createTestDatabase } from "./harness";

const HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";

/**
 * Verifica que la conexión DIRECTA aplica RLS gracias al contexto por
 * transacción (src/lib/db/transaction.ts), conectando con un usuario
 * equivalente al "postgres" de Supabase (BYPASSRLS, no superusuario).
 */
describe.skipIf(!TEST_DATABASE_URL)("conexión directa: contexto de seguridad por transacción", () => {
  let admin: Client;
  let drop: () => Promise<void>;
  let appUrl: string;
  let ownerA: string;
  let ownerB: string;
  let tx: typeof import("@/lib/db/transaction");

  beforeAll(async () => {
    const db = await createTestDatabase();
    admin = db.client;
    drop = db.drop;
    const u = new URL(db.url);
    u.username = "supabase_like_postgres";
    appUrl = u.toString();

    await admin.query("set role service_role");
    ownerA = (await admin.query("select public.admin_create_owner('jesus', 'Jesús', $1) as id", [HASH])).rows[0].id;
    await admin.query("select public.admin_seed_subjects($1, $2)", [ownerA, JSON.stringify(INITIAL_SUBJECTS)]);
    await admin.query("reset role");
    ownerB = (await admin.query("insert into profiles (username, display_name) values ('otro', 'Otro') returning id")).rows[0].id;
    await admin.query("insert into subjects (owner_id, slug, name) values ($1, 'ajena', 'Ajena')", [ownerB]);

    // La aplicación usa exactamente esta configuración.
    process.env.DATABASE_URL = appUrl;
    process.env.DATABASE_SSL = "disable";
    tx = await import("@/lib/db/transaction");
  }, 30_000);

  afterAll(async () => {
    const { getPool } = await import("@/lib/db/pool");
    await (await getPool()).end();
    await drop?.();
  });

  it("CONTROL: sin cambio de rol, el usuario tipo Supabase ve datos de todos (BYPASSRLS)", async () => {
    const raw = new Client({ connectionString: appUrl });
    await raw.connect();
    const r = await raw.query("select distinct owner_id from subjects");
    await raw.end();
    expect(r.rowCount).toBe(2); // por eso NUNCA se consulta fuera de runAsOwner
  });

  it("dentro de runAsOwner: rol authenticated y auth.uid() = propietario", async () => {
    const ctx = await tx.runAsOwner(ownerA, (t) =>
      t.one<{ role: string; uid: string }>("select current_user::text as role, auth.uid()::text as uid"),
    );
    expect(ctx).toEqual({ role: "authenticated", uid: ownerA });
  });

  it("RLS se aplica: solo ve sus 12 materias, nunca las ajenas", async () => {
    const rows = await tx.runAsOwner(ownerA, (t) => t.query<{ owner_id: string }>("select owner_id from subjects"));
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.owner_id === ownerA)).toBe(true);
  });

  it("RLS bloquea insertar a nombre de otro propietario", async () => {
    await expect(
      tx.runAsOwner(ownerA, (t) => t.query("insert into subjects (owner_id, slug, name) values ($1, 'z', 'Z')", [ownerB])),
    ).rejects.toThrow(/row-level security/);
  });

  it("no puede leer credenciales ni ejecutar funciones de autenticación", async () => {
    await expect(tx.runAsOwner(ownerA, (t) => t.query("select * from private.credentials"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      tx.runAsOwner(ownerA, (t) => t.query("select * from public.auth_get_owner_credentials('jesus')")),
    ).rejects.toThrow(/permission denied/);
  });

  it("el contexto NO sobrevive a la transacción en la conexión reutilizada", async () => {
    const { getPool } = await import("@/lib/db/pool");
    await tx.runAsOwner(ownerA, (t) => t.query("select 1"));
    // Ocupamos todas las conexiones del pool para inspeccionar las reutilizadas.
    const clients = await Promise.all(Array.from({ length: 5 }, async () => (await getPool()).connect()));
    try {
      for (const c of clients) {
        const r = await c.query(
          "select current_user::text as role, coalesce(current_setting('request.jwt.claims', true), '') as claims",
        );
        expect(r.rows[0]).toEqual({ role: "supabase_like_postgres", claims: "" });
      }
    } finally {
      clients.forEach((c) => c.release());
    }
  });

  it("transacciones concurrentes de propietarios distintos no se mezclan", async () => {
    const [a, b] = await Promise.all([
      tx.runAsOwner(ownerA, async (t) => {
        await t.query("select pg_sleep(0.05)");
        return t.query<{ owner_id: string }>("select distinct owner_id from subjects");
      }),
      tx.runAsOwner(ownerB, (t) => t.query<{ owner_id: string }>("select distinct owner_id from subjects")),
    ]);
    expect(a.map((r) => r.owner_id)).toEqual([ownerA]);
    expect(b.map((r) => r.owner_id)).toEqual([ownerB]);
  });

  it("un error revierte TODAS las modificaciones de la transacción", async () => {
    await expect(
      tx.runAsOwner(ownerA, async (t) => {
        await t.query("update subjects set notes = 'parcial' where slug = 'filosofia'");
        await t.query("insert into subjects (owner_id, slug, name) values ($1, 'nueva', 'Nueva')", [ownerA]);
        throw new Error("falla a mitad");
      }),
    ).rejects.toThrow("falla a mitad");
    const r = await admin.query(
      "select (select notes from subjects where owner_id = $1 and slug = 'filosofia') as notes, (select count(*) from subjects where slug = 'nueva')::int as nuevas",
      [ownerA],
    );
    expect(r.rows[0]).toEqual({ notes: null, nuevas: 0 });
  });

  it("rechaza identificadores de propietario inválidos antes de conectar", () => {
    expect(() => tx.runAsOwner("'; drop table subjects; --", async () => 1)).toThrow(tx.SecurityContextError);
  });

  it("runAsAuthService solo sirve para las funciones de autenticación", async () => {
    const row = await tx.runAsAuthService((t) =>
      t.one<{ profile_id: string }>("select * from public.auth_get_owner_credentials('jesus')"),
    );
    expect(row?.profile_id).toBe(ownerA);
  });
});
