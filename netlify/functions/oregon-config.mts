/**
 * Almacén de configuración cifrada (Netlify Blobs) para la aplicación.
 * Existe porque, dentro del runtime de Next.js en Netlify, las llamadas a
 * Blobs no responden; desde una función normal sí.
 *
 * - Solo guarda/entrega valores YA CIFRADOS por la aplicación (AES-256-GCM).
 * - Solo acepta peticiones firmadas con una clave derivada de AUTH_SECRET.
 * - Solo claves en lista blanca.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

const ALLOWED = new Set(["DATABASE_URL"]);

function authorized(req: Request): boolean {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${createHmac("sha256", secret).update("oregon-config-v1").digest("hex")}`);
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function oregonConfig(req: Request): Promise<Response> {
  if (!authorized(req)) return new Response("No autorizado", { status: 401 });
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (!ALLOWED.has(key)) return new Response("Clave no permitida", { status: 400 });
  const store = getStore({ name: "oregon-config", consistency: "strong" });
  if (req.method === "GET") {
    const value = await store.get(key, { type: "text" });
    return value === null ? new Response(null, { status: 404 }) : new Response(value, { headers: { "cache-control": "no-store" } });
  }
  if (req.method === "PUT") {
    const value = await req.text();
    if (!value.startsWith("v1.") || value.length > 4000) return new Response("Valor inválido", { status: 400 });
    await store.set(key, value);
    return new Response(null, { status: 204 });
  }
  return new Response("Método no permitido", { status: 405 });
}

export default oregonConfig;
export const config = { path: "/api/oregon-config", method: ["GET", "PUT"] };
