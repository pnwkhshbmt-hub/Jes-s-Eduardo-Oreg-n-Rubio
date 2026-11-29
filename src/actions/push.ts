"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getIntegrationStatus } from "@/config/env";
import * as service from "@/services/push";

const b64url = (min: number, max: number) => z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${min},${max}}$`));

/** Solo servicios de push conocidos (Apple, Google, Mozilla, Microsoft) y con HTTPS. */
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

const subscriptionSchema = z.object({
  endpoint: z
    .url()
    .max(1000)
    .refine((u) => {
      const url = new URL(u);
      return url.protocol === "https:" && PUSH_HOSTS.test(url.hostname);
    }, "Servicio de notificaciones no reconocido."),
  keys: z.object({ p256dh: b64url(80, 100), auth: b64url(16, 32) }),
});

export type PushResult = { ok: true; message: string } | { ok: false; error: string };

export async function subscribePushAction(raw: unknown, userAgent: string): Promise<PushResult> {
  if (!getIntegrationStatus().push) return { ok: false, error: "Las notificaciones push no están configuradas en el servidor." };
  const parsed = subscriptionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Suscripción inválida." };
  await service.subscribe({ endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, userAgent: userAgent.slice(0, 300) || null });
  revalidatePath("/ajustes");
  return { ok: true, message: "Notificaciones activadas en este dispositivo." };
}

export async function unsubscribePushAction(endpoint: string): Promise<PushResult> {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return { ok: false, error: "Dato inválido." };
  await service.unsubscribe(endpoint);
  revalidatePath("/ajustes");
  return { ok: true, message: "Notificaciones desactivadas en este dispositivo." };
}

export async function testPushAction(): Promise<PushResult> {
  if (!getIntegrationStatus().push) return { ok: false, error: "Las notificaciones push no están configuradas." };
  const r = await service.sendTest();
  if (r.total === 0) return { ok: false, error: "No hay dispositivos con notificaciones activadas." };
  return r.sent > 0 ? { ok: true, message: `Aviso de prueba enviado a ${r.sent} dispositivo(s).` } : { ok: false, error: "No se pudo entregar el aviso de prueba." };
}
