import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { renameSubjectAction, setArchivedAction, updateNotesAction } from "@/actions/subjects";
import { AssignmentCard } from "@/components/features/assignment-card";
import { NotesForm, RenameSubjectForm } from "@/components/features/subject-forms";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { getCoreEnv } from "@/config/env";
import { classify, compareByUrgency } from "@/domain/assignments";
import { formatCalendarDate } from "@/domain/dates";
import { GRADE_SOURCE_LABEL, completionRate, subjectPerformance, toTen } from "@/domain/grades";
import { getSubjectRecord } from "@/services/subjects";

export const metadata: Metadata = { title: "Expediente" };

const H2 = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">{children}</h2>
);

export default async function SubjectRecordPage({ params }: PageProps<"/materias/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  const record = await getSubjectRecord(slug);
  if (!record) notFound();
  const { subject, assignments, grades, files } = record;
  const now = new Date();
  const tz = getCoreEnv().APP_TIMEZONE;

  const open = assignments.filter((a) => a.status !== "completed").sort(compareByUrgency);
  const done = assignments.filter((a) => a.status === "completed").sort(compareByUrgency);
  const overdue = assignments.filter((a) => classify(a, now) === "overdue").length;
  const perf = subjectPerformance(
    subject.id,
    grades.map((g) => ({ subjectId: g.subjectId, score: g.score, maxScore: g.maxScore, weight: g.weight, source: g.source, date: g.gradedOn ?? "" })),
  );
  const completion = completionRate(done.length, overdue);
  const upcomingDates = open.filter((a) => a.dueAt).slice(0, 5);

  return (
    <div className="flex flex-col gap-10">
      <BackLink href="/materias" label="Materias" />
      <PageHeader eyebrow="Expediente" title={subject.name} />

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ivory/8 bg-ivory/8 sm:grid-cols-4">
        {[
          ["Promedio", perf.registered ? perf.registered.value.toFixed(1) : "—"],
          ["Cumplimiento", completion !== null ? `${completion}%` : "—"],
          ["Abiertas", String(open.length)],
          ["Vencidas", String(overdue)],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1 bg-ink-soft p-4">
            <dt className="text-[0.62rem] tracking-[0.24em] text-mist uppercase">{k}</dt>
            <dd className="font-sans text-3xl font-extralight tabular-nums text-ivory">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-3">
        <Link href={`/agregar?materia=${subject.slug}`} className="inline-flex h-12 items-center rounded-xl bg-gold px-6 text-sm font-medium text-ink hover:bg-[#d2b47f]">Agregar trabajo</Link>
        <Link href={`/rendimiento/registrar?materia=${subject.slug}`} className="inline-flex h-12 items-center rounded-xl border border-ivory/15 px-6 text-sm text-ivory hover:border-gold/60 hover:text-gold">Registrar calificación</Link>
      </div>

      {upcomingDates.length > 0 && (
        <section className="flex flex-col gap-3">
          <H2>Fechas importantes</H2>
          <ul className="flex flex-col gap-1 text-sm">
            {upcomingDates.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3">
                <Link href={`/pendientes/${a.id}`} className="flex min-h-11 min-w-0 items-center truncate text-ivory hover:text-gold">{a.title}</Link>
                <span className="shrink-0 text-mist">{new Intl.DateTimeFormat("es-MX", { timeZone: tz, day: "numeric", month: "short" }).format(a.dueAt!)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <H2>Pendientes · {open.length}</H2>
        {open.length ? <ul className="flex flex-col gap-2">{open.map((a) => <AssignmentCard key={a.id} a={a} now={now} tz={tz} showSubject={false} />)}</ul> : <p className="text-sm text-mist">No hay actividades abiertas en esta materia.</p>}
      </section>

      {done.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer text-[0.65rem] tracking-[0.32em] text-mist uppercase">Historial completado · {done.length}</summary>
          <ul className="mt-3 flex flex-col gap-2">{done.map((a) => <AssignmentCard key={a.id} a={a} now={now} tz={tz} showSubject={false} />)}</ul>
        </details>
      )}

      <section className="flex flex-col gap-3">
        <H2>Calificaciones · {grades.length}</H2>
        {grades.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {grades.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 border-b border-ivory/6 py-2">
                <span className="min-w-0 truncate text-ivory">{g.title}<span className="text-xs text-mist">{g.gradedOn ? ` · ${formatCalendarDate(g.gradedOn)}` : ""}</span></span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums text-ivory">
                  {g.source !== "registered" && <Badge tone="muted">{GRADE_SOURCE_LABEL[g.source]}</Badge>}
                  {toTen(g).toFixed(1)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-mist">Sin calificaciones registradas.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <H2>Fotografías y documentos · {files.length}</H2>
        {files.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {files.map((f) => (
              <li key={f.id}>
                <a href={`/api/archivos/${f.id}`} target="_blank" rel="noopener" className="flex justify-between gap-3 py-2 text-ivory hover:text-gold">
                  <span className="truncate">{f.originalName}</span>
                  <span className="shrink-0 text-xs text-mist">{f.assignmentTitle}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-mist">Sin archivos.</p>
        )}
      </section>

      <section className="flex flex-col gap-6 rounded-2xl border border-ivory/8 p-5">
        <NotesForm action={updateNotesAction.bind(null, subject.id, subject.slug)} notes={subject.notes ?? ""} />
        <RenameSubjectForm action={renameSubjectAction.bind(null, subject.id)} name={subject.name} />
        {!subject.archivedAt && (
          <form action={setArchivedAction.bind(null, subject.id, true)}>
            <button type="submit" className="min-h-11 text-xs text-mist hover:text-ivory">Archivar materia (se conservan sus registros)</button>
          </form>
        )}
      </section>
    </div>
  );
}
