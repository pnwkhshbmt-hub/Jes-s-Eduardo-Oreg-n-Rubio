import "server-only";
import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas con Zod.
 *
 * Cada integración se valida por separado y de forma perezosa: la aplicación
 * puede arrancar aunque una integración aún no esté configurada, pero
 * cualquier módulo que la necesite falla de forma explícita con un mensaje
 * claro en lugar de operar con valores vacíos o inventados.
 *
 * Ninguna de estas variables lleva el prefijo NEXT_PUBLIC_, por lo que
 * Next.js nunca las incluye en el bundle del navegador.
 */

const nonEmpty = z.string().trim().min(1);

export const coreEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  /** Zona horaria usada para calcular vencimientos y "hoy". */
  APP_TIMEZONE: nonEmpty.default("America/Mexico_City"),
});

export const authEnvSchema = z.object({
  /** Secreto de Auth.js para firmar/cifrar la sesión (≥ 32 caracteres). */
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET debe tener al menos 32 caracteres"),
  /** URL pública de la aplicación (obligatoria fuera de Vercel). */
  AUTH_URL: z.url().optional(),
});

/**
 * Conexión directa a PostgreSQL (Supabase). Toda consulta de la aplicación
 * pasa por src/lib/db/transaction.ts, que fija rol y usuario por transacción.
 */
export const databaseEnvSchema = z.object({
  /** Cadena de conexión (pooler de transacciones de Supabase, puerto 6543). */
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "Debe ser una URL postgres://"),
  /** "verify" (por defecto) valida el certificado; "disable" solo para la BD local de pruebas. */
  DATABASE_SSL: z.enum(["verify", "disable"]).default("verify"),
  /** Certificado CA de Supabase en PEM (los saltos de línea pueden ir como \n). */
  DATABASE_SSL_CA: z.string().optional(),
});

/** Supabase Storage (archivos). */
export const supabaseEnvSchema = z.object({
  SUPABASE_URL: z.url(),
  /** Clave pública del proyecto (anon / publishable). La exige la pasarela de Supabase. */
  SUPABASE_ANON_KEY: nonEmpty,
  /** Secreto JWT del proyecto, para firmar tokens que activan RLS en Storage. */
  SUPABASE_JWT_SECRET: z.string().min(32),
  SUPABASE_STORAGE_BUCKET: nonEmpty.default("academic-files"),
});

export const aiEnvSchema = z.object({
  /** Proveedor implementado. La capa es intercambiable (src/ai/types.ts). */
  AI_PROVIDER: z.enum(["anthropic"]),
  AI_API_KEY: nonEmpty,
  AI_MODEL: nonEmpty.default("claude-opus-5-5"),
  /** Profundidad de razonamiento: low | medium | high (costo vs. calidad). */
  AI_EFFORT: z.enum(["low", "medium", "high"]).default("medium"),
  /** Límite diario de llamadas al proveedor (control de costos). */
  AI_DAILY_REQUEST_LIMIT: z.coerce.number().int().positive().default(200),
  /** Máximo de tokens de salida por llamada (incluye razonamiento). */
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(1024).max(64000).default(16000),
});

/** Procesos programados (Vercel Cron envía Authorization: Bearer CRON_SECRET). */
export const cronEnvSchema = z.object({
  CRON_SECRET: z.string().min(32, "CRON_SECRET debe tener al menos 32 caracteres"),
});

export const getCronEnv = (source: Record<string, string | undefined> = process.env) =>
  parse("cron", cronEnvSchema, source);

/** Notificaciones push (Web Push / VAPID). Generar con: npx web-push generate-vapid-keys */
export const pushEnvSchema = z.object({
  VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/, "Clave pública VAPID inválida"),
  VAPID_PRIVATE_KEY: z.string().regex(/^[A-Za-z0-9_-]{40,50}$/, "Clave privada VAPID inválida"),
  /** Contacto del remitente: mailto:… o https://… (no localhost: Safari lo rechaza). */
  VAPID_SUBJECT: z.string().regex(/^(mailto:.+@.+|https:\/\/(?!localhost).+)$/, "Usa mailto:correo o una URL https pública"),
});

export const getPushEnv = (source: Record<string, string | undefined> = process.env) =>
  parse("push", pushEnvSchema, source);

/** Código de un solo uso para la configuración inicial en /configurar. */
export const setupEnvSchema = z.object({
  SETUP_TOKEN: z.string().min(24, "SETUP_TOKEN debe tener al menos 24 caracteres"),
});

export const getSetupEnv = (source: Record<string, string | undefined> = process.env) =>
  parse("setup", setupEnvSchema, source);

export type CoreEnv = z.infer<typeof coreEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;
export type DatabaseEnv = z.infer<typeof databaseEnvSchema>;
export type SupabaseEnv = z.infer<typeof supabaseEnvSchema>;
export type AiEnv = z.infer<typeof aiEnvSchema>;

export class MissingConfigurationError extends Error {
  constructor(
    public readonly integration: string,
    public readonly issues: string[],
  ) {
    super(
      `Configuración incompleta para "${integration}": ${issues.join("; ")}. ` +
        "Revisa .env.example y docs/CONFIGURACION.md.",
    );
    this.name = "MissingConfigurationError";
  }
}

type Source = Record<string, string | undefined>;

/** Convierte cadenas vacías en undefined para que se apliquen los defaults. */
function normalize(source: Source): Source {
  return Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]),
  );
}

function parse<T extends z.ZodType>(
  integration: string,
  schema: T,
  source: Source,
): z.infer<T> {
  const result = schema.safeParse(normalize(source));
  if (!result.success) {
    // Solo se reportan nombres de variables y reglas; nunca valores.
    const issues = result.error.issues.map(
      (i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`,
    );
    throw new MissingConfigurationError(integration, issues);
  }
  return result.data;
}

export const getCoreEnv = (source: Source = process.env): CoreEnv =>
  parse("core", coreEnvSchema, source);
export const getAuthEnv = (source: Source = process.env): AuthEnv =>
  parse("auth", authEnvSchema, source);
export const getDatabaseEnv = (source: Source = process.env): DatabaseEnv =>
  parse("database", databaseEnvSchema, source);
export const getSupabaseEnv = (source: Source = process.env): SupabaseEnv =>
  parse("supabase", supabaseEnvSchema, source);
export const getAiEnv = (source: Source = process.env): AiEnv =>
  parse("ai", aiEnvSchema, source);

/** Indica qué integraciones están configuradas, sin revelar valores. */
export function getIntegrationStatus(source: Source = process.env) {
  const ok = (schema: z.ZodType) => schema.safeParse(normalize(source)).success;
  return {
    auth: ok(authEnvSchema),
    database: ok(databaseEnvSchema),
    storage: ok(supabaseEnvSchema),
    push: ok(pushEnvSchema),
    ai: ok(aiEnvSchema),
  } as const;
}
