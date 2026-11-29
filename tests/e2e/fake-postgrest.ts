import { createServer, type Server } from "node:http";
import { jwtVerify } from "jose";
import type { Client } from "pg";

/**
 * Sustituto MÍNIMO de PostgREST para pruebas de extremo a extremo.
 *
 * Solo atiende POST /rest/v1/rpc/<función> y ejecuta la función REAL de la
 * base de datos local con el rol que corresponde al token:
 *   · Authorization = clave service_role  → rol service_role
 *   · Authorization = JWT HS256 válido     → rol authenticated + claims
 *   · cualquier otra cosa                  → 401
 * Exige el encabezado apikey como la pasarela de Supabase. No es PostgREST
 * real: valida nuestro cableado (supabase-js → RPC → SQL → permisos).
 */
export async function startFakePostgrest(opts: {
  db: Client;
  port: number;
  anonKey: string;
  serviceKey: string;
  jwtSecret: string;
}): Promise<Server> {
  const { db } = opts;

  const server = createServer(async (req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    try {
      const match = req.url?.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
      if (req.method !== "POST" || !match) return send(404, { message: "no soportado" });

      const apikey = req.headers.apikey;
      if (apikey !== opts.anonKey && apikey !== opts.serviceKey) return send(401, { message: "apikey inválida" });

      const bearer = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
      let role: "service_role" | "authenticated";
      let claims: Record<string, unknown> = {};
      if (bearer === opts.serviceKey) {
        role = "service_role";
      } else {
        try {
          const { payload } = await jwtVerify(bearer, new TextEncoder().encode(opts.jwtSecret), {
            audience: "authenticated",
          });
          if (payload.role !== "authenticated") throw new Error("rol");
          role = "authenticated";
          claims = payload;
        } catch {
          return send(401, { message: "JWT inválido" });
        }
      }

      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const args = JSON.parse(Buffer.concat(chunks).toString() || "{}") as Record<string, unknown>;
      const fn = match[1]!;
      const names = Object.keys(args);
      if (!names.every((n) => /^p_[a-z_]+$/.test(n))) return send(400, { message: "argumento inválido" });

      const meta = await db.query("select proretset from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [fn]);
      if (!meta.rowCount) return send(404, { message: "función inexistente" });

      const params = names.map((n, i) => `${n} => $${i + 1}`).join(", ");
      // text[] → arreglo nativo de pg; objetos y arreglos de objetos → jsonb.
      const values = names.map((n) => {
        const v = args[n];
        const isTextArray = Array.isArray(v) && v.every((x) => typeof x === "string");
        return typeof v === "object" && v !== null && !isTextArray ? JSON.stringify(v) : v;
      });

      await db.query("begin");
      try {
        await db.query(`set local role ${role}`);
        await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ ...claims, role })]);
        const r = await db.query(`select * from public.${fn}(${params})`, values);
        await db.query("commit");
        if (meta.rows[0].proretset) return send(200, r.rows);
        const row = r.rows[0] ?? {};
        return send(200, row[fn] ?? Object.values(row)[0] ?? null);
      } catch (e) {
        await db.query("rollback");
        const err = e as { message: string; code?: string };
        return send(err.code === "42501" ? 403 : 400, { message: err.message, code: err.code });
      }
    } catch (e) {
      return send(500, { message: (e as Error).message });
    }
  });

  await new Promise<void>((resolve) => server.listen(opts.port, "127.0.0.1", resolve));
  return server;
}
