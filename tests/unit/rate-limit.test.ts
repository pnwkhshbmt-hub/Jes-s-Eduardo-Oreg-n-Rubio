import { describe, expect, it } from "vitest";
import { clientIp, evaluateLock, lockMinutesFor, rateLimitKeys } from "@/lib/auth/rate-limit";

const now = new Date("2026-11-29T20:00:00Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe("bloqueo progresivo de acceso", () => {
  it("duplica el bloqueo por cada fallo adicional con tope de 24 h", () => {
    expect(lockMinutesFor(4, 5)).toBe(0);
    expect(lockMinutesFor(5, 5)).toBe(15);
    expect(lockMinutesFor(6, 5)).toBe(30);
    expect(lockMinutesFor(7, 5)).toBe(60);
    expect(lockMinutesFor(50, 5)).toBe(24 * 60);
  });

  it("bloquea al usuario tras 5 fallos mientras dure la penalización", () => {
    const r = evaluateLock([{ key: "user:jesus", failures: 5, lastFailureAt: minutesAgo(10) }], now);
    expect(r).toEqual({ locked: true, until: new Date(minutesAgo(10).getTime() + 15 * 60_000) });
  });

  it("libera cuando la penalización ya pasó", () => {
    expect(evaluateLock([{ key: "user:jesus", failures: 5, lastFailureAt: minutesAgo(16) }], now)).toEqual({
      locked: false,
    });
  });

  it("la IP tolera más fallos que el usuario", () => {
    expect(evaluateLock([{ key: "ip:1.2.3.4", failures: 5, lastFailureAt: minutesAgo(1) }], now).locked).toBe(false);
    expect(evaluateLock([{ key: "ip:1.2.3.4", failures: 20, lastFailureAt: minutesAgo(1) }], now).locked).toBe(true);
  });

  it("usa el bloqueo más largo entre usuario e IP", () => {
    const r = evaluateLock(
      [
        { key: "user:jesus", failures: 5, lastFailureAt: minutesAgo(1) },
        { key: "ip:1.2.3.4", failures: 21, lastFailureAt: minutesAgo(1) },
      ],
      now,
    );
    expect(r.locked && r.until.getTime()).toBe(minutesAgo(1).getTime() + 30 * 60_000);
  });

  it("genera claves normalizadas y omite la IP desconocida", () => {
    expect(rateLimitKeys(" Jesus ", "1.2.3.4")).toEqual(["user:jesus", "ip:1.2.3.4"]);
    expect(rateLimitKeys("jesus", null)).toEqual(["user:jesus"]);
  });

  it("lee la IP del primer x-forwarded-for y rechaza valores extraños", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
    expect(clientIp(new Headers({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientIp(new Headers({ "x-forwarded-for": "<script>" }))).toBeNull();
    expect(clientIp(new Headers())).toBeNull();
  });
});
