import "server-only";
import type { PoolClient, QueryResultRow } from "pg";
import { getPool } from "./pool";

/**
 * Ejecución de consultas con contexto de seguridad explícito.
 *
 * Una conexión directa NO aplica por sí sola el contexto de autenticación de
 * Supabase, y el usuario `postgres` de Supabase puede omitir RLS. Por eso
 * cada operación:
 *   1. abre una transacción y cambia a un rol sin BYPASSRLS (SET LOCAL ROLE);
 *   2. fija los claims que lee auth.uid() con set_config(..., true) (locales);
 *   3. VERIFICA current_user y auth.uid() antes de ejecutar nada;
 *   4. confirma o revierte; al terminar, rol y claims desaparecen.
 */

/**
 * Una transacción = una conexión: las consultas dentro de `fn` deben
 * ejecutarse en secuencia (await), nunca con Promise.all.
 */
export interface Tx {
  query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<R[]>;
  /** Primera fila o null. */
  one<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<R | null>;
}

export class SecurityContextError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecurityContextError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function wrap(client: PoolClient): Tx {
  return {
    async query(text, values) {
      return (await client.query(text, values)).rows;
    },
    async one(text, values) {
      return (await client.query(text, values)).rows[0] ?? null;
    },
  };
}

async function run<T>(
  role: "authenticated" | "service_role",
  sub: string | null,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const client = await (await getPool()).connect();
  let broken = false;
  try {
    // Rol fijo (no interpolado desde datos externos).
    await client.query(`BEGIN; SET LOCAL ROLE ${role}`);
    const claims = JSON.stringify(sub ? { sub, role } : { role });
    await client.query(
      `select set_config('request.jwt.claims', $1, true),
              set_config('request.jwt.claim.sub', $2, true),
              set_config('request.jwt.claim.role', $3, true)`,
      [claims, sub ?? "", role],
    );

    const check = await client.query<{ role: string; uid: string | null }>(
      "select current_user::text as role, auth.uid()::text as uid",
    );
    const ctx = check.rows[0];
    if (!ctx || ctx.role !== role || (sub !== null && ctx.uid !== sub)) {
      throw new SecurityContextError("No se pudo establecer el contexto de seguridad de la transacción.");
    }

    const result = await fn(wrap(client));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      broken = true; // conexión inutilizable: se descarta en lugar de devolverla al pool
    }
    throw error;
  } finally {
    client.release(broken);
  }
}

/**
 * Operación como el propietario autenticado: rol `authenticated` + RLS.
 * `ownerId` debe provenir de la sesión verificada en el servidor
 * (usa withOwnerTx de src/lib/db/owner.ts, no esta función directamente).
 */
export function runAsOwner<T>(ownerId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(ownerId)) throw new SecurityContextError("Identificador de propietario inválido.");
  return run("authenticated", ownerId, fn);
}

/**
 * Operación de autenticación (antes de existir sesión): rol `service_role`.
 * Uso exclusivo de src/data/auth-repository.ts, que solo invoca funciones
 * auth_* con permisos acotados.
 */
export function runAsAuthService<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return run("service_role", null, fn);
}
