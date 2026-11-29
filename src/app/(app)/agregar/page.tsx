import type { Metadata } from "next";
import { createAssignmentAction } from "@/actions/assignments";
import { AssignmentForm } from "@/components/features/assignment-form";
import { ActionIcon } from "@/components/ui/action-icon";
import { PageHeader } from "@/components/ui/page-header";
import { getIntegrationStatus } from "@/config/env";
import { listSubjects } from "@/services/subjects";
import { assistantConfigured } from "@/services/assistant";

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
      {assistantConfigured() ? (
        <form action="/asistente" className="flex flex-col gap-3 rounded-3xl border border-gold/25 bg-ink-soft p-5 sm:p-8">
          <input type="hidden" name="nueva" value="1" />
          <label htmlFor="texto" className="text-xs tracking-[0.18em] text-gold uppercase">O díselo a RUBIO</label>
          <textarea
            id="texto"
            name="texto"
            required
            maxLength={4000}
            placeholder="Tengo que entregar una presentación de filosofía el próximo miércoles."
            className="min-h-24 rounded-xl border border-ivory/12 bg-ink px-4 py-3 text-base text-ivory placeholder:text-mist/60 outline-none focus:border-gold/70"
          />
          <p className="text-xs text-mist">Abre RUBIO con tu instrucción lista para enviar. Ahí también puedes adjuntar la fotografía de la tarea.</p>
          <button type="submit" className="self-end rounded-xl border border-ivory/15 px-5 py-3 text-sm text-ivory hover:border-gold/60 hover:text-gold">Continuar con RUBIO</button>
        </form>
      ) : (
        <p className="text-center text-xs text-mist">El registro por instrucciones escritas y fotografías se activa cuando RUBIO ASSISTANT esté configurado.</p>
      )}
    </div>
  );
}
