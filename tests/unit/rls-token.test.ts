import { describe, expect, it } from "vitest";
import { jwtVerify } from "jose";
import { RLS_TOKEN_TTL_SECONDS, signRlsToken } from "@/lib/supabase/rls-token";

const secret = "s".repeat(40);
const owner = "11111111-1111-1111-1111-111111111111";

describe("token RLS para Supabase", () => {
  it("lleva rol authenticated, sub del propietario y caduca en 5 minutos", async () => {
    const token = await signRlsToken(owner, secret);
    const { payload, protectedHeader } = await jwtVerify(token, new TextEncoder().encode(secret), {
      audience: "authenticated",
    });
    expect(protectedHeader.alg).toBe("HS256");
    expect(payload).toMatchObject({ sub: owner, role: "authenticated", aud: "authenticated" });
    expect(payload.exp! - payload.iat!).toBe(RLS_TOKEN_TTL_SECONDS);
  });

  it("no es válido con otro secreto", async () => {
    const token = await signRlsToken(owner, secret);
    await expect(jwtVerify(token, new TextEncoder().encode("o".repeat(40)))).rejects.toThrow();
  });

  it("caduca", async () => {
    const token = await signRlsToken(owner, secret, new Date(Date.now() - 10 * 60_000));
    await expect(jwtVerify(token, new TextEncoder().encode(secret))).rejects.toThrow(/exp/);
  });
});
