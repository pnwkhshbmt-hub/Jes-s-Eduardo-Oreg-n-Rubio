import "server-only";
import { runAsAuthService, runAsOwner } from "@/lib/db/transaction";
import { getCoreEnv, getIntegrationStatus } from "@/config/env";
import { syncReminders } from "./insights-core";
import { deliverPendingPush } from "./push-core";

/**
 * Proceso programado: genera recordatorios para cada propietario. Lista los
 * perfiles como service_role (solo ids) y trabaja cada uno bajo RLS.
 */
export async function runRemindersJob(now = new Date()): Promise<{ owners: number; created: number; pushed: number }> {
  const owners = await runAsAuthService((tx) => tx.query<{ id: string }>("select id from public.profiles"));
  const pushEnabled = getIntegrationStatus().push;
  let created = 0;
  let pushed = 0;
  for (const { id } of owners) {
    created += await runAsOwner(id, (tx) => syncReminders(tx, id, now, getCoreEnv().APP_TIMEZONE));
    if (pushEnabled) pushed += (await deliverPendingPush((fn) => runAsOwner(id, fn), now)).sent;
  }
  return { owners: owners.length, created, pushed };
}
