import "server-only";
import { timingSafeEqual } from "node:crypto";
import { Client } from "pg";
import { getDatabaseEnv, getSetupEnv, getIntegrationStatus, MissingConfigurationError, type DatabaseEnv } from "@/config/env";
import { resolveDatabaseEnv } from "@/lib/config/database";
import { canStoreSecrets, setSecret } from "@/lib/config/secret-store";
import * as secretStore from "@/lib/config/secret-store";
import { applyMigrations, pendingMigrations, type MigrationReport } from "@/lib/db/migrate";
import { verifyDatabase, type Check } from "@/lib/db/verify";
import { createOwner, ownerExists } from "@/lib/db/bootstrap";
import { sslOptions, stripSslParams } from "@/lib/db/ssl";
import { passwordPolicy, usernameSchema } from "@/validation/password-policy";

/**
 * Configuración inicial desde el navegador (sin terminal). Todas las
 * operaciones exigen el código SETUP_TOKEN y usan una conexión administrativa
 * de corta duración. Crear al propietario solo es posible una vez.
 */

export function setupEnabled(): boolean {
  try {
    getSetupEnv();
    return true;
  } catch {
    return false;
  }
}

export function checkToken(token: unknown): boolean {
  if (typeof token !== "string" || !setupEnabled()) return false;
  const a = Buffer.from(token.trim());
  const b = Buffer.from(getSetupEnv().SETUP_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Mensaje comprensible para errores de conexión frecuentes (sin datos sensibles). */
export function explainConnectionError(e: unknown): string {
  const err = e as { code?: string; message?: string };
  const msg = err.message ?? "";
  if (e instanceof MissingConfigurationError) return "Falta DATABASE_URL en Netlify (o no tiene el formato postgres://…).";
  if (err.code === "ENOTFOUND" || /getaddrinfo/.test(msg)) return "No se encontró el servidor de la base de datos. Revisa que DATABASE_URL esté copiada completa.";
  if (err.code === "28P01" || /password authentication failed/i.test(msg)) return "La contraseña de la base de datos no es correcta. Revisa la que pusiste en DATABASE_URL.";
  if (/self[- ]signed certificate|unable to verify|certificate/i.test(msg)) return "La conexión segura necesita el certificado de Supabase. Envíaselo a quien configura la app (es público).";
  if (/timeout|ETIMEDOUT|ECONNREFUSED/i.test(msg)) return "La base de datos no respondió. Verifica que el proyecto de Supabase esté activo y usa la conexión «Transaction pooler».";
  if (/tenant or user not found/i.test(msg)) return "Supabase no reconoce el usuario. Copia de nuevo la cadena de «Transaction pooler».";
  return `No se pudo conectar: ${msg.slice(0, 200)}`;
}

async function withAdmin<T>(fn: (db: Client) => Promise<T>, override?: DatabaseEnv): Promise<T> {
  const env = override ?? (await resolveDatabaseEnv());
  const db = new Client({
    connectionString: stripSslParams(env.DATABASE_URL),
    ssl: sslOptions(env.DATABASE_SSL, env.DATABASE_SSL_CA),
    connectionTimeoutMillis: 10_000,
    application_name: "oregon-setup",
  });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end().catch(() => {});
  }
}

export interface SetupStatus {
  database: { ok: true } | { ok: false; error: string; missing: boolean };
  /** Error del almacén de configuración, si lo hubo (diagnóstico). */
  storeError?: string | null;
  /** Se puede pegar la dirección de la base de datos aquí (sin panel del hosting). */
  canPasteDatabaseUrl: boolean;
  pending: string[];
  ownerExists: boolean;
  checks: Check[];
  authReady: boolean;
}

export async function getSetupStatus(): Promise<SetupStatus> {
  const authReady = getIntegrationStatus().auth;
  try {
    return await withAdmin(async (db) => {
      const pending = await pendingMigrations(db);
      const owner = pending.length === 0 ? await ownerExists(db) : false;
      const checks = pending.length === 0 ? await verifyDatabase(db) : [];
      return { database: { ok: true as const }, canPasteDatabaseUrl: false, pending, ownerExists: owner, checks, authReady };
    });
  } catch (e) {
    const missing = e instanceof MissingConfigurationError;
    return {
      database: { ok: false, error: explainConnectionError(e), missing },
      canPasteDatabaseUrl: !process.env.DATABASE_URL && canStoreSecrets(),
      storeError: secretStore.lastStoreError,
      pending: [],
      ownerExists: false,
      checks: [],
      authReady,
    };
  }
}

/** Errores frecuentes al copiar la dirección desde Supabase, explicados. */
export function checkPastedDatabaseUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const url = raw.trim();
  if (!/^postgres(ql)?:\/\//.test(url)) return { ok: false, error: "Debe empezar con postgresql:// (cópiala de Supabase → Connect → Transaction pooler)." };
  if (/\s/.test(url)) return { ok: false, error: "Tiene espacios o saltos de línea. Cópiala de nuevo, completa." };
  if (/YOUR-PASSWORD|\[|\]/i.test(url)) return { ok: false, error: "Todavía tiene [YOUR-PASSWORD]. Cámbialo por tu contraseña y quita los corchetes." };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "La dirección no es válida. Cópiala de nuevo." };
  }
  if (!parsed.password) return { ok: false, error: "Falta la contraseña dentro de la dirección." };
  if (parsed.hostname.endsWith("supabase.com") && parsed.port && parsed.port !== "6543") {
    return { ok: false, error: "Usa la dirección de «Transaction pooler» (termina en :6543/postgres)." };
  }
  return { ok: true, url };
}

