import type { Metadata } from "next";
import Link from "next/link";
import { setArchivedAction } from "@/actions/subjects";
import { CreateSubjectForm } from "@/components/features/subject-forms";
import { BackLink } from "@/components/ui/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { getPerformance } from "@/services/overview";
import { listSubjects } from "@/services/subjects";

export const metadata: Metadata = { title: "Materias" };

export default async function SubjectsPage() {
  const [perf, all] = await Promise.all([getPerformance(new Date()), listSubjects({ includeArchived: true })]);
  const archived = all.filter((s) => s.archivedAt);

  return (
    <div className="flex flex-col gap-8">
      <BackLink href="/rendimiento" label="Mi rendimiento" />
      <PageHeader eyebrow="Expedientes" title="Materias" description="Cada materia tiene su expediente: actividades, archivos, calificaciones y observaciones." />

      <ul className="grid gap-2 sm:grid-cols-2">
        {perf.rows.map((r) => (
          <li key={r.id}>
            <Link href={`/materias/${r.slug}`} className="flex h-full items-center justify-between gap-3 rounded-2xl border border-ivory/8 bg-ink-soft p-4 hover:border-gold/40">
              <span className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-ivory">{r.name}</span>
                <span className="text-xs text-mist">
                  {r.open} abierta{r.open === 1 ? "" : "s"}{r.overdue ? ` · ${r.overdue} vencida${r.overdue === 1 ? "" : "s"}` : ""}
                </span>
              </span>
              <span className="font-sans text-2xl font-extralight tabular-nums text-ivory tabular-nums">{r.perf.registered ? r.perf.registered.value.toFixed(1) : "—"}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="rounded-2xl border border-ivory/8 p-5">
        <CreateSubjectForm />
      </div>

      {archived.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer text-[0.65rem] tracking-[0.32em] text-mist uppercase">Archivadas · {archived.length}</summary>
          <ul className="mt-3 flex flex-col gap-2">
            {archived.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-xl border border-ivory/8 px-4 py-2 text-sm text-mist">
                {s.name}
                <form action={setArchivedAction.bind(null, s.id, false)}>
                  <button type="submit" className="h-11 px-2 text-gold hover:underline">Restaurar</button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
