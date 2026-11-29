import "server-only";
import { runAsAuthService } from "@/lib/db/transaction";
import type { FailureRecord } from "@/lib/auth/rate-limit";

/**
 * Acceso a las funciones de autenticación de la BD (rol service_role, solo
 * funciones auth_* con SECURITY DEFINER). Único módulo que usa ese rol.
 */

export interface OwnerCredentials {
  profileId: string;
  displayName: string;
  passwordHash: string;
}

export async function findOwnerCredentials(username: string): Promise<OwnerCredentials | null> {
  const row = await runAsAuthService((tx) =>
    tx.one<{ profile_id: string; display_name: string; password_hash: string }>(
      "select * from public.auth_get_owner_credentials($1)",
      [username],
    ),
  );
  return row ? { profileId: row.profile_id, displayName: row.display_name, passwordHash: row.password_hash } : null;
}

export async function recentFailures(keys: string[], windowMinutes: number): Promise<FailureRecord[]> {
  const rows = await runAsAuthService((tx) =>
    tx.query<{ key: string; failures: number; last_failure_at: Date | null }>(
      "select * from public.auth_recent_failures($1::text[], $2)",
      [keys, windowMinutes],
    ),
  );
  return rows.map((r) => ({ key: r.key, failures: r.failures, lastFailureAt: r.last_failure_at }));
}

export async function recordLoginAttempt(keys: string[], succeeded: boolean): Promise<void> {
  await runAsAuthService((tx) => tx.query("select public.auth_record_login_attempt($1::text[], $2)", [keys, succeeded]));
}

export async function ownerExists(profileId: string): Promise<boolean> {
  const row = await runAsAuthService((tx) =>
    tx.one<{ exists: boolean }>("select public.auth_owner_exists($1) as exists", [profileId]),
  );
  return row?.exists === true;
}
