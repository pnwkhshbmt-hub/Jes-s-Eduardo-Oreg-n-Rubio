import { describe, expect, it } from "vitest";
import {
  MissingConfigurationError,
  getAiEnv,
  getAuthEnv,
  getCoreEnv,
  getDatabaseEnv,
  getIntegrationStatus,
  getSupabaseEnv,
} from "@/config/env";

const secret32 = "x".repeat(32);

describe("configuración de entorno", () => {
  it("aplica valores por defecto del núcleo", () => {
    const env = getCoreEnv({});
    expect(env.APP_TIMEZONE).toBe("America/Mexico_City");
    expect(env.NODE_ENV).toBe("development");
  });

  it("trata cadenas vacías como ausentes", () => {
    expect(getCoreEnv({ APP_TIMEZONE: "" }).APP_TIMEZONE).toBe("America/Mexico_City");
  });

  it("rechaza un AUTH_SECRET corto", () => {
    expect(() => getAuthEnv({ AUTH_SECRET: "corto" })).toThrow(MissingConfigurationError);
  });

  it("acepta configuración de auth válida", () => {
    expect(getAuthEnv({ AUTH_SECRET: secret32 }).AUTH_SECRET).toBe(secret32);
  });

  it("exige URL válida para Supabase Storage", () => {
    expect(() => getSupabaseEnv({ SUPABASE_URL: "no-es-url", SUPABASE_ANON_KEY: "k" })).toThrow(
      MissingConfigurationError,
    );
    const env = getSupabaseEnv({
      SUPABASE_URL: "https://abc.supabase.co",
      SUPABASE_ANON_KEY: "anon",
      SUPABASE_JWT_SECRET: secret32,
    });
    expect(env.SUPABASE_STORAGE_BUCKET).toBe("academic-files");
  });

  it("exige una URL postgres:// y verifica TLS por defecto", () => {
    expect(() => getDatabaseEnv({ DATABASE_URL: "https://x" })).toThrow(MissingConfigurationError);
    const env = getDatabaseEnv({ DATABASE_URL: "postgresql://u:p@host:6543/postgres" });
    expect(env.DATABASE_SSL).toBe("verify");
  });

  it("valida proveedor de IA y convierte límites numéricos", () => {
    expect(() => getAiEnv({ AI_PROVIDER: "otro", AI_API_KEY: "k" })).toThrow();
    expect(getAiEnv({ AI_PROVIDER: "anthropic", AI_API_KEY: "k" })).toMatchObject({ AI_MODEL: "claude-opus-5-5", AI_EFFORT: "medium" });
    const env = getAiEnv({
      AI_PROVIDER: "anthropic",
      AI_API_KEY: "k",
      AI_MODEL: "m",
      AI_DAILY_REQUEST_LIMIT: "50",
    });
    expect(env.AI_DAILY_REQUEST_LIMIT).toBe(50);
  });

  it("los errores nunca incluyen los valores de las variables", () => {
    try {
      getAuthEnv({ AUTH_SECRET: "valor-secreto" });
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain("valor-secreto");
      expect((e as Error).message).toContain("AUTH_SECRET");
    }
  });

  it("reporta el estado de integraciones sin valores", () => {
    expect(getIntegrationStatus({})).toEqual({ auth: false, database: false, storage: false, push: false, ai: false });
    expect(getIntegrationStatus({ AUTH_SECRET: secret32 }).auth).toBe(true);
  });
});
