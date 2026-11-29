/**
 * Política de bloqueo progresivo para el inicio de sesión.
 *
 * Se cuentan fallos CONSECUTIVOS (un acceso exitoso reinicia el contador)
 * dentro de una ventana de 24 h, por usuario y por IP:
 *   · usuario: a partir de 5 fallos → 15 min, 30, 60… (máx. 24 h)
 *   · IP:      a partir de 20 fallos → mismo crecimiento
 * El bloqueo cuenta desde el último fallo.
 */
export const RATE_LIMIT_WINDOW_MINUTES = 24 * 60;

export const THRESHOLDS = { user: 5, ip: 20 } as const;
const BASE_LOCK_MINUTES = 15;
const MAX_LOCK_MINUTES = 24 * 60;

export interface FailureRecord {
  key: string;
  failures: number;
  lastFailureAt: Date | null;
}

export type LockDecision = { locked: false } | { locked: true; until: Date };

export function lockMinutesFor(failures: number, threshold: number): number {
  if (failures < threshold) return 0;
  return Math.min(BASE_LOCK_MINUTES * 2 ** (failures - threshold), MAX_LOCK_MINUTES);
}

export function evaluateLock(records: FailureRecord[], now: Date): LockDecision {
  let until: Date | null = null;
  for (const r of records) {
    if (!r.lastFailureAt) continue;
    const threshold = r.key.startsWith("ip:") ? THRESHOLDS.ip : THRESHOLDS.user;
    const minutes = lockMinutesFor(r.failures, threshold);
    if (minutes === 0) continue;
    const end = new Date(r.lastFailureAt.getTime() + minutes * 60_000);
    if (end > now && (!until || end > until)) until = end;
  }
  return until ? { locked: true, until } : { locked: false };
}

/** Claves de limitación para un intento. La IP solo si se conoce. */
export function rateLimitKeys(username: string, ip: string | null): string[] {
  const keys = [`user:${username.trim().toLowerCase()}`];
  if (ip) keys.push(`ip:${ip}`);
  return keys;
}

/**
 * IP del cliente detrás del proxy del hosting (Vercel añade x-forwarded-for).
 * Se toma el primer valor; si falta, se limita solo por usuario.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim();
  return ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}
