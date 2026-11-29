import "server-only";
import type { Tx } from "@/lib/db/transaction";

export interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Alta o actualización por endpoint (un dispositivo = un endpoint). */
export async function upsertSubscription(tx: Tx, ownerId: string, s: { endpoint: string; p256dh: string; auth: string; userAgent: string | null }): Promise<void> {
  await tx.query(
    `insert into push_subscriptions (owner_id, endpoint, p256dh, auth, user_agent)
     values ($1, $2, $3, $4, $5)
     on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
       user_agent = excluded.user_agent, failure_count = 0
     where push_subscriptions.owner_id = excluded.owner_id`,
    [ownerId, s.endpoint, s.p256dh, s.auth, s.userAgent],
  );
}

export async function deleteSubscription(tx: Tx, endpoint: string): Promise<number> {
  return (await tx.query("delete from push_subscriptions where endpoint = $1 returning id", [endpoint])).length;
}

export async function listSubscriptions(tx: Tx): Promise<PushSubscriptionRow[]> {
  return tx.query<PushSubscriptionRow>("select id, endpoint, p256dh, auth from push_subscriptions order by created_at");
}

export async function countSubscriptions(tx: Tx): Promise<number> {
  return (await tx.one<{ n: number }>("select count(*)::int as n from push_subscriptions"))?.n ?? 0;
}

export async function recordDelivery(tx: Tx, id: string, ok: boolean): Promise<void> {
  await tx.query(
    ok
      ? "update push_subscriptions set last_success_at = now(), failure_count = 0 where id = $1"
      : "update push_subscriptions set failure_count = failure_count + 1 where id = $1",
    [id],
  );
}

/** Avisos listos para enviar por push: programados, sin enviar, sin leer, recientes y relevantes. */
export async function pendingPushNotices(tx: Tx, now: Date, limit = 10) {
  return tx.query<{ id: string; title: string; body: string | null; assignment_id: string | null; kind: string }>(
    `select n.id, n.title, n.body, n.assignment_id, n.kind
     from notifications n left join assignments a on a.id = n.assignment_id
     where n.sent_at is null and n.read_at is null and n.scheduled_for <= $1
       and n.scheduled_for >= $1::timestamptz - interval '24 hours'
       and (n.assignment_id is null or a.status <> 'completed')
     order by n.scheduled_for limit $2`,
    [now, limit],
  );
}
