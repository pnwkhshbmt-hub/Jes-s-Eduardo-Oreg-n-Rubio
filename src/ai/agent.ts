import "server-only";
import { zonedToUtc, localDate } from "@/domain/dates";
import * as store from "@/data/assistant";
import type { Tx } from "@/lib/db/transaction";
import { RUBIO_SYSTEM, turnContext } from "./prompts";
import { TOOL_SPECS, executeTool } from "./tools/registry";
import { AiProviderError, type AiProvider, type ToolResult, type UserAttachment } from "./types";

/** Máximo de llamadas al modelo por mensaje del propietario. */
export const MAX_STEPS = 6;

export interface AgentDeps {
  ownerId: string;
  provider: AiProvider;
  runTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  now: () => Date;
  timeZone: string;
  dailyLimit: number;
}

export type TurnResult =
  | { ok: true; conversationId: string; createdAssignmentIds: string[] }
  | { ok: false; conversationId?: string; error: string };

const PENDING_LABEL = { create_assignment: "registro de actividad", delete_assignment: "eliminación", create_grade: "registro de calificación" } as const;

/**
 * Un turno de conversación: guarda el mensaje del propietario, ejecuta el
 * ciclo modelo → herramientas → modelo y persiste todo en orden.
 * Ninguna transacción se mantiene abierta mientras se espera al modelo.
 */
export async function runAssistantTurn(
  deps: AgentDeps,
  input: { conversationId?: string; text: string; attachments: UserAttachment[] },
): Promise<TurnResult> {
  const { ownerId, provider, runTx, timeZone } = deps;

  // 1. Conversación, avisos de acciones resueltas y mensaje del propietario.
  const setup = await runTx(async (tx) => {
    let conversationId = input.conversationId;
    if (!conversationId || !(await store.conversationExists(tx, conversationId))) {
      conversationId = await store.createConversation(tx, ownerId, input.text.trim().slice(0, 80) || "Conversación");
    }
    const messages = await store.listMessages(tx, conversationId);
    const notes: string[] = [];
    for (const m of messages) {
      const p = m.payload as store.PendingPayload | null;
      if (m.toolName === "pending_action" && p && p.status !== "pending" && !p.reported) {
        const verb = { confirmed: "CONFIRMÓ", cancelled: "CANCELÓ", failed: "intentó confirmar, pero FALLÓ" }[p.status as "confirmed" | "cancelled" | "failed"];
        notes.push(`el propietario ${verb} la acción de ${PENDING_LABEL[p.action.type]}: ${p.action.summary}${p.outcome ? ` Resultado: ${p.outcome}` : ""}`);
        await store.updatePending(tx, m.id, { ...p, reported: true });
      }
    }
    const text = `${turnContext(deps.now(), timeZone, notes)}\n\nMensaje del propietario:\n${input.text.trim() || "(sin texto; revisa los adjuntos)"}`;
    const native = provider.userMessage(text, input.attachments);
    await store.insertMessage(tx, ownerId, conversationId, {
      role: "user",
      content: input.text.trim(),
      payload: { native, attachments: input.attachments.length },
    });
    await store.touchConversation(tx, conversationId);
    return { conversationId, history: store.nativeHistory(await store.listMessages(tx, conversationId)) };
  });

  const { conversationId } = setup;
  const history = setup.history;
  const createdAssignmentIds: string[] = [];
  const autoRegister = await runTx((tx) => store.getAutoRegister(tx));

  for (let step = 0; step < MAX_STEPS; step++) {
    // 2. Control de costos: límite diario de llamadas.
    const since = zonedToUtc(localDate(deps.now(), timeZone), "00:00", timeZone);
    const used = await runTx((tx) => store.countProviderCallsSince(tx, since));
    if (used >= deps.dailyLimit) {
      return { ok: false, conversationId, error: `Se alcanzó el límite diario de ${deps.dailyLimit} consultas a la IA. Se reinicia a medianoche.` };
    }

    let completion;
    try {
      completion = await provider.complete({ system: RUBIO_SYSTEM, history, tools: TOOL_SPECS });
    } catch (e) {
      const msg = e instanceof AiProviderError ? e.message : "Ocurrió un error con el servicio de IA.";
      return { ok: false, conversationId, error: `${msg} Tu mensaje quedó guardado; no se realizó ninguna otra operación.` };
    }

    if (completion.native) {
      history.push(completion.native);
      await runTx((tx) =>
        store.insertMessage(tx, ownerId, conversationId, {
          role: "assistant",
          content: completion.text,
          payload: { native: completion.native, tools: completion.toolCalls.map((c) => c.name), stop: completion.stop, model: completion.model },
          inputTokens: completion.usage.inputTokens,
          outputTokens: completion.usage.outputTokens,
        }),
      );
    }

    if (completion.stop === "refusal" && !completion.text) {
      return { ok: false, conversationId, error: "RUBIO no puede ayudar con esa solicitud." };
    }
    if (completion.stop === "pause") continue;
    if (completion.stop !== "tool_calls" || completion.toolCalls.length === 0) {
      return { ok: true, conversationId, createdAssignmentIds };
    }

    // 3. Herramientas controladas (cada una en su propia transacción bajo RLS).
    const results: ToolResult[] = [];
    for (const call of completion.toolCalls) {
      const outcome = await executeTool(call.name, call.input, {
        ownerId,
        runTx,
        now: deps.now(),
        timeZone,
        autoRegister,
      });
      if (outcome.createdAssignmentId) createdAssignmentIds.push(outcome.createdAssignmentId);
      const pending = outcome.pending;
      if (pending) {
        const pendingId = await runTx((tx) =>
          store.insertMessage(tx, ownerId, conversationId, {
            role: "tool",
            toolName: "pending_action",
            content: pending.summary,
            payload: { status: "pending", action: pending, reported: false } satisfies store.PendingPayload,
          }),
        );
        outcome.result.id_confirmacion = pendingId;
      }
      results.push({ callId: call.id, content: JSON.stringify(outcome.result), isError: Boolean(outcome.isError) });
    }
    const toolMsg = provider.toolResultsMessage(results);
    history.push(toolMsg);
    await runTx((tx) => store.insertMessage(tx, ownerId, conversationId, { role: "tool", toolName: "tool_results", payload: { native: toolMsg } }));
  }

  return { ok: false, conversationId, error: "RUBIO no terminó en el número máximo de pasos. Reformula la petición en partes más pequeñas." };
}
