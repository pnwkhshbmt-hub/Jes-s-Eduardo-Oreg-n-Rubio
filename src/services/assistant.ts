import "server-only";
import { getAiEnv, getCoreEnv, getIntegrationStatus } from "@/config/env";
import { runAssistantTurn, type TurnResult } from "@/ai/agent";
import { createAnthropicProvider } from "@/ai/providers/anthropic";
import type { UserAttachment } from "@/ai/types";
import type { PendingAction } from "@/ai/tools/context";
import { requireOwner } from "@/lib/auth/session";
import { withOwnerTx } from "@/lib/db/owner";
import { runAsOwner } from "@/lib/db/transaction";
import { removeObjects } from "@/lib/storage/attachments";
import * as store from "@/data/assistant";
import { applyPendingAction, cancelPendingAction, markPendingFailed } from "@/ai/pending";

export function assistantConfigured(): boolean {
  return getIntegrationStatus().ai;
}

export async function sendMessage(input: { conversationId?: string; text: string; attachments: UserAttachment[] }): Promise<TurnResult> {
  if (!assistantConfigured()) return { ok: false, error: "RUBIO ASSISTANT no está configurado (falta la clave del servicio de IA)." };
  const { ownerId } = await requireOwner();
  const env = getAiEnv();
  return runAssistantTurn(
    {
      ownerId,
      provider: createAnthropicProvider(env),
      runTx: (fn) => runAsOwner(ownerId, fn),
      now: () => new Date(),
      timeZone: getCoreEnv().APP_TIMEZONE,
      dailyLimit: env.AI_DAILY_REQUEST_LIMIT,
    },
    input,
  );
}

const TOOL_LABEL: Record<string, string> = {
  consultar_actividades: "Consultó tus actividades",
  ver_actividad: "Revisó una actividad",
  registrar_actividad: "Preparó un registro",
  cambiar_estado: "Actualizó un estado",
  eliminar_actividad: "Preparó una eliminación",
  registrar_calificacion: "Preparó una calificación",
  consultar_rendimiento: "Consultó tu rendimiento",
  consultar_materias: "Consultó tus materias",
  detectar_riesgos: "Revisó riesgos",
  proponer_plan: "Preparó un plan",
  reporte_semanal: "Preparó el reporte semanal",
};

export type ChatItem =
  | { id: string; kind: "user"; text: string; attachments: number }
  | { id: string; kind: "assistant"; text: string; activity: string[] }
  | { id: string; kind: "pending"; type: PendingAction["type"]; summary: string; status: store.PendingStatus; outcome?: string; assignmentId?: string };

/** Conversación para mostrar (la indicada, o la más reciente si no se indica). */
export async function getConversationView(conversationId: string | null, fresh: boolean) {
  return withOwnerTx(async (tx) => {
    const id = fresh ? null : (conversationId && (await store.conversationExists(tx, conversationId)) ? conversationId : await store.latestConversationId(tx));
    const autoRegister = await store.getAutoRegister(tx);
    if (!id) return { conversationId: null, items: [] as ChatItem[], autoRegister };
    const items: ChatItem[] = [];
    for (const m of await store.listMessages(tx, id)) {
      if (m.role === "user") items.push({ id: m.id, kind: "user", text: m.content, attachments: Number(m.payload?.attachments ?? 0) });
      else if (m.role === "assistant") {
        const tools = (m.payload?.tools as string[] | undefined) ?? [];
        const activity = [...new Set(tools.map((t) => TOOL_LABEL[t] ?? t))];
        if (m.content || activity.length) items.push({ id: m.id, kind: "assistant", text: m.content, activity });
      } else if (m.toolName === "pending_action" && m.payload) {
        const p = m.payload as unknown as store.PendingPayload;
        items.push({ id: m.id, kind: "pending", type: p.action.type, summary: p.action.summary, status: p.status, outcome: p.outcome, assignmentId: p.createdAssignmentId });
      }
    }
    return { conversationId: id, items, autoRegister };
  });
}

export type ConfirmResult = { ok: true; assignmentId?: string; message: string } | { ok: false; error: string };

/** Confirmación explícita del propietario (ver src/ai/pending.ts). */
export async function confirmPending(id: string): Promise<ConfirmResult> {
  const tz = getCoreEnv().APP_TIMEZONE;
  try {
    const { ownerId, result } = await withOwnerTx(async (tx, owner) => ({ ownerId: owner, result: await applyPendingAction(tx, owner, id, tz) }));
    if (!result.ok) return result;
    if (result.removePaths.length) await removeObjects(ownerId, result.removePaths).catch(() => {});
    return { ok: true, assignmentId: result.assignmentId, message: result.message };
  } catch (e) {
    const code = (e as { code?: string }).code;
    const error = code === "23505" ? "Ya existe un registro igual (por ejemplo, esa actividad ya tiene calificación)." : "La operación falló; no se aplicó ningún cambio.";
    if (!code) console.error("[assistant] confirmPending:", e);
    await withOwnerTx((tx) => markPendingFailed(tx, id, error)).catch(() => {});
    return { ok: false, error };
  }
}

export async function cancelPending(id: string): Promise<ConfirmResult> {
  const r = await withOwnerTx((tx) => cancelPendingAction(tx, id));
  return r.ok ? { ok: true, message: "Acción cancelada." } : r;
}

export async function setAutoRegister(value: boolean): Promise<void> {
  await withOwnerTx((tx) => store.setAutoRegister(tx, value));
}

export async function archiveConversation(id: string): Promise<void> {
  await withOwnerTx((tx) => store.archiveConversation(tx, id));
}
