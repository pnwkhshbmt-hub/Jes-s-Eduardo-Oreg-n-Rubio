import { beforeAll, describe, expect, it } from "vitest";

describe("dirección de la base de datos pegada en la configuración", () => {
  let check: typeof import("@/services/setup").checkPastedDatabaseUrl;
  beforeAll(async () => {
    ({ checkPastedDatabaseUrl: check } = await import("@/services/setup"));
  });

  const good = "postgresql://postgres.abc:Mi-Clave-Segura@aws-0-us-west-2.pooler.supabase.com:6543/postgres";

  it("acepta la dirección del Transaction pooler con contraseña", () => {
    expect(check(`  ${good}\n`)).toEqual({ ok: true, url: good });
  });

  it.each([
    ["https://supabase.com", /postgresql:\/\//],
    [good.replace("Mi-Clave-Segura", "[YOUR-PASSWORD]"), /YOUR-PASSWORD/],
    [good.replace(":Mi-Clave-Segura", ""), /contraseña/],
    [good.replace("6543", "5432"), /Transaction pooler/],
    [good.replace("postgres.abc", "postgres .abc"), /espacios/],
  ])("explica el error de %s", (url, msg) => {
    const r = check(url);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(msg);
  });
});

describe("cifrado de la configuración guardada", () => {
  let enc: typeof import("@/lib/config/secret-store");
  beforeAll(async () => {
    process.env.AUTH_SECRET = "s".repeat(48);
    enc = await import("@/lib/config/secret-store");
  });

  it("cifra con nonce aleatorio y descifra solo con la misma clave y propósito", () => {
    const a = enc.encryptValue("DATABASE_URL", "postgresql://x");
    const b = enc.encryptValue("DATABASE_URL", "postgresql://x");
    expect(a).not.toBe(b);
    expect(a).not.toContain("postgresql");
    expect(enc.decryptValue("DATABASE_URL", a)).toBe("postgresql://x");
    expect(enc.decryptValue("OTRO", a)).toBeNull();
  });

  it("detecta manipulación", () => {
    const sealed = enc.encryptValue("DATABASE_URL", "postgresql://x");
    const parts = sealed.split(".");
    parts[3] = parts[3]!.slice(0, -2) + (parts[3]!.endsWith("A") ? "BB" : "AA");
    expect(enc.decryptValue("DATABASE_URL", parts.join("."))).toBeNull();
  });
});