/**
 * Guarda la dirección de la base de datos (cifrada) tras comprobar que
 * conecta. Solo durante la configuración inicial: si ya existe el
 * propietario, no se puede cambiar desde aquí.
 */
export async function saveDatabaseUrl(raw: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (process.env.DATABASE_URL) return { ok: false, error: "La base de datos ya está configurada en el servidor." };
  if (!canStoreSecrets()) return { ok: false, error: "Este servidor no puede guardar la configuración." };
  const checked = checkPastedDatabaseUrl(raw);
  if (!checked.ok) return checked;
  let env: DatabaseEnv;
  try {
    env = getDatabaseEnv({ ...process.env, DATABASE_URL: checked.url });
  } catch {
    return { ok: false, error: "La dirección no es válida." };
  }
  try {
    const alreadyOwned = await withAdmin(async (db) => {
      await db.query("select 1");
      const pending = await pendingMigrations(db);
      return pending.length === 0 ? await ownerExists(db) : false;
    }, env);
    if (alreadyOwned) return { ok: false, error: "Esa base de datos ya tiene propietario." };
  } catch (e) {
    return { ok: false, error: explainConnectionError(e) };
  }
  try {
    await setSecret("DATABASE_URL", checked.url);
  } catch (e) {
    return { ok: false, error: `No se pudo guardar: ${(e as Error).message}` };
  }
  return { ok: true };
}

export async function runMigrations(): Promise<{ report: MigrationReport; checks: Check[] } | { error: string }> {
  try {
    return await withAdmin(async (db) => {
      const report = await applyMigrations(db);
      const checks = report.error ? [] : await verifyDatabase(db);
      return { report, checks };
    });
  } catch (e) {
    return { error: explainConnectionError(e) };
  }
}

export async function createInitialOwner(input: { username: string; displayName: string; password: string; confirm: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const username = usernameSchema.safeParse(input.username);
  if (!username.success) return { ok: false, error: username.error.issues[0]!.message };
  const displayName = input.displayName.trim();
  if (displayName.length < 1 || displayName.length > 120) return { ok: false, error: "Escribe tu nombre (máx. 120 caracteres)." };
  const pw = passwordPolicy(username.data).safeParse(input.password);
  if (!pw.success) return { ok: false, error: pw.error.issues.map((i) => i.message).join(" ") };
  if (input.password !== input.confirm) return { ok: false, error: "Las contraseñas no coinciden." };
  try {
    return await withAdmin(async (db) => {
      if ((await pendingMigrations(db)).length) return { ok: false as const, error: "Primero prepara la base de datos." };
      if (await ownerExists(db)) return { ok: false as const, error: "La cuenta del propietario ya existe." };
      await createOwner(db, { username: username.data, displayName, password: input.password });
      return { ok: true as const };
    });
  } catch (e) {
    if (/Ya existe un propietario/.test((e as Error).message)) return { ok: false, error: "La cuenta del propietario ya existe." };
    return { ok: false, error: explainConnectionError(e) };
  }
}
