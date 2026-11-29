import "server-only";
import * as webpush from "web-push";
import { getPushEnv } from "@/config/env";
import type { PushSubscriptionRow } from "@/data/push";

export interface PushPayload {
  title: string;
  body: string;
  /** Ruta interna a abrir al tocar el aviso. */
  url: string;
  tag?: string;
}

export type DeliveryResult = "sent" | "gone" | "failed";

/**
 * Envía un aviso cifrado a una suscripción. "gone" (404/410) significa que
 * el dispositivo ya no acepta avisos y la suscripción debe eliminarse.
 */
export async function sendPush(sub: PushSubscriptionRow, payload: PushPayload): Promise<DeliveryResult> {
  const env = getPushEnv();
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      {
        vapidDetails: { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
        TTL: 60 * 60 * 12,
        urgency: "normal",
        timeout: 10_000,
      },
    );
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[push] Falló el envío:", status ?? (e as Error).message);
    return "failed";
  }
}
