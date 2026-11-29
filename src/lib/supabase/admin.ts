import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/config/env";

/**
 * Cliente con service_role: OMITE RLS.
 *
 * Uso permitido únicamente en:
 *   · src/data/auth-repository.ts (funciones auth_* de la BD)
 * Los servicios de dominio deben usar getOwnerDb() (src/lib/supabase/owner.ts).
 */
let client: SupabaseClient | undefined;

export function getAdminDb(): SupabaseClient {
  if (!client) {
    const env = getSupabaseEnv();
    client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return client;
}
