import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteAssignmentAction, setStatusAction } from "@/actions/assignments";
import { deleteAttachmentAction } from "@/actions/attachments";
import { deleteGradeAction } from "@/actions/grades";
import { AttachmentUploader } from "@/components/features/attachment-uploader";
import { ConfirmDelete } from "@/components/features/confirm-delete";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Flash } from "@/components/ui/flash";
import { getCoreEnv, getIntegrationStatus } from "@/config/env";
import { KIND_LABEL, PRIORITY_LABEL, STATUS_LABEL, classify, timeRemaining } from "@/domain/assignments";
import { formatCalendarDate, formatDue } from "@/domain/dates";
import { GRADE_SOURCE_LABEL, toTen } from "@/domain/grades";
import { getAssignmentDetail } from "@/services/assignments";
import { uuidSchema } from "@/validation/academic";

export const metadata: Metadata = { title: "Actividad" };

const ACTION_LABEL: Record<string, string> = {
  "assignment.created": "Registrada",
  "assignment.updated": "Editada",
  "assignment.status_changed": "Cambio de estado",
  "attachment.added": "Archivo adjuntado",
  "attachment.removed": "Archivo eliminado",
  "grade.created": "Calificación registrada",
};

function describe(action: string, details: Record<string, unknown> | null): string {
  const base = ACTION_LABEL[action] ?? action;
  if (action === "assignment.status_changed" && typeof details?.status === "string") {
    return `${base}: ${STATUS_LABEL[details.status as keyof typeof STATUS_LABEL] ?? details.status}`;
  }
  if (typeof details?.name === "string") return `${base}: ${details.name}`;
  return base;
}

