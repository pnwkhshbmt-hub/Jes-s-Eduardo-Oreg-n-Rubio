import "server-only";
import { getAdminDb } from "@/lib/supabase/admin";
import type { FailureRecord } from "@/lib/auth/rate-limit";

/**
 * Acceso a las funciones de autenticación de la BD (solo service_role).
 * Es el ÚNICO módulo de la aplicación que usa el cliente administrativo.
 */

export interface OwnerCredentials {
  profileId: string;
  displayName: string;
  passwordHash: string;
}

export async function findOwnerCredentials(username: string): Promise<OwnerCredentials | null> {
  const { data, error } = await getAdminDb().rpc("auth_get_owner_credentials", { p_username: username });
  if (error) throw new Error(`auth_get_owner_credentials: ${error.message}`);
  const row = (data as Array<{ profile_id: string; display_name: string; password_hash: string }>)[0];
  return row ? { profileId: row.profile_id, displayName: row.display_name, passwordHash: row.password_hash } : null;
}

export async function recentFailures(keys: string[], windowMinutes: number): Promise<FailureRecord[]> {
  const { data, error } = await getAdminDb().rpc("auth_recent_failures", {
    p_keys: keys,
    p_window_minutes: windowMinutes,
  });
  if (error) throw new Error(`auth_recent_failures: ${error.message}`);
  return (data as Array<{ key: string; failures: number; last_failure_at: string | null }>).map((r) => ({
    key: r.key,
    failures: r.failures,
    lastFailureAt: r.last_failure_at ? new Date(r.last_failure_at) : null,
  }));
}

export async function recordLoginAttempt(keys: string[], succeeded: boolean): Promise<void> {
  const { error } = await getAdminDb().rpc("auth_record_login_attempt", { p_keys: keys, p_succeeded: succeeded });
  if (error) throw new Error(`auth_record_login_attempt: ${error.message}`);
}

export async function ownerExists(profileId: string): Promise<boolean> {
  const { data, error } = await getAdminDb().rpc("auth_owner_exists", { p_profile_id: profileId });
  if (error) throw new Error(`auth_owner_exists: ${error.message}`);
  return data === true;
}
