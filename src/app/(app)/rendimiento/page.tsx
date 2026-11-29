import type { Metadata } from "next";
import Link from "next/link";
import { deleteGradeAction } from "@/actions/grades";
import { EvolutionChart, SubjectBars } from "@/components/features/charts";
import { ActionIcon } from "@/components/ui/action-icon";
import { Badge } from "@/components/ui/badge";
import { Flash } from "@/components/ui/flash";
import { IconAlert } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { StateView } from "@/components/ui/state-view";
import { formatCalendarDate } from "@/domain/dates";
import { GRADE_SOURCE_LABEL, toTen } from "@/domain/grades";
import { getPerformance } from "@/services/overview";

export const metadata: Metadata = { title: "Mi rendimiento" };

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1 bg-ink-soft p-4 sm:p-5">
      <span className="text-[0.62rem] tracking-[0.24em] text-mist uppercase">{label}</span>
      <span className="font-sans text-3xl font-extralight tabular-nums text-ivory sm:text-4xl">{value}</span>
      {note && <span className="text-xs text-mist">{note}</span>}
    </div>
  );
}

const H2 = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">{children}</h2>
);

export default async function PerformancePage({ searchParams }: PageProps<"/rendimiento">) {
  const { ok } = await searchParams;
  const p = await getPerformance(new Date());
  const withAvg = p.rows.filter((r) => r.perf.registered);
  const estimatedOnly = p.rows.filter((r) => !r.perf.registered && r.perf.estimated);

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow="Seguimiento académico"
        icon={<ActionIcon name="performance" className="size-4" />}
        title="Mi rendimiento"
        description="Solo calificaciones que tú registraste. Las estimadas y las pendientes de confirmar se muestran aparte."
      />
      <Flash ok={ok} />

      <div className="flex flex-wrap gap-3">
        <Link href="/rendimiento/registrar" className="inline-flex h-12 items-center rounded-xl bg-gold px-6 text-sm font-medium text-ink hover:bg-[#d2b47f]">
          Registrar calificación
        </Link>
        <Link href="/materias" className="inline-flex h-12 items-center rounded-xl border border-ivory/15 px-6 text-sm text-ivory hover:border-gold/60 hover:text-gold">
          Materias y expedientes
        </Link>
        <Link href="/rendimiento/reporte" className="inline-flex h-12 items-center rounded-xl border border-ivory/15 px-6 text-sm text-ivory hover:border-gold/60 hover:text-gold">
          Reporte semanal
        </Link>
      </div>

      <section aria-label="Resumen" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ivory/8 bg-ivory/8 md:grid-cols-4">
        <Stat label="Promedio general" value={p.overall ? p.overall.value.toFixed(1) : "—"} note={p.overall ? `${p.overall.subjects} materia${p.overall.subjects === 1 ? "" : "s"} con datos` : "Sin calificaciones registradas"} />
        <Stat label="Cumplimiento" value={p.completion !== null ? `${p.completion}%` : "—"} note={p.completion !== null ? "Completadas vs. vencidas" : "Aún no hay datos suficientes"} />
        <Stat label="Completadas" value={String(p.completed)} />
        <Stat label="Pendientes" value={String(p.open)} note={p.overdue ? `${p.overdue} vencida${p.overdue === 1 ? "" : "s"}` : undefined} />
      </section>

      {p.attention.length > 0 && (
        <section aria-labelledby="atencion" className="flex flex-col gap-3">
          <H2 id="atencion">Requieren atención</H2>
          <ul className="flex flex-col gap-2">
            {p.attention.map((r) => (
              <li key={r.id}>
                <Link href={`/materias/${r.slug}`} className="flex items-center gap-3 rounded-xl border border-red-400/25 bg-ink-soft p-4 hover:border-red-400/50">
                  <IconAlert className="size-5 shrink-0 text-red-300" />
                  <span className="flex-1 text-sm text-ivory">{r.name}</span>
                  <span className="text-xs text-red-200">{r.attentionReasons.join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="materias" className="flex flex-col gap-4">
        <H2 id="materias">Promedio registrado por materia</H2>
        {withAvg.length === 0 ? (
          <StateView kind="empty" title="Aún no hay datos suficientes" description="Registra tu primera calificación para ver el promedio por materia." />
        ) : (
          <>
            <SubjectBars
              rows={withAvg
                .sort((a, b) => b.perf.registered!.value - a.perf.registered!.value)
                .map((r) => ({
                  name: r.name,
                  value: r.perf.registered!.value,
                  href: `/materias/${r.slug}`,
                  note: r.perf.registered!.weightsIncomplete ? "ponderación incompleta" : r.perf.registered!.weighted ? "ponderado" : undefined,
                }))}
            />
            {p.best.length > 0 && <p className="text-xs text-mist">Mejor desempeño: {p.best.map((b) => b.name).join(", ")}.</p>}
            {withAvg.some((r) => r.perf.registered!.weightsIncomplete) && (
              <p className="text-xs text-mist">Algunas materias tienen ponderación incompleta: se usa el promedio simple.</p>
            )}
          </>
        )}
        {(estimatedOnly.length > 0 || p.rows.some((r) => r.perf.estimated && r.perf.registered)) && (
          <div className="rounded-xl border border-ivory/8 p-4">
            <p className="mb-2 text-xs tracking-[0.18em] text-mist uppercase">Con calificaciones estimadas (no oficiales)</p>
            <ul className="flex flex-col gap-1 text-sm">
              {p.rows.filter((r) => r.perf.estimated).map((r) => (
                <li key={r.id} className="flex justify-between gap-3 text-ivory/90">
                  <span>{r.name}</span>
                  <span className="tabular-nums text-mist">~{r.perf.estimated!.value.toFixed(1)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="evolucion" className="flex flex-col gap-3">
        <H2 id="evolucion">Evolución del promedio</H2>
        {p.evolution.length < 2 ? (
          <StateView kind="empty" title="Aún no hay datos suficientes" description="La evolución aparece cuando hay calificaciones registradas en al menos dos meses." />
        ) : (
          <EvolutionChart points={p.evolution} />
        )}
      </section>

      <section aria-labelledby="historial" className="flex flex-col gap-3">
        <H2 id="historial">Calificaciones{p.pendingConfirmation ? ` · ${p.pendingConfirmation} por confirmar` : ""}</H2>
        {p.grades.length === 0 ? (
          <p className="text-sm text-mist">No hay calificaciones registradas.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {p.grades.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-xl border border-ivory/8 bg-ink-soft py-3 pl-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-sm text-ivory">{g.title}</span>
                  <span className="text-xs text-mist">
                    {g.subjectName}{g.gradedOn ? ` · ${formatCalendarDate(g.gradedOn)}` : ""}{g.weight ? ` · ${g.weight}%` : ""}
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm tabular-nums text-ivory">{g.score}/{g.maxScore} <span className="text-mist">· {toTen(g).toFixed(1)}</span></span>
                  {g.source !== "registered" && <Badge tone={g.source === "estimated" ? "muted" : "gold"}>{GRADE_SOURCE_LABEL[g.source]}</Badge>}
                </div>
                <form action={deleteGradeAction.bind(null, g.id, "/rendimiento")}>
                  <button type="submit" className="h-11 px-3 text-xs text-mist hover:text-red-200" aria-label={`Quitar calificación ${g.title}`}>Quitar</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
