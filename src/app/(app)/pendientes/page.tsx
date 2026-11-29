import type { Metadata } from "next";
import { ModuleUnavailable } from "@/components/features/module-unavailable";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Mis pendientes" };

export default function Page() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="ORÉGON Intelligence"
        icon={<ActionIcon name="pending" className="size-4" />}
        title="Mis pendientes"
        description="Urgentes, próximas, en proceso, completadas y vencidas, ordenadas por fecha límite."
      />
      <ModuleUnavailable reason="La lista de pendientes se habilita cuando existan actividades registradas en la base de datos (Fase 4)." />
    </div>
  );
}
