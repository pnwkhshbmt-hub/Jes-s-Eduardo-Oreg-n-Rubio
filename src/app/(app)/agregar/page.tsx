import type { Metadata } from "next";
import { ModuleUnavailable } from "@/components/features/module-unavailable";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Agregar trabajo" };

export default function Page() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="ORÉGON Intelligence"
        icon={<ActionIcon name="add" className="size-4" />}
        title="Agregar trabajo"
        description="Registra actividades con un formulario rápido, con una instrucción escrita o con una fotografía."
      />
      <ModuleUnavailable reason="El registro de trabajos se habilita cuando se conecte la base de datos (Fase 4). Las instrucciones naturales y las fotografías se suman con RUBIO ASSISTANT (Fase 5)." />
    </div>
  );
}
