import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateAssignmentAction } from "@/actions/assignments";
import { AssignmentForm } from "@/components/features/assignment-form";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { getCoreEnv } from "@/config/env";
import { localDate, localTime } from "@/domain/dates";
import { getAssignmentDetail } from "@/services/assignments";
import { listSubjects } from "@/services/subjects";
import { uuidSchema } from "@/validation/academic";

export const metadata: Metadata = { title: "Editar actividad" };

export default async function EditPage({ params }: PageProps<"/pendientes/[id]/editar">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const [detail, subjects] = await Promise.all([getAssignmentDetail(id), listSubjects({ includeArchived: true })]);
  if (!detail) notFound();
  const a = detail.assignment;
  const tz = getCoreEnv().APP_TIMEZONE;

  return (
    <div className="flex flex-col gap-8">
      <BackLink href={`/pendientes/${id}`} label="Volver a la actividad" />
      <PageHeader eyebrow={a.subjectName} title="Editar actividad" />
      <div className="rounded-3xl border border-ivory/8 bg-ink-soft p-5 sm:p-8">
        <AssignmentForm
          mode="edit"
          action={updateAssignmentAction.bind(null, id)}
          subjects={subjects.filter((s) => !s.archivedAt || s.id === a.subjectId).map((s) => ({ id: s.id, name: s.name }))}
          storageEnabled={false}
          cancelHref={`/pendientes/${id}`}
          initial={{
            title: a.title,
            subjectId: a.subjectId,
            description: a.description ?? undefined,
            kind: a.kind,
            priority: a.priority,
            status: a.status,
            assignedOn: a.assignedOn ?? undefined,
            dueDate: a.dueAt ? localDate(a.dueAt, tz) : undefined,
            dueTime: a.dueAt && a.dueHasTime ? localTime(a.dueAt, tz) : undefined,
            points: a.points !== null ? String(a.points) : undefined,
          }}
        />
      </div>
    </div>
  );
}
