import { signInSchema } from "@/validation/auth";
import { RATE_LIMIT_WINDOW_MINUTES, clientIp, evaluateLock, rateLimitKeys, type FailureRecord } from "./rate-limit";

/**
 * Lógica de verificación de credenciales, independiente de Auth.js y de
 * Supabase (dependencias inyectadas) para poder probarla de forma aislada.
 */
export interface AuthorizeDeps {
  findOwnerCredentials(
    username: string,
  ): Promise<{ profileId: string; displayName: string; passwordHash: string } | null>;
  recentFailures(keys: string[], windowMinutes: number): Promise<FailureRecord[]>;
  recordLoginAttempt(keys: string[], succeeded: boolean): Promise<void>;
  verifyPassword(hash: string, password: string): Promise<boolean>;
  getDummyHash(): Promise<string>;
  now(): Date;
}

export type AuthorizeResult =
  | { ok: true; user: { id: string; name: string } }
  | { ok: false; reason: "invalid" | "locked" };

export async function authorizeCredentials(
  raw: Partial<Record<string, unknown>>,
  headers: Headers,
  deps: AuthorizeDeps,
): Promise<AuthorizeResult> {
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };

  const username = parsed.data.username.toLowerCase();
  const keys = rateLimitKeys(username, clientIp(headers));

  // 1. Bloqueo vigente: no se verifica la contraseña ni se registra intento.
  const lock = evaluateLock(await deps.recentFailures(keys, RATE_LIMIT_WINDOW_MINUTES), deps.now());
  if (lock.locked) return { ok: false, reason: "locked" };

  // 2. Verificación con tiempo constante respecto a la existencia del usuario.
  const owner = await deps.findOwnerCredentials(username);
  const hash = owner?.passwordHash ?? (await deps.getDummyHash());
  const valid = (await deps.verifyPassword(hash, parsed.data.password)) && owner !== null;

  // 3. Registro del intento (alimenta el bloqueo progresivo).
  await deps.recordLoginAttempt(keys, valid);

  return valid && owner
    ? { ok: true, user: { id: owner.profileId, name: owner.displayName } }
    : { ok: false, reason: "invalid" };
}
