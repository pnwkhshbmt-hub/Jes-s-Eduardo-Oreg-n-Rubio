import { describe, expect, it, vi } from "vitest";
import { authorizeCredentials, type AuthorizeDeps } from "@/lib/auth/authorize";

const OWNER = { profileId: "11111111-1111-1111-1111-111111111111", displayName: "Jesús", passwordHash: "HASH" };

function deps(overrides: Partial<AuthorizeDeps> = {}): AuthorizeDeps {
  return {
    findOwnerCredentials: vi.fn(async (u: string) => (u === "jesus" ? OWNER : null)),
    recentFailures: vi.fn(async () => []),
    recordLoginAttempt: vi.fn(async () => {}),
    verifyPassword: vi.fn(async (hash: string, pw: string) => hash === "HASH" && pw === "correcta"),
    getDummyHash: vi.fn(async () => "DUMMY"),
    now: () => new Date("2026-11-29T20:00:00Z"),
    ...overrides,
  };
}
const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });

describe("autorización de credenciales", () => {
  it("acepta credenciales válidas (usuario sin distinguir mayúsculas) y registra éxito", async () => {
    const d = deps();
    const r = await authorizeCredentials({ username: "Jesus", password: "correcta" }, headers, d);
    expect(r).toEqual({ ok: true, user: { id: OWNER.profileId, name: "Jesús" } });
    expect(d.recordLoginAttempt).toHaveBeenCalledWith(["user:jesus", "ip:203.0.113.9"], true);
  });

  it("rechaza contraseña incorrecta y registra el fallo", async () => {
    const d = deps();
    expect(await authorizeCredentials({ username: "jesus", password: "mala" }, headers, d)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(d.recordLoginAttempt).toHaveBeenCalledWith(["user:jesus", "ip:203.0.113.9"], false);
  });

  it("con usuario inexistente verifica contra el hash señuelo (mismo costo) y responde igual", async () => {
    const d = deps();
    const r = await authorizeCredentials({ username: "nadie", password: "correcta" }, headers, d);
    expect(r).toEqual({ ok: false, reason: "invalid" });
    expect(d.verifyPassword).toHaveBeenCalledWith("DUMMY", "correcta");
  });

  it("nunca acepta al usuario inexistente aunque el señuelo coincidiera", async () => {
    const d = deps({ verifyPassword: vi.fn(async () => true) });
    expect((await authorizeCredentials({ username: "nadie", password: "x" }, headers, d)).ok).toBe(false);
  });

  it("con bloqueo vigente no verifica la contraseña ni registra intento", async () => {
    const d = deps({
      recentFailures: vi.fn(async () => [
        { key: "user:jesus", failures: 5, lastFailureAt: new Date("2026-11-29T19:55:00Z") },
      ]),
    });
    const r = await authorizeCredentials({ username: "jesus", password: "correcta" }, headers, d);
    expect(r).toEqual({ ok: false, reason: "locked" });
    expect(d.verifyPassword).not.toHaveBeenCalled();
    expect(d.recordLoginAttempt).not.toHaveBeenCalled();
  });

  it("entradas malformadas se rechazan sin consultar la base de datos", async () => {
    const d = deps();
    expect((await authorizeCredentials({ username: ["x"], password: 1 }, headers, d)).ok).toBe(false);
    expect(d.findOwnerCredentials).not.toHaveBeenCalled();
  });
});
