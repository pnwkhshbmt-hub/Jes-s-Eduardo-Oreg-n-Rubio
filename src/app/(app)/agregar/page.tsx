import type { Metadata } from "next";
import { createAssignmentAction } from "@/actions/assignments";
import { AssignmentForm } from "@/components/features/assignment-form";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";
import { getIntegrationStatus } from "@/config/env";
import { listSubjects } from "@/services/subjects";

export const metadata: Metadata = { title: "Agregar trabajo" };

export default async function AddPage({ searchParams }: PageProps<"/agregar">) {
  const { materia } = await searchParams;
  const subjects = await listSubjects();
  const preselected = subjects.find((s) => s.slug === materia)?.id;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Registro rápido"
        icon={<ActionIcon name="add" className="size-4" />}
        title="Agregar trabajo"
        description="Nombre, materia y entrega bastan. El resto es opcional."
      />
      <div className="rounded-3xl border border-ivory/8 bg-ink-soft p-5 animate-rise [animation-delay:80ms] sm:p-8">
        <AssignmentForm
          mode="create"
          action={createAssignmentAction}
          subjects={subjects.map((s) => ({ id: s.id, name: s.name }))}
          // Sin fechas por defecto: nunca se inventa una fecha que el propietario no dio.
          initial={{ subjectId: preselected }}
          storageEnabled={getIntegrationStatus().storage}
          cancelHref="/"
        />
      </div>
      <p className="text-center text-xs text-mist">El registro por instrucciones escritas y fotografías con RUBIO ASSISTANT llega en la Fase 5.</p>
    </div>
  );
}
