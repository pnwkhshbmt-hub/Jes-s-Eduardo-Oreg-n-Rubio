import { describe, expect, it } from "vitest";
import { getDummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { passwordPolicy, usernameSchema } from "@/validation/password-policy";

describe("hash de contraseñas (Argon2id)", () => {
  it("genera hashes Argon2id con los parámetros OWASP y sal aleatoria", async () => {
    const a = await hashPassword("una-contraseña-larga");
    const b = await hashPassword("una-contraseña-larga");
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(a).not.toBe(b);
  });

  it("verifica la contraseña correcta y rechaza la incorrecta", async () => {
    const h = await hashPassword("correcta-123456");
    expect(await verifyPassword(h, "correcta-123456")).toBe(true);
    expect(await verifyPassword(h, "Correcta-123456")).toBe(false);
  });

  it("un hash corrupto no lanza: equivale a no coincidir", async () => {
    expect(await verifyPassword("no-es-un-hash", "x")).toBe(false);
    expect(await verifyPassword("", "x")).toBe(false);
  });

  it("el hash señuelo se calcula una sola vez", async () => {
    expect(await getDummyHash()).toBe(await getDummyHash());
  });
});

describe("política de contraseña del propietario", () => {
  const policy = passwordPolicy("jesus");
  it.each([
    ["corta", false],
    ["aaaaaaaaaaaaaaaa", false],
    ["mi-clave-jesus-2026", false],
    ["Violín-Concertino-26", true],
  ])("%s → %s", (pw, ok) => {
    expect(policy.safeParse(pw).success).toBe(ok);
  });

  it("normaliza el usuario a minúsculas y valida formato", () => {
    expect(usernameSchema.parse("  Jesus.Oregon ")).toBe("jesus.oregon");
    expect(usernameSchema.safeParse("jesús").success).toBe(false);
  });
});
