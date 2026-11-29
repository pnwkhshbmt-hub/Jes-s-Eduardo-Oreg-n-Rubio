import "server-only";
import type { Tx } from "@/lib/db/transaction";
import * as push from "@/data/push";
import { markSent } from "@/data/notifications";
import { sendPush, type PushPayload } from "@/lib/push/send";

/** Entrega por push los avisos pendientes de un propietario. */
export async function deliverPendingPush(
  runTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  now: Date,
  send: typeof sendPush = sendPush,
): Promise<{ sent: number; removed: number }> {
  const { subs, notices } = await runTx(async (tx) => ({ subs: await push.listSubscriptions(tx), notices: await push.pendingPushNotices(tx, now) }));
  if (subs.length === 0 || notices.length === 0) return { sent: 0, removed: 0 };
  let sent = 0;
  const gone = new Set<string>();
  const delivered: string[] = [];
  for (const n of notices) {
    const payload: PushPayload = { title: n.title, body: n.body ?? "", url: n.assignment_id ? `/pendientes/${n.assignment_id}` : "/", tag: n.id };
    let any = false;
    for (const s of subs) {
      if (gone.has(s.endpoint)) continue;
      const r = await send(s, payload);
      if (r === "gone") gone.add(s.endpoint);
      if (r === "sent") any = true;
      await runTx((tx) => push.recordDelivery(tx, s.id, r === "sent"));
    }
    if (any) {
      delivered.push(n.id);
      sent++;
    }
  }
  await runTx(async (tx) => {
    await markSent(tx, delivered);
    for (const e of gone) await push.deleteSubscription(tx, e);
  });
  return { sent, removed: gone.size };
}
