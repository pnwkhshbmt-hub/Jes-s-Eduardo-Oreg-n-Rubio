import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { getStore } from "@netlify/blobs";
import { getAuthEnv } from "@/config/env";

/**
 * Configuración sensible guardada desde la aplicación (sin entrar al panel
 * del hosting), CIFRADA con AES-256-GCM. La clave se deriva de AUTH_SECRET,
 * que nunca sale del servidor.
 *
 * Almacén: Netlify Blobs (privado, solo accesible por el código del sitio).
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

function blobStore(): Store | null {
  try {
    const s = getStore({ name: "oregon-config", consistency: "strong" });
    return {
      get: (k) => s.get(k, { type: "text" }),
      set: async (k, v) => {
        await s.set(k, v);
      },
    };
  } catch {
    return null; // fuera de Netlify no hay almacén
  }
}

function store(): Store | null {
  return process.env.OREGON_CONFIG_FILE ? fileStore(process.env.OREGON_CONFIG_FILE) : blobStore();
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

export async function getSecret(name: string): Promise<string | null> {
  const cached = cache.get(name);
  if (cached) return cached;
  const s = store();
  if (!s) return null;
  let value: string | null = null;
  try {
    const sealed = await s.get(name);
    value = sealed ? decryptValue(name, sealed) : null;
  } catch (e) {
    console.error("[config] No se pudo leer la configuración guardada:", (e as Error).message);
    return null;
  }
  // Solo se recuerda un valor existente: "aún no configurado" se vuelve a consultar.
  if (value !== null) cache.set(name, value);
  return value;
}

export async function setSecret(name: string, value: string): Promise<void> {
  const s = store();
  if (!s) throw new Error("No hay almacén de configuración disponible.");
  await s.set(name, encryptValue(name, value));
  cache.set(name, value);
}
