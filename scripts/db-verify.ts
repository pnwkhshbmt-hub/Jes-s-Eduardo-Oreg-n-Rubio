/**
 * Verificación de seguridad de la base de datos (solo lectura).
 *
 *   npm run db:verify
 *
 * Usa DATABASE_URL de .env.local y comprueba que la conexión directa aplica
 * de verdad las políticas RLS con el contexto por transacción. Todas las
 * comprobaciones se ejecutan en transacciones que se REVIERTEN.
 */
import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { connect } from "./lib/db";

const TABLES = [
  "profiles", "user_preferences", "academic_periods", "subjects", "assignments",
  "assignment_attachments", "grades", "study_plans", "study_sessions",
  "assistant_conversations", "assistant_messages", "notifications", "activity_logs",
];

let failures = 0;
const ok = (msg: string) => console.log(`  ✓ ${msg}`);
const fail = (msg: string) => {
  failures++;
  console.log(`  ✗ ${msg}`);
};

async function inTx<T>(db: Client, fn: () => Promise<T>): Promise<T> {
  await db.query("BEGIN");
  try {
    return await fn();
  } finally {
    await db.query("ROLLBACK");
  }
}

async function expectDenied(db: Client, label: string, role: string, sql: string) {
  try {
    await inTx(db, async () => {
      await db.query(`SET LOCAL ROLE ${role}`);
      await db.query(sql);
    });
    fail(`${label}: se permitió (debería denegarse)`);
  } catch (e) {
    if (/permission denied/.test((e as Error).message)) ok(label);
    else fail(`${label}: error inesperado — ${(e as Error).message}`);
  }
}

async function main() {
  const db = await connect();
  try {
    console.log("\nConexión");
    const who = (
      await db.query("select current_user::text as u, (select rolbypassrls from pg_roles where rolname = current_user) as bypass, (select setting from pg_settings where name = 'ssl') as ssl")
    ).rows[0];
    ok(`conectado como "${who.u}" (BYPASSRLS: ${who.bypass ? "sí → el cambio de rol es obligatorio" : "no"})`);

    console.log("\nRLS en las tablas");
    const rls = await db.query<{ relname: string; on: boolean; forced: boolean }>(
      "select c.relname, c.relrowsecurity as on, c.relforcerowsecurity as forced from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = any($1)",
      [TABLES],
    );
    const byName = new Map(rls.rows.map((r) => [r.relname, r]));
    for (const t of TABLES) {
      const r = byName.get(t);
      if (!r) fail(`${t}: no existe (¿migraciones aplicadas?)`);
      else if (!r.on || !r.forced) fail(`${t}: RLS ${r.on ? "activo pero no forzado" : "desactivado"}`);
    }
    if (TABLES.every((t) => byName.get(t)?.on && byName.get(t)?.forced)) ok(`RLS activo y forzado en las ${TABLES.length} tablas`);

    console.log("\nContexto por transacción (igual que la aplicación)");
    const fakeOwner = randomUUID();
    await inTx(db, async () => {
      await db.query("SET LOCAL ROLE authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [
        JSON.stringify({ sub: fakeOwner, role: "authenticated" }),
        fakeOwner,
      ]);
      const ctx = (await db.query("select current_user::text as role, auth.uid()::text as uid")).rows[0];
      if (ctx.role === "authenticated") ok("SET LOCAL ROLE authenticated funciona");
      else fail(`el rol no cambió (${ctx.role})`);
      if (ctx.uid === fakeOwner) ok("auth.uid() lee el usuario fijado en la transacción");
      else fail(`auth.uid() devolvió ${ctx.uid}`);
      const visible = (
        await db.query("select (select count(*) from profiles) + (select count(*) from subjects) + (select count(*) from assignments) as n")
      ).rows[0].n;
      if (Number(visible) === 0) ok("un usuario sin datos no ve filas de nadie");
      else fail(`un usuario ajeno ve ${visible} filas`);
    });
    const after = (await db.query("select current_user::text as u, coalesce(current_setting('request.jwt.claims', true), '') as c")).rows[0];
    if (after.u === who.u && after.c === "") ok("al terminar la transacción, rol y usuario se restablecen");
    else fail("el contexto sobrevivió a la transacción");

    await inTx(db, async () => {
      await db.query("SET LOCAL ROLE service_role");
      ok("SET LOCAL ROLE service_role funciona (autenticación)");
    }).catch((e) => fail(`service_role: ${(e as Error).message}`));

    console.log("\nAccesos que deben estar prohibidos");
    await expectDenied(db, "anon no lee perfiles", "anon", "select * from public.profiles");
    await expectDenied(db, "authenticated no lee credenciales", "authenticated", "select * from private.credentials");
    await expectDenied(db, "authenticated no ejecuta funciones de autenticación", "authenticated", "select * from public.auth_get_owner_credentials('x')");
    await expectDenied(db, "authenticated no modifica la bitácora", "authenticated", "delete from public.activity_logs");

    console.log("\nAlmacenamiento");
    const bucket = await db
      .query("select public from storage.buckets where id = 'academic-files'")
      .catch(() => ({ rows: [] as { public: boolean }[] }));
    if (bucket.rows[0]?.public === false) ok("bucket academic-files existe y es privado");
    else fail("bucket academic-files ausente o público");

    console.log(failures === 0 ? "\n✓ Verificación completa: la conexión respeta las políticas.\n" : `\n✗ ${failures} comprobación(es) fallida(s). No uses la aplicación hasta corregirlas.\n`);
    process.exitCode = failures === 0 ? 0 : 1;
  } finally {
    await db.end();
  }
}

main().catch((e: Error) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
