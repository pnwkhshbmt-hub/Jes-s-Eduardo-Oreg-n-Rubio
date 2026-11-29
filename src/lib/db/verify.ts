import { randomUUID } from "node:crypto";
import type { ClientBase } from "pg";

/**
 * Verificación de seguridad de la base de datos (solo lectura; cada prueba
 * corre en una transacción que se revierte). La usan `npm run db:verify` y
 * la página de configuración inicial.
 */
export interface Check {
  ok: boolean;
  label: string;
}

const TABLES = [
  "profiles", "user_preferences", "academic_periods", "subjects", "assignments",
  "assignment_attachments", "grades", "study_plans", "study_sessions",
  "assistant_conversations", "assistant_messages", "notifications", "activity_logs",
  "push_subscriptions",
];

async function inTx<T>(db: ClientBase, fn: () => Promise<T>): Promise<T> {
  await db.query("BEGIN");
  try {
    return await fn();
  } finally {
    await db.query("ROLLBACK");
  }
}

export async function verifyDatabase(db: ClientBase): Promise<Check[]> {
  const out: Check[] = [];
  const add = (ok: boolean, label: string) => out.push({ ok, label });

  const who = (await db.query("select current_user::text as u, (select rolbypassrls from pg_roles where rolname = current_user) as bypass")).rows[0];
  add(true, `Conectado como "${who.u}"${who.bypass ? " (puede omitir RLS: el cambio de rol por transacción es obligatorio)" : ""}`);

  const rls = await db.query<{ relname: string; on: boolean; forced: boolean }>(
    "select c.relname, c.relrowsecurity as on, c.relforcerowsecurity as forced from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = any($1)",
    [TABLES],
  );
  const by = new Map(rls.rows.map((r) => [r.relname, r]));
  const missing = TABLES.filter((t) => !by.get(t));
  const weak = TABLES.filter((t) => by.get(t) && !(by.get(t)!.on && by.get(t)!.forced));
  add(missing.length === 0 && weak.length === 0, missing.length ? `Faltan tablas: ${missing.join(", ")}` : weak.length ? `RLS no forzado en: ${weak.join(", ")}` : `RLS activo y forzado en las ${TABLES.length} tablas`);

  const fake = randomUUID();
  try {
    await inTx(db, async () => {
      await db.query("SET LOCAL ROLE authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: fake, role: "authenticated" }), fake]);
      const ctx = (await db.query("select current_user::text as role, auth.uid()::text as uid")).rows[0];
      add(ctx.role === "authenticated" && ctx.uid === fake, "El contexto de usuario por transacción funciona (rol + auth.uid())");
      const n = Number((await db.query("select (select count(*) from profiles) + (select count(*) from subjects) + (select count(*) from assignments) as n")).rows[0].n);
      add(n === 0, n === 0 ? "Un usuario ajeno no ve filas de nadie" : `¡Un usuario ajeno ve ${n} filas!`);
    });
  } catch (e) {
    add(false, `No se pudo cambiar al rol authenticated: ${(e as Error).message}`);
  }
  const after = (await db.query("select current_user::text as u, coalesce(current_setting('request.jwt.claims', true), '') as c")).rows[0];
  add(after.u === who.u && after.c === "", "El contexto no sobrevive a la transacción");

  try {
    await inTx(db, () => db.query("SET LOCAL ROLE service_role"));
    add(true, "Rol de autenticación disponible (service_role)");
  } catch (e) {
    add(false, `service_role: ${(e as Error).message}`);
  }

  for (const [label, role, sql] of [
    ["anon no lee perfiles", "anon", "select * from public.profiles"],
    ["authenticated no lee credenciales", "authenticated", "select * from private.credentials"],
    ["authenticated no ejecuta funciones de autenticación", "authenticated", "select * from public.auth_get_owner_credentials('x')"],
    ["authenticated no modifica la bitácora", "authenticated", "delete from public.activity_logs"],
  ] as const) {
    try {
      await inTx(db, async () => {
        await db.query(`SET LOCAL ROLE ${role}`);
        await db.query(sql);
      });
      add(false, `${label}: ¡se permitió!`);
    } catch (e) {
      add(/permission denied/.test((e as Error).message), /permission denied/.test((e as Error).message) ? label : `${label}: error inesperado (${(e as Error).message})`);
    }
  }

  const bucket = await db.query("select public from storage.buckets where id = 'academic-files'").catch(() => ({ rows: [] as { public: boolean }[] }));
  add(bucket.rows[0]?.public === false, bucket.rows[0]?.public === false ? "Almacenamiento de archivos privado" : "Bucket academic-files ausente o público");
  return out;
}
