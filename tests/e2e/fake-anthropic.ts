import { createServer, type Server } from "node:http";

/**
 * SIMULADOR de la API de Mensajes de Anthropic, solo para pruebas E2E.
 * La aplicación lo usa a través de ANTHROPIC_BASE_URL con el adaptador real.
 * No imita la inteligencia del modelo: responde con un guion fijo según
 * palabras clave y registra cada solicitud para verificar su formato.
 */
export interface RecordedRequest {
  headers: Record<string, string | string[] | undefined>;
  body: {
    model: string;
    max_tokens: number;
    fallbacks?: unknown;
    cache_control?: unknown;
    output_config?: { effort?: string };
    system: string;
    tools: { name: string; input_schema: unknown }[];
    messages: { role: string; content: Array<Record<string, unknown>> }[];
  };
}

type Block = Record<string, unknown>;
let seq = 0;
const reply = (content: Block[], stop: string) => ({
  id: `msg_${++seq}`,
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content: [{ type: "thinking", thinking: "", signature: `firma-${seq}` }, ...content],
  stop_reason: stop,
  stop_sequence: null,
  usage: { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
});
const toolUse = (name: string, input: unknown) => reply([{ type: "tool_use", id: `toolu_${seq + 1}`, name, input }], "tool_use");
const text = (t: string) => reply([{ type: "text", text: t }], "end_turn");

export async function startFakeAnthropic(port: number): Promise<{ server: Server; requests: RecordedRequest[] }> {
  const requests: RecordedRequest[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    if (req.method !== "POST" || !req.url?.startsWith("/v1/messages")) {
      res.writeHead(404).end();
      return;
    }
    const body = JSON.parse(Buffer.concat(chunks).toString()) as RecordedRequest["body"];
    requests.push({ headers: req.headers, body });

    const last = body.messages.at(-1)!;
    const toolResult = last.content.find((b) => b.type === "tool_result") as { content: string; is_error?: boolean } | undefined;
    // Solo el texto del propietario (después del contexto del sistema).
    const fullText = String((last.content.find((b) => b.type === "text") as { text?: string } | undefined)?.text ?? "");
    const userText = fullText.split("Mensaje del propietario:").pop() ?? "";
    const hasImage = last.content.some((b) => b.type === "image");
    let out;
    if (toolResult) {
      const r = JSON.parse(toolResult.content);
      if (r.estado === "pendiente_de_confirmacion") out = text(`Preparé el registro: ${r.resumen} Confírmalo en la tarjeta.`);
      else if (typeof r.total === "number") out = text(`Tienes **${r.total}** actividad(es) vencida(s):\n- ${r.actividades.map((a: { titulo: string; materia: string }) => `${a.titulo} (${a.materia})`).join("\n- ")}`);
      else out = text(`Resultado: ${toolResult.content}`);
    } else if (hasImage) {
      out = toolUse("registrar_actividad", { titulo: "Mapa conceptual del relieve", materia: "espacio geográfico", fecha_entrega: "2026-12-11" });
    } else if (/vencid/i.test(userText)) {
      out = toolUse("consultar_actividades", { estado: "vencidas" });
    } else if (/ecuaciones/i.test(userText)) {
      out = toolUse("registrar_actividad", { titulo: "Trabajo de ecuaciones", materia: "mate", fecha_entrega: "2026-12-04", puntos: 20 });
    } else {
      out = text("¿En qué te ayudo?");
    }
    res.writeHead(200, { "content-type": "application/json", "request-id": `req_${seq}` });
    res.end(JSON.stringify(out));
  });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  return { server, requests };
}
