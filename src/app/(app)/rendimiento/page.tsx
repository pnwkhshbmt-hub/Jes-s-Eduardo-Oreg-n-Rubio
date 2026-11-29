import type { Metadata } from "next";
import { ModuleUnavailable } from "@/components/features/module-unavailable";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Mi rendimiento" };

export default function Page() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="ORÉGON Intelligence"
        icon={<ActionIcon name="performance" className="size-4" />}
        title="Mi rendimiento"
        description="Calificaciones por materia, promedio general y cumplimiento."
      />
      <ModuleUnavailable reason="El seguimiento se habilita cuando se registren calificaciones (Fase 4). Nunca se mostrarán calificaciones inventadas." />
    </div>
  );
}
