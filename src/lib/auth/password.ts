import { hash, verify } from "@node-rs/argon2";

/**
 * Hash de contraseñas con Argon2id (parámetros mínimos recomendados por
 * OWASP: 19 MiB, 2 iteraciones, 1 hilo). El algoritmo por defecto de
 * @node-rs/argon2 es Argon2id; se fija explícitamente (2 = Argon2id).
 *
 * Sin `server-only` a propósito: también lo usa el script local de
 * inicialización del propietario. No maneja secretos de la aplicación.
 */
export const ARGON2_OPTIONS = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/** Nunca lanza: un hash corrupto o vacío equivale a "no coincide". */
export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;
/**
 * Hash señuelo para verificar aunque el usuario no exista, de modo que el
 * tiempo de respuesta no revele si un nombre de usuario es válido.
 */
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword("oregon-intelligence-dummy-password");
  return dummyHash;
}
