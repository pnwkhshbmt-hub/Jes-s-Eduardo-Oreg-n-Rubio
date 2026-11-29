import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { TEST_DATABASE_URL, createTestDatabase } from "./harness";

const HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaA";
const P256 = "B".repeat(87);
const AUTH = "A".repeat(22);

describe.skipIf(!TEST_DATABASE_URL)("push: suscripciones y entrega de avisos (BD real)", () => {
  let admin: Client;
  let drop: () => Promise<void>;
  let owner: string;
  let intruder: string;
  let tx: typeof import("@/lib/db/transaction");
  let push: typeof import("@/data/push");
  let core: typeof import("@/services/push-core");

  beforeAll(async () => {
    const db = await createTestDatabase();
    admin = db.client;
    drop = db.drop;
    await admin.query("set role service_role");
    owner = (await admin.query("select public.admin_create_owner('jesus', 'Jesús', $1) as id", [HASH])).rows[0].id;
    await admin.query("reset role");
    intruder = (await admin.query("insert into profiles (username, display_name) values ('otro', 'Otro') returning id")).rows[0].id;
    const s = (await admin.query("insert into subjects (owner_id, slug, name) values ($1, 'm', 'M') returning id", [owner])).rows[0].id;
    const a = (await admin.query("insert into assignments (owner_id, subject_id, title) values ($1, $2, 'A') returning id", [owner, s])).rows[0].id;
    const done = (await admin.query("insert into assignments (owner_id, subject_id, title, status, completed_at) values ($1, $2, 'B', 'completed', now()) returning id", [owner, s])).rows[0].id;
    const ins = (key: string, assignment: string | null, when: string) =>
      admin.query("insert into notifications (owner_id, kind, assignment_id, title, scheduled_for, dedupe_key) values ($1, 'due_reminder', $2, $3, now() + $4::interval, $3)", [owner, assignment, key, when]);
    await ins("vigente", a, "-1 hour");
    await ins("de-completada", done, "-1 hour");
    await ins("futura", a, "2 hours");
    await ins("vieja", a, "-3 days");

    const u = new URL(db.url);
    u.username = "supabase_like_postgres";
    process.env.DATABASE_URL = u.toString();
    process.env.DATABASE_SSL = "disable";
    tx = await import("@/lib/db/transaction");
    push = await import("@/data/push");
    core = await import("@/services/push-core");
  }, 30_000);

  afterAll(async () => {
    const { getPool } = await import("@/lib/db/pool");
    await (await getPool()).end();
    await drop?.();
  });

  const runOwner = <T,>(fn: (t: import("@/lib/db/transaction").Tx) => Promise<T>) => tx.runAsOwner(owner, fn);

  it("registra suscripciones por dispositivo sin duplicar y solo con HTTPS y claves válidas", async () => {
    const s = { endpoint: "https://web.push.apple.com/abc", p256dh: P256, auth: AUTH, userAgent: "iPhone" };
    await runOwner((t) => push.upsertSubscription(t, owner, s));
    await runOwner((t) => push.upsertSubscription(t, owner, s));
    await runOwner((t) => push.upsertSubscription(t, owner, { ...s, endpoint: "https://fcm.googleapis.com/x" }));
    expect(await runOwner((t) => push.countSubscriptions(t))).toBe(2);
    await expect(admin.query("insert into push_subscriptions (owner_id, endpoint, p256dh, auth) values ($1, 'http://inseguro', $2, $3)", [owner, P256, AUTH])).rejects.toThrow(/push_endpoint_https/);
  });

  it("otro propietario no ve ni borra las suscripciones", async () => {
    expect(await tx.runAsOwner(intruder, (t) => push.countSubscriptions(t))).toBe(0);
    expect(await tx.runAsOwner(intruder, (t) => push.deleteSubscription(t, "https://web.push.apple.com/abc"))).toBe(0);
  });

  it("entrega solo avisos vigentes, una vez, y elimina dispositivos caducados", async () => {
    const calls: string[] = [];
    const fakeSend = async (s: { endpoint: string }, p: { title: string }) => {
      calls.push(`${new URL(s.endpoint).hostname}:${p.title}`);
      return s.endpoint.includes("fcm") ? ("gone" as const) : ("sent" as const);
    };
    const r = await core.deliverPendingPush(runOwner, new Date(), fakeSend);
    expect(r).toEqual({ sent: 1, removed: 1 });
    expect(calls).toEqual(["web.push.apple.com:vigente", "fcm.googleapis.com:vigente"]);
    expect(await runOwner((t) => push.countSubscriptions(t))).toBe(1);
    const again = await core.deliverPendingPush(runOwner, new Date(), fakeSend);
    expect(again).toEqual({ sent: 0, removed: 0 });
    expect((await admin.query("select sent_at is not null as sent from notifications where dedupe_key = 'vigente'")).rows[0].sent).toBe(true);
  });
});
