import { describe, expect, it } from "vitest";
import { signInSchema } from "@/validation/auth";
import { signInAction } from "@/app/(auth)/acceso/actions";

function form(data: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
}

describe("validación de acceso", () => {
  it("acepta un usuario válido", () => {
    expect(signInSchema.safeParse({ username: "jesus.oregon", password: "x" }).success).toBe(true);
  });

  it("rechaza usuarios con caracteres no permitidos y contraseñas vacías o enormes", () => {
    expect(signInSchema.safeParse({ username: "jesús o", password: "x" }).success).toBe(false);
    expect(signInSchema.safeParse({ username: "jesus", password: "" }).success).toBe(false);
    expect(signInSchema.safeParse({ username: "jesus", password: "a".repeat(257) }).success).toBe(false);
  });
});

describe("acción de acceso (Fase 2)", () => {
  it("devuelve errores por campo sin conceder acceso", async () => {
    const r = await signInAction({ status: "idle" }, form({ username: "", password: "" }));
    expect(r.status).toBe("invalid");
    expect(r.fieldErrors?.username).toBeDefined();
    expect(r.fieldErrors?.password).toBeDefined();
  });

  it("con datos válidos informa que el acceso no está habilitado", async () => {
    const r = await signInAction({ status: "idle" }, form({ username: "jesus", password: "secreta" }));
    expect(r.status).toBe("unavailable");
  });

  it("nunca devuelve la contraseña en el estado", async () => {
    const r = await signInAction({ status: "idle" }, form({ username: "jesus", password: "secreta" }));
    expect(JSON.stringify(r)).not.toContain("secreta");
  });
});
