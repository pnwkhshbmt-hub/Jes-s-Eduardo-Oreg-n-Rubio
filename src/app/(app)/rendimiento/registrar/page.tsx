import type { Metadata } from "next";
import { GradeForm } from "@/components/features/grade-form";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { getCoreEnv } from "@/config/env";
import { localDate } from "@/domain/dates";
import { getAssignmentDetail } from "@/services/assignments";
import { listSubjects } from "@/services/subjects";
import { uuidSchema } from "@/validation/academic";

export const metadata: Metadata = { title: "Registrar calificación" };

export default async function RegisterGradePage({ searchParams }: PageProps<"/rendimiento/registrar">) {
  const { actividad, materia } = await searchParams;
  const subjects = await listSubjects();
  const assignmentId = typeof actividad === "string" && uuidSchema.safeParse(actividad).success ? actividad : undefined;
  const detail = assignmentId ? await getAssignmentDetail(assignmentId) : null;
  const a = detail?.assignment;
  const back = a ? `/pendientes/${a.id}` : "/rendimiento";

  return (
    <div className="flex flex-col gap-8">
      <BackLink href={back} label="Volver" />
      <PageHeader eyebrow="Mi rendimiento" title="Registrar calificación" description="Registra solo calificaciones que conoces. Si es una suposición, márcala como estimada." />
      <div className="rounded-3xl border border-ivory/8 bg-ink-soft p-5 sm:p-8">
        <GradeForm
          subjects={subjects.map((s) => ({ id: s.id, name: s.name }))}
          assignment={a ? { id: a.id, title: a.title } : undefined}
          cancelHref={back}
          initial={{
            subjectId: a?.subjectId ?? subjects.find((s) => s.slug === materia)?.id,
            title: a?.title,
            maxScore: a?.points ? String(a.points) : undefined,
            gradedOn: localDate(new Date(), getCoreEnv().APP_TIMEZONE),
          }}
        />
      </div>
    </div>
  );
}
