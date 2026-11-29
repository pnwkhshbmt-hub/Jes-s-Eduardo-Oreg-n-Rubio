import type { Metadata } from "next";
import Link from "next/link";
import { archiveConversationAction, setAutoRegisterAction } from "@/actions/assistant";
import { AssistantChat } from "@/components/features/assistant-chat";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";
import { StateView } from "@/components/ui/state-view";
import { getIntegrationStatus } from "@/config/env";
import { assistantConfigured, getConversationView } from "@/services/assistant";
import { uuidSchema } from "@/validation/academic";

export const metadata: Metadata = { title: "RUBIO ASSISTANT" };

export default async function AssistantPage({ searchParams }: PageProps<"/asistente">) {
  const { c, nueva, texto } = await searchParams;
  const conversationParam = typeof c === "string" && uuidSchema.safeParse(c).success ? c : null;
  const view = await getConversationView(conversationParam, nueva === "1");
  const configured = assistantConfigured();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Tu operador inteligente" icon={<ActionIcon name="assistant" className="size-4" />} title="RUBIO ASSISTANT" />

      {!configured ? (
        <StateView
          kind="empty"
          title="RUBIO aún no está conectado"
          description="Falta la clave del servicio de IA en el servidor (AI_API_KEY). Mientras tanto, todas las funciones manuales están disponibles."
          action={<Link href="/agregar" className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline">Agregar trabajo manualmente</Link>}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-mist">
            <form action={setAutoRegisterAction.bind(null, !view.autoRegister)}>
              <button type="submit" role="switch" aria-checked={view.autoRegister} className="flex min-h-11 items-center gap-2 hover:text-ivory">
                <span className={`relative h-5 w-9 rounded-full transition-colors ${view.autoRegister ? "bg-gold" : "bg-ivory/15"}`}>
                  <span className={`absolute top-0.5 size-4 rounded-full bg-ink transition-all ${view.autoRegister ? "left-4.5" : "left-0.5"}`} />
                </span>
                Registrar sin confirmar cuando no haya dudas
              </button>
            </form>
            {view.conversationId && (
              <div className="flex gap-4">
                <Link href="/asistente?nueva=1" className="flex min-h-11 items-center hover:text-gold">Nueva conversación</Link>
                <form action={archiveConversationAction.bind(null, view.conversationId)}>
                  <button type="submit" className="min-h-11 hover:text-ivory">Archivar</button>
                </form>
              </div>
            )}
          </div>
          <AssistantChat
            key={view.conversationId ?? "nueva"}
            conversationId={view.conversationId}
            items={view.items}
            storageEnabled={getIntegrationStatus().storage}
            initialText={typeof texto === "string" ? texto.slice(0, 4000) : undefined}
          />
          <p className="text-center text-[0.68rem] text-mist">
            RUBIO consulta tus datos reales. Eliminar y registrar calificaciones siempre requieren tu confirmación.
          </p>
        </>
      )}
    </div>
  );
}
