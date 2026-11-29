import "server-only";
import type { Tx } from "@/lib/db/transaction";
import type { NativeMessage } from "@/ai/types";
import type { PendingAction } from "@/ai/tools/context";

/**
 * Persistencia de RUBIO ASSISTANT (assistant_conversations / assistant_messages).
 * Tipos de fila:
 *  - user                         → mensaje del propietario (payload.native)
 *  - assistant                    → respuesta del modelo (payload.native, tokens)
 *  - tool / tool_results          → resultados de herramientas (payload.native)
 *  - tool / pending_action        → acción que espera confirmación (no va al modelo)
 * Solo se agregan filas (historial inmutable); las acciones pendientes
 * cambian de estado.
 */

export type PendingStatus = "pending" | "confirmed" | "cancelled" | "failed";

export interface PendingPayload {
  status: PendingStatus;
  action: PendingAction;
  /** Ya se informó al modelo del resultado. */
  reported: boolean;
  outcome?: string;
  createdAssignmentId?: string;
}

export interface StoredMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolName: string | null;
  payload: Record<string, unknown> | null;
  createdAt: Date;
}

export async function createConversation(tx: Tx, ownerId: string, title: string): Promise<string> {
  const r = await tx.one<{ id: string }>("insert into assistant_conversations (owner_id, title) values ($1, $2) returning id", [ownerId, title.slice(0, 120)]);
  return r!.id;
}

export async function conversationExists(tx: Tx, id: string): Promise<boolean> {
  return (await tx.one("select id from assistant_conversations where id = $1 and archived_at is null", [id])) !== null;
}

export async function latestConversationId(tx: Tx): Promise<string | null> {
  const r = await tx.one<{ id: string }>("select id from assistant_conversations where archived_at is null order by updated_at desc limit 1");
  return r?.id ?? null;
}

export async function touchConversation(tx: Tx, id: string): Promise<void> {
  await tx.query("update assistant_conversations set updated_at = now() where id = $1", [id]);
}

export async function archiveConversation(tx: Tx, id: string): Promise<boolean> {
  return (await tx.query("update assistant_conversations set archived_at = now() where id = $1 and archived_at is null returning id", [id])).length === 1;
}

export async function insertMessage(
  tx: Tx,
  ownerId: string,
  conversationId: string,
  m: { role: StoredMessage["role"]; content?: string; toolName?: string; payload?: unknown; inputTokens?: number; outputTokens?: number },
): Promise<string> {
  const r = await tx.one<{ id: string }>(
    `insert into assistant_messages (owner_id, conversation_id, role, content, tool_name, tool_payload, input_tokens, output_tokens)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    [ownerId, conversationId, m.role, (m.content ?? "").slice(0, 50000), m.toolName ?? null, m.payload === undefined ? null : JSON.stringify(m.payload), m.inputTokens ?? null, m.outputTokens ?? null],
  );
  return r!.id;
}

export async function listMessages(tx: Tx, conversationId: string): Promise<StoredMessage[]> {
  const rows = await tx.query(
    "select id, role, content, tool_name, tool_payload, created_at from assistant_messages where conversation_id = $1 order by created_at, id",
    [conversationId],
  );
  return rows.map((r) => ({
    id: r.id as string,
    role: r.role as StoredMessage["role"],
    content: r.content as string,
    toolName: (r.tool_name as string | null) ?? null,
    payload: (r.tool_payload as Record<string, unknown> | null) ?? null,
    createdAt: r.created_at as Date,
  }));
}

/** Historial nativo para el proveedor, en orden y sin modificar. */
export function nativeHistory(messages: StoredMessage[]): NativeMessage[] {
  return messages
    .filter((m) => m.role !== "tool" || m.toolName === "tool_results")
    .map((m) => m.payload?.native)
    .filter((n): n is NativeMessage => n !== undefined && n !== null);
}

export async function getPending(tx: Tx, id: string): Promise<{ id: string; conversationId: string; payload: PendingPayload } | null> {
  const r = await tx.one("select id, conversation_id, tool_payload from assistant_messages where id = $1 and tool_name = 'pending_action' for update", [id]);
  return r ? { id: r.id as string, conversationId: r.conversation_id as string, payload: r.tool_payload as PendingPayload } : null;
}

export async function updatePending(tx: Tx, id: string, payload: PendingPayload): Promise<void> {
  await tx.query("update assistant_messages set tool_payload = $2 where id = $1 and tool_name = 'pending_action'", [id, JSON.stringify(payload)]);
}

/** Llamadas al proveedor desde `since` (una fila assistant = una llamada). */
export async function countProviderCallsSince(tx: Tx, since: Date): Promise<number> {
  const r = await tx.one<{ n: number }>("select count(*)::int as n from assistant_messages where role = 'assistant' and created_at >= $1", [since]);
  return r?.n ?? 0;
}

export async function getAutoRegister(tx: Tx): Promise<boolean> {
  const r = await tx.one<{ v: boolean }>("select assistant_auto_register as v from user_preferences limit 1");
  return r?.v ?? false;
}

export async function setAutoRegister(tx: Tx, value: boolean): Promise<void> {
  await tx.query("update user_preferences set assistant_auto_register = $1", [value]);
}
