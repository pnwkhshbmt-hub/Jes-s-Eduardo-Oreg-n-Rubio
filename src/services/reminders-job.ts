import "server-only";
import { getCoreEnv } from "@/config/env";
import { runAsAuthService, runAsOwner } from "@/lib/db/transaction";
import { syncReminders } from "./insights-core";

/**
 * Proceso programado: genera recordatorios para cada propietario. Lista los
 * perfiles como service_role (solo ids) y trabaja cada uno bajo RLS.
 */
export async function runRemindersJob(now = new Date()): Promise<{ owners: number; created: number }> {
  const owners = await runAsAuthService((tx) => tx.query<{ id: string }>("select id from public.profiles"));
  let created = 0;
  for (const { id } of owners) {
    created += await runAsOwner(id, (tx) => syncReminders(tx, id, now, getCoreEnv().APP_TIMEZONE));
  }
  return { owners: owners.length, created };
}
