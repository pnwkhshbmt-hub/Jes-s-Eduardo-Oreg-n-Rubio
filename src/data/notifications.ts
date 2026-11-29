import "server-only";
import type { Tx } from "@/lib/db/transaction";
import type { ReminderDraft } from "@/domain/reminders";

export interface Notice {
  id: string;
  kind: ReminderDraft["kind"];
  assignmentId: string | null;
  title: string;
  body: string | null;
  scheduledFor: Date;
}

/** Inserta sin duplicar (clave de deduplicación única por propietario). */
export async function insertReminders(tx: Tx, ownerId: string, drafts: ReminderDraft[]): Promise<number> {
  let created = 0;
  for (const d of drafts) {
    const r = await tx.query(
      `insert into notifications (owner_id, kind, assignment_id, title, body, scheduled_for, dedupe_key)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (owner_id, dedupe_key) do nothing returning id`,
      [ownerId, d.kind, d.assignmentId, d.title, d.body, d.scheduledFor, d.dedupeKey],
    );
    created += r.length;
  }
  return created;
}

/**
 * Avisos visibles: ya programados, no leídos, y aún relevantes (se ocultan los
 * de actividades que después se completaron).
 */
export async function listVisible(tx: Tx, now: Date, limit = 20): Promise<Notice[]> {
  const rows = await tx.query(
    `select n.id, n.kind, n.assignment_id, n.title, n.body, n.scheduled_for
     from notifications n left join assignments a on a.id = n.assignment_id
     where n.read_at is null and n.scheduled_for <= $1
       and (n.assignment_id is null or a.status <> 'completed')
     order by n.scheduled_for desc limit $2`,
    [now, limit],
  );
  return rows.map((r) => ({
    id: r.id as string,
    kind: r.kind as Notice["kind"],
    assignmentId: (r.assignment_id as string | null) ?? null,
    title: r.title as string,
    body: (r.body as string | null) ?? null,
    scheduledFor: r.scheduled_for as Date,
  }));
}

export async function markRead(tx: Tx, id: string | "all"): Promise<number> {
  const r =
    id === "all"
      ? await tx.query("update notifications set read_at = now() where read_at is null returning id")
      : await tx.query("update notifications set read_at = now() where id = $1 and read_at is null returning id", [id]);
  return r.length;
}

/** Marca como enviados (canal push, Fase 7). */
export async function markSent(tx: Tx, ids: string[]): Promise<void> {
  if (ids.length) await tx.query("update notifications set sent_at = now() where id = any($1::uuid[])", [ids]);
}
