import { SignJWT } from "jose";

/**
 * Token de corta duración que Supabase (PostgREST/Storage) acepta como
 * rol `authenticated` con `sub` = propietario, activando las políticas RLS
 * `owner_id = auth.uid()`. Se firma en el servidor con el secreto JWT del
 * proyecto; nunca se envía al navegador.
 */
export const RLS_TOKEN_TTL_SECONDS = 300;

export async function signRlsToken(ownerId: string, jwtSecret: string, now = new Date()): Promise<string> {
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ role: "authenticated" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(ownerId)
    .setAudience("authenticated")
    .setIssuedAt(iat)
    .setExpirationTime(iat + RLS_TOKEN_TTL_SECONDS)
    .sign(new TextEncoder().encode(jwtSecret));
}
