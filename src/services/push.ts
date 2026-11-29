import "server-only";
import { getIntegrationStatus, getPushEnv } from "@/config/env";
import { withOwnerTx } from "@/lib/db/owner";
import * as push from "@/data/push";
import { sendPush } from "@/lib/push/send";

export function pushPublicKey(): string | null {
  return getIntegrationStatus().push ? getPushEnv().VAPID_PUBLIC_KEY : null;
}

export const subscribe = (s: { endpoint: string; p256dh: string; auth: string; userAgent: string | null }) =>
  withOwnerTx((tx, ownerId) => push.upsertSubscription(tx, ownerId, s));

export const unsubscribe = (endpoint: string) => withOwnerTx((tx) => push.deleteSubscription(tx, endpoint));

export const countDevices = () => withOwnerTx((tx) => push.countSubscriptions(tx));

/** Envía un aviso de prueba a todos los dispositivos del propietario. */
export async function sendTest(): Promise<{ sent: number; total: number }> {
  const subs = await withOwnerTx((tx) => push.listSubscriptions(tx));
  let sent = 0;
  for (const s of subs) {
    const r = await sendPush(s, { title: "ORÉGON Intelligence", body: "Las notificaciones de este dispositivo funcionan.", url: "/ajustes", tag: "prueba" });
    if (r === "sent") sent++;
    if (r === "gone") await withOwnerTx((tx) => push.deleteSubscription(tx, s.endpoint));
  }
  return { sent, total: subs.length };
}
