import type { Metadata } from "next";
import { ModuleUnavailable } from "@/components/features/module-unavailable";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "RUBIO ASSISTANT" };

export default function Page() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="ORÉGON Intelligence"
        icon={<ActionIcon name="assistant" className="size-4" />}
        title="RUBIO ASSISTANT"
        description="Tu operador inteligente: registra, consulta, planifica y analiza a partir de tus datos reales."
      />
      <ModuleUnavailable reason="RUBIO ASSISTANT se conecta en la Fase 5, después de la base de datos, para responder siempre con información verificada." />
    </div>
  );
}
