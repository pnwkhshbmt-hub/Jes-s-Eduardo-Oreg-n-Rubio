import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { getAuthEnv } from "@/config/env";

/**
 * Configuración sensible guardada desde la aplicación (sin entrar al panel
 * del hosting), CIFRADA con AES-256-GCM. La clave se deriva de AUTH_SECRET,
 * que nunca sale del servidor.
 *
 * Almacén: Netlify Blobs vía la función propia /api/oregon-config.
 * En pruebas o local: un archivo indicado por OREGON_CONFIG_FILE.
 */
interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

function fileStore(path: string): Store {
  const read = async () => {
    try {
      return JSON.parse(await readFile(path, "utf8")) as Record<string, string>;
    } catch {
      return {};
    }
  };
  return {
    get: async (k) => (await read())[k] ?? null,
    set: async (k, v) => writeFile(path, JSON.stringify({ ...(await read()), [k]: v }), { mode: 0o600 }),
  };
}

/**
 * En Netlify: la función netlify/functions/oregon-config.mts guarda el valor
 * (ya cifrado) en Netlify Blobs. Las llamadas a Blobs desde el runtime de
 * Next.js no respondían, por eso se usa esa función propia.
 */
function netlifyStore(): Store | null {
  const base = process.env.AUTH_URL ?? process.env.URL;
  const secret = process.env.AUTH_SECRET;
  if (!(process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY) || !base || !secret) return null;
  const auth = `Bearer ${createHmac("sha256", secret).update("oregon-config-v1").digest("hex")}`;
  const rawFetch = (globalThis as { _nextOriginalFetch?: typeof fetch })._nextOriginalFetch ?? fetch;
  const url = (k: string) => `${base.replace(/\/$/, "")}/api/oregon-config?key=${encodeURIComponent(k)}`;
  return {
    async get(k) {
      const r = await rawFetch(url(k), { headers: { authorization: auth }, cache: "no-store" });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`almacén respondió ${r.status}`);
      return r.text();
    },
    async set(k, v) {
      const r = await rawFetch(url(k), { method: "PUT", headers: { authorization: auth }, body: v, cache: "no-store" });
      if (!r.ok) throw new Error(`almacén respondió ${r.status}`);
    },
  };
}

function store(): Store | null {
  return process.env.OREGON_CONFIG_FILE ? fileStore(process.env.OREGON_CONFIG_FILE) : netlifyStore();
}

export function canStoreSecrets(): boolean {
  try {
    getAuthEnv();
  } catch {
    return false;
  }
  return store() !== null;
}

function key(purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", getAuthEnv().AUTH_SECRET, "oregon-config", purpose, 32));
}

export function encryptValue(purpose: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptValue(purpose: string, sealed: string): string | null {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key(purpose), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null; // manipulado o cifrado con otra clave
  }
}

const cache = new Map<string, string>();
/** Último error del almacén (para diagnóstico en la configuración inicial). */
export let lastStoreError: string | null = null;

/** Ninguna lectura del almacén puede bloquear la aplicación. */
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what}: sin respuesta en ${ms / 1000} s`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export async function getSecret(name: string): Promise<string | null> {
  const cached = cache.get(name);
  if (cached) return cached;
  const s = store();
  if (!s) return null;
  let value: string | null = null;
  try {
    const sealed = await withTimeout(s.get(name), 4000, "Lectura del almacén");
    lastStoreError = null;
    value = sealed ? decryptValue(name, sealed) : null;
  } catch (e) {
    lastStoreError = (e as Error).message;
    console.error("[config] No se pudo leer la configuración guardada:", lastStoreError);
    return null;
  }
  // Solo se recuerda un valor existente: "aún no configurado" se vuelve a consultar.
  if (value !== null) cache.set(name, value);
  return value;
}

export async function setSecret(name: string, value: string): Promise<void> {
  const s = store();
  if (!s) throw new Error("No hay almacén de configuración disponible.");
  await withTimeout(s.set(name, encryptValue(name, value)), 8000, "Escritura en el almacén");
  cache.set(name, value);
}
