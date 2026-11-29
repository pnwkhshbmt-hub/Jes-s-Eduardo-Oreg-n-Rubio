import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/config/env";
import { requireOwner } from "@/lib/auth/session";
import { signRlsToken } from "./rls-token";

/**
 * Cliente de base de datos y Storage para el propietario autenticado.
 * Verifica la sesión ANTES de crear el cliente y opera bajo RLS: aunque un
 * servicio olvidara filtrar por owner_id, la base de datos lo haría.
 */
export async function getOwnerDb(): Promise<{ db: SupabaseClient; ownerId: string }> {
  const { ownerId } = await requireOwner();
  const env = getSupabaseEnv();
  const token = await signRlsToken(ownerId, env.SUPABASE_JWT_SECRET);
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { db, ownerId };
}
