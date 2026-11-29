import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/config/env";
import { signRlsToken } from "./rls-token";

/**
 * Cliente de Supabase Storage para el propietario. El JWT (5 min) activa las
 * políticas del bucket: solo su carpeta <ownerId>/. `ownerId` debe venir de
 * la sesión verificada (los servicios lo obtienen de withOwnerTx).
 */
export async function getOwnerStorage(ownerId: string) {
  const env = getSupabaseEnv();
  const token = await signRlsToken(ownerId, env.SUPABASE_JWT_SECRET);
  const client = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client.storage.from(env.SUPABASE_STORAGE_BUCKET);
}
