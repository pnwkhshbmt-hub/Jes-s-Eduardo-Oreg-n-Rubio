import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInSchema } from "@/validation/auth";

// Doble manual (no vi.fn): vi.fn rastrea la promesa rechazada y Vitest la
// reporta como rechazo no manejado aunque la acción sí la capture.
let signInImpl: (...args: unknown[]) => Promise<unknown> = async () => undefined;
const signInCalls: unknown[][] = [];
const signIn = Object.assign(
  (...args: unknown[]) => {
    signInCalls.push(args);
    return signInImpl(...args);
  },
  {
    mockImplementation(fn: typeof signInImpl) {
      signInImpl = fn;
    },
    mockReset() {
      signInImpl = async () => undefined;
      signInCalls.length = 0;
    },
  },
);
// La clase de error se toma del mismo contexto de módulos que usa la acción
// (Vitest puede cargar dos instancias de next-auth y romper instanceof).
vi.mock("@/auth", async () => ({
  signIn: (...args: unknown[]) => signIn(...args),
  CredentialsSigninForTests: (await import("next-auth")).CredentialsSignin,
}));
const { signInAction } = await import("@/app/(auth)/acceso/actions");
const { CredentialsSigninForTests: CredentialsSignin } = (await import("@/auth")) as unknown as {
  CredentialsSigninForTests: typeof import("next-auth").CredentialsSignin;
};

const CONFIGURED = {
  AUTH_SECRET: "a".repeat(32),
  SUPABASE_URL: "https://x.supabase.co",
  SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  SUPABASE_JWT_SECRET: "j".repeat(32),
};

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

describe("acción de acceso", () => {
  beforeEach(() => signIn.mockReset());
  afterEach(() => vi.unstubAllEnvs());

  it("devuelve errores por campo sin conceder acceso", async () => {
    const r = await signInAction({ status: "idle" }, form({ username: "", password: "" }));
    expect(r.status).toBe("invalid");
    expect(r.fieldErrors?.username).toBeDefined();
    expect(r.fieldErrors?.password).toBeDefined();
  });

  it("sin configuración informa que el acceso no está disponible y no intenta autenticar", async () => {
    for (const k of Object.keys(CONFIGURED)) vi.stubEnv(k, "");
    const r = await signInAction({ status: "idle" }, form({ username: "jesus", password: "secreta" }));
    expect(r.status).toBe("unavailable");
    expect(signInCalls).toHaveLength(0);
  });

  describe("con configuración", () => {
    beforeEach(() => {
      for (const [k, v] of Object.entries(CONFIGURED)) vi.stubEnv(k, v);
    });

    it("credenciales incorrectas → mensaje genérico", async () => {
      signIn.mockImplementation(async () => {
        throw new CredentialsSignin();
      });
      const r = await signInAction({ status: "idle" }, form({ username: "jesus", password: "mala" }));
      expect(r).toMatchObject({ status: "error", message: "Usuario o contraseña incorrectos." });
    });

    it("cuenta bloqueada → mensaje de espera", async () => {
      const err = new CredentialsSignin();
      err.code = "locked";
      signIn.mockImplementation(async () => {
        throw err;
      });
      const r = await signInAction({ status: "idle" }, form({ username: "jesus", password: "x" }));
      expect(r.message).toMatch(/Demasiados intentos/);
    });

    it("propaga la redirección de éxito de Next.js", async () => {
      const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/;307;" });
      signIn.mockImplementation(async () => {
        throw redirect;
      });
      await expect(signInAction({ status: "idle" }, form({ username: "jesus", password: "ok" }))).rejects.toBe(redirect);
      expect(signInCalls).toEqual([["credentials", { username: "jesus", password: "ok", redirectTo: "/" }]]);
    });
  });

  it("nunca devuelve la contraseña en el estado", async () => {
    const r = await signInAction({ status: "idle" }, form({ username: "jesus", password: "secreta" }));
    expect(JSON.stringify(r)).not.toContain("secreta");
  });
});