const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function AssignmentPage({ params, searchParams }: PageProps<"/pendientes/[id]">) {
  const { id } = await params;
  const { ok } = await searchParams;
  if (!uuidSchema.safeParse(id).success) notFound();
  const detail = await getAssignmentDetail(id);
  if (!detail) notFound();

  const { assignment: a, files, history, grade } = detail;
  const now = new Date();
  const tz = getCoreEnv().APP_TIMEZONE;
  const bucket = classify(a, now);
  const dt = new Intl.DateTimeFormat("es-MX", { timeZone: tz, dateStyle: "medium", timeStyle: "short" });

  return (
    <article className="flex flex-col gap-8">
      <BackLink href="/pendientes" label="Mis pendientes" />
      <Flash ok={ok} />

      <header className="flex flex-col gap-3 animate-rise">
        <Link href={`/materias/${a.subjectSlug}`} className="text-[0.65rem] tracking-[0.32em] text-gold uppercase hover:underline">
          {a.subjectName}
        </Link>
        <h1 className="font-display text-4xl font-light text-ivory sm:text-5xl">{a.title}</h1>
        <div className="flex flex-wrap gap-1.5">
          {bucket === "overdue" && <Badge tone="danger">Vencida</Badge>}
          <Badge tone={a.status === "completed" ? "gold" : "neutral"}>{STATUS_LABEL[a.status]}</Badge>
          <Badge tone={a.priority === "high" ? "gold" : "muted"}>Prioridad {PRIORITY_LABEL[a.priority].toLowerCase()}</Badge>
          <Badge tone="muted">{KIND_LABEL[a.kind]}</Badge>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ivory/8 bg-ivory/8 sm:grid-cols-4">
        {[
          ["Entrega", a.dueAt ? formatDue(a.dueAt, a.dueHasTime, tz) : "Sin fecha"],
          ["Tiempo", a.status === "completed" ? `Completada ${a.completedAt ? dt.format(a.completedAt) : ""}` : a.dueAt ? timeRemaining(a.dueAt, a.dueHasTime, now, tz) : "—"],
          ["Asignada", a.assignedOn ? formatCalendarDate(a.assignedOn) : "—"],
          ["Valor", a.points !== null ? `${a.points} pts` : "—"],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1 bg-ink-soft p-4">
            <dt className="text-[0.62rem] tracking-[0.24em] text-mist uppercase">{k}</dt>
            <dd className="text-sm text-ivory">{v}</dd>
          </div>
        ))}
      </dl>

      {a.description && <p className="whitespace-pre-wrap text-sm leading-relaxed text-ivory/90">{a.description}</p>}

      <div className="flex flex-wrap gap-3">
        {a.status !== "completed" ? (
          <form action={setStatusAction.bind(null, a.id, "completed", "detail")}>
            <Button type="submit">Marcar como completada</Button>
          </form>
        ) : (
          <form action={setStatusAction.bind(null, a.id, "pending", "detail")}>
            <Button type="submit" variant="ghost">Reabrir</Button>
          </form>
        )}
        {a.status === "pending" && (
          <form action={setStatusAction.bind(null, a.id, "in_progress", "detail")}>
            <Button type="submit" variant="ghost">Empezar (en proceso)</Button>
          </form>
        )}
        <Link href={`/pendientes/${a.id}/editar`} className="inline-flex h-12 items-center rounded-xl border border-ivory/15 px-6 text-sm text-ivory hover:border-gold/60 hover:text-gold">
          Editar
        </Link>
      </div>

      <section aria-labelledby="archivos" className="flex flex-col gap-3">
        <h2 id="archivos" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Archivos · {files.length}</h2>
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-2 rounded-xl border border-ivory/8 bg-ink-soft pl-4">
                <a href={`/api/archivos/${f.id}`} target="_blank" rel="noopener" className="min-w-0 flex-1 py-3 text-sm text-ivory hover:text-gold">
                  <span className="block truncate">{f.originalName}</span>
                  <span className="text-xs text-mist">{kb(f.sizeBytes)}</span>
                </a>
                <form action={deleteAttachmentAction.bind(null, f.id)}>
                  <button type="submit" className="h-12 px-4 text-xs text-mist hover:text-red-200" aria-label={`Eliminar ${f.originalName}`}>
                    Quitar
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {getIntegrationStatus().storage ? (
          <AttachmentUploader assignmentId={a.id} />
        ) : (
          <p className="text-xs text-mist">Los archivos se habilitan cuando se configure Supabase Storage.</p>
        )}
      </section>

      <section aria-labelledby="calificacion" className="flex flex-col gap-3">
        <h2 id="calificacion" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Calificación</h2>
        {grade ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-ivory/8 bg-ink-soft p-4">
            <div className="flex flex-col gap-1">
              <span className="text-ivory">
                {grade.score} / {grade.maxScore} <span className="text-mist">({toTen(grade).toFixed(1)} de 10)</span>
              </span>
              <span className="text-xs text-mist">{GRADE_SOURCE_LABEL[grade.source]}{grade.weight ? ` · pondera ${grade.weight}%` : ""}</span>
            </div>
            <form action={deleteGradeAction.bind(null, grade.id, `/pendientes/${a.id}`)}>
              <button type="submit" className="h-11 px-3 text-xs text-mist hover:text-red-200">Quitar</button>
            </form>
          </div>
        ) : (
          <Link href={`/rendimiento/registrar?actividad=${a.id}`} className="self-start text-sm text-gold underline-offset-4 hover:underline">
            Registrar calificación
          </Link>
        )}
      </section>

      <section aria-labelledby="historial" className="flex flex-col gap-3">
        <h2 id="historial" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Historial</h2>
        <ol className="flex flex-col gap-2 border-l border-ivory/10 pl-4">
          {history.map((h) => (
            <li key={h.id} className="text-sm">
              <span className="text-ivory">{describe(h.action, h.details)}</span>{" "}
              <span className="text-xs text-mist">· {dt.format(h.createdAt)}{h.actor === "assistant" ? " · RUBIO" : ""}</span>
            </li>
          ))}
        </ol>
      </section>

      <ConfirmDelete
        label="Eliminar actividad"
        question={`¿Eliminar "${a.title}"${files.length ? ` y ${files.length === 1 ? "su archivo" : `sus ${files.length} archivos`}` : ""}? No se puede deshacer.`}
        onConfirm={deleteAssignmentAction.bind(null, a.id)}
      />
    </article>
  );
}
