import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { AiEnv } from "@/config/env";
import {
  AiProviderError,
  type AiProvider,
  type Completion,
  type NativeMessage,
  type StopKind,
  type ToolResult,
  type UserAttachment,
} from "../types";

type Msg = Anthropic.Beta.BetaMessageParam;

const STOP: Record<string, StopKind> = {
  end_turn: "end",
  tool_use: "tool_calls",
  max_tokens: "max_tokens",
  refusal: "refusal",
  pause_turn: "pause",
};

/**
 * Adaptador de Anthropic (Messages API).
 * - Pensamiento adaptativo (siempre activo en el modelo por defecto); la
 *   profundidad se controla con `effort`.
 * - Caché automático del prefijo (instrucciones + herramientas + historial).
 * - Respaldo del servidor ante rechazos (`fallbacks: "default"`).
 * - La clave solo vive en el servidor.
 */
export function createAnthropicProvider(env: AiEnv): AiProvider {
  const client = new Anthropic({ apiKey: env.AI_API_KEY, maxRetries: 2, timeout: 120_000 });

  return {
    name: "anthropic",

    async complete({ system, history, tools }): Promise<Completion> {
      try {
        const res = await client.beta.messages.create({
          model: env.AI_MODEL,
          max_tokens: env.AI_MAX_OUTPUT_TOKENS,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: env.AI_EFFORT },
          cache_control: { type: "ephemeral" },
          system,
          tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            input_schema: t.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
          })),
          messages: history as Msg[],
        });

        const text = res.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        const toolCalls = res.content
          .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use")
          .map((b) => ({ id: b.id, name: b.name, input: b.input }));

        return {
          // Contenido completo (incluye bloques de razonamiento) para reenviarlo sin cambios.
          native: res.content.length > 0 ? ({ role: "assistant", content: res.content } satisfies Msg) : null,
          text,
          toolCalls,
          stop: STOP[res.stop_reason ?? ""] ?? "other",
          model: res.model,
          usage: { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens },
        };
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
          throw new AiProviderError("auth", "La clave del servicio de IA no es válida.");
        }
        if (e instanceof Anthropic.RateLimitError) {
          throw new AiProviderError("rate_limit", "El servicio de IA está saturado. Intenta en un momento.");
        }
        if (e instanceof Anthropic.BadRequestError) {
          console.error("[ai] Solicitud rechazada:", e.message);
          throw new AiProviderError("bad_request", "El servicio de IA rechazó la solicitud.");
        }
        if (e instanceof Anthropic.APIConnectionError || (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500)) {
          throw new AiProviderError("unavailable", "No se pudo contactar al servicio de IA.");
        }
        console.error("[ai] Error inesperado:", e);
        throw new AiProviderError("unknown", "Ocurrió un error con el servicio de IA.");
      }
    },

    userMessage(text: string, attachments: UserAttachment[]): NativeMessage {
      const content: Anthropic.Beta.BetaContentBlockParam[] = attachments.map((a) =>
        a.kind === "pdf"
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.data } }
          : { type: "image", source: { type: "base64", media_type: a.mediaType as "image/jpeg" | "image/png" | "image/webp", data: a.data } },
      );
      content.push({ type: "text", text });
      return { role: "user", content } satisfies Msg;
    },

    toolResultsMessage(results: ToolResult[]): NativeMessage {
      return {
        role: "user",
        content: results.map((r) => ({
          type: "tool_result" as const,
          tool_use_id: r.callId,
          content: r.content,
          is_error: r.isError || undefined,
        })),
      } satisfies Msg;
    },
  };
}
