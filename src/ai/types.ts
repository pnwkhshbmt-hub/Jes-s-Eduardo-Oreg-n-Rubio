/**
 * Capa de IA independiente del proveedor.
 *
 * El agente (src/ai/agent.ts) solo conoce estas interfaces. Cada proveedor
 * guarda sus mensajes en su formato nativo (`NativeMessage`, opaco) para
 * poder reenviarlos SIN modificar: algunos modelos exigen un historial
 * idéntico (solo se agrega al final) para conservar su razonamiento.
 */

export type NativeMessage = unknown;

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema del input. */
  inputSchema: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  input: unknown;
}

export interface ToolResult {
  callId: string;
  /** JSON serializado que verá el modelo. */
  content: string;
  isError: boolean;
}

export interface UserAttachment {
  kind: "image" | "pdf";
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  /** Base64 sin prefijo data:. */
  data: string;
}

export type StopKind = "end" | "tool_calls" | "max_tokens" | "refusal" | "pause" | "other";

export interface Completion {
  /** Mensaje del asistente en formato nativo, para reenviarlo tal cual. */
  native: NativeMessage | null;
  text: string;
  toolCalls: ToolCall[];
  stop: StopKind;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
}

export interface AiProvider {
  readonly name: string;
  complete(req: { system: string; history: NativeMessage[]; tools: ToolSpec[] }): Promise<Completion>;
  userMessage(text: string, attachments: UserAttachment[]): NativeMessage;
  toolResultsMessage(results: ToolResult[]): NativeMessage;
}

/** Error del proveedor con mensaje seguro para el usuario (sin detalles internos). */
export class AiProviderError extends Error {
  constructor(
    public readonly kind: "auth" | "rate_limit" | "unavailable" | "bad_request" | "unknown",
    message: string,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
