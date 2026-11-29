import { createECDH, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as webpush from "web-push";

/**
 * Envío real con la biblioteca web-push (claves VAPID reales y cifrado
 * aes128gcm) contra un servidor HTTPS local que hace de servicio de push.
 * El certificado autofirmado se acepta SOLO en este proceso de prueba.
 */
describe("envío de notificaciones push", () => {
  let server: Server;
  let port: number;
  const received: { headers: IncomingHttpHeaders; bytes: number; path: string }[] = [];
  let sendPush: typeof import("@/lib/push/send").sendPush;

  const client = createECDH("prime256v1");
  client.generateKeys();
  const sub = (path: string) => ({
    id: "s",
    endpoint: `https://127.0.0.1:${port}${path}`,
    p256dh: client.getPublicKey().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  });

  beforeAll(async () => {
    const keys = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    process.env.VAPID_SUBJECT = "mailto:pruebas@example.com";
    const dir = mkdtempSync(join(tmpdir(), "push-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem")], { stdio: "ignore" });
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    server = createServer({ key: readFileSync(join(dir, "k.pem")), cert: readFileSync(join(dir, "c.pem")) }, (req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        received.push({ headers: req.headers, bytes: Buffer.concat(chunks).length, path: req.url ?? "" });
        res.writeHead(req.url === "/caducada" ? 410 : req.url === "/error" ? 500 : 201).end();
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as { port: number }).port;
    ({ sendPush } = await import("@/lib/push/send"));
  });

  afterAll(() => {
    delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    return new Promise<void>((r) => server.close(() => r()));
  });

  const payload = { title: "Ensayo — entrega vie 4 de dic", body: "Filosofía", url: "/pendientes/x" };

  it("envía un mensaje cifrado y firmado con VAPID", async () => {
    expect(await sendPush(sub("/ok"), payload)).toBe("sent");
    const r = received.at(-1)!;
    expect(r.headers["content-encoding"]).toBe("aes128gcm");
    expect(String(r.headers.authorization)).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    expect(r.headers.ttl).toBe("43200");
    expect(r.bytes).toBeGreaterThan(JSON.stringify(payload).length); // cifrado, no texto plano
  });

  it("410 → la suscripción caducó; 5xx → fallo reintentable", async () => {
    expect(await sendPush(sub("/caducada"), payload)).toBe("gone");
    expect(await sendPush(sub("/error"), payload)).toBe("failed");
  });
});
