import "server-only";
import type { Tx } from "@/lib/db/transaction";

export interface ActivityEntry {
  id: number;
  actor: "owner" | "assistant" | "system";
  action: string;
  details: Record<string, unknown> | null;
  createdAt: Date;
}

export async function logActivity(
  tx: Tx,
  ownerId: string,
  e: { action: string; entityType: string; entityId: string | null; details?: Record<string, unknown>; actor?: ActivityEntry["actor"] },
): Promise<void> {
  await tx.query(
    "insert into activity_logs (owner_id, actor, action, entity_type, entity_id, details) values ($1, $2, $3, $4, $5, $6)",
    [ownerId, e.actor ?? "owner", e.action, e.entityType, e.entityId, e.details ? JSON.stringify(e.details) : null],
  );
}

export async function listActivityForEntity(tx: Tx, entityType: string, entityId: string): Promise<ActivityEntry[]> {
  const rows = await tx.query(
    "select id, actor, action, details, created_at from activity_logs where entity_type = $1 and entity_id = $2 order by created_at desc, id desc limit 50",
    [entityType, entityId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    actor: r.actor as ActivityEntry["actor"],
    action: r.action as string,
    details: (r.details as Record<string, unknown> | null) ?? null,
    createdAt: r.created_at as Date,
  }));
}
