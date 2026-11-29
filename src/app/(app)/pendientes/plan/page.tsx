import type { Metadata } from "next";
import Link from "next/link";
import { moveSessionAction, removeSessionAction, setPlanStatusAction, setSessionStatusAction } from "@/actions/insights";
import { GeneratePlanButton } from "@/components/features/generate-plan-button";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { addDays } from "@/domain/dates";
import type { StoredPlan } from "@/data/plans";
import { getActivePlans } from "@/services/insights";

export const metadata: Metadata = { title: "Planificación" };

const STATUS = { proposed: "Propuesta", accepted: "Aceptado", modified: "Aceptado con cambios", rejected: "Rechazado" } as const;
const WEEKDAY = new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" });
const dayLabel = (d: string) => WEEKDAY.format(new Date(`${d}T12:00:00Z`));

function Plan({ plan }: { plan: StoredPlan }) {
  const dates = Array.from({ length: plan.scope === "daily" ? 1 : 7 }, (_, i) => addDays(plan.startsOn, i));
  const active = plan.status !== "proposed";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={active ? "gold" : "neutral"}>{STATUS[plan.status]}</Badge>
        {plan.summary && <span className="text-xs text-mist">{plan.summary}</span>}
      </div>
      {dates.map((date) => {
        const sessions = plan.sessions.filter((s) => s.scheduledOn === date);
        if (plan.scope === "weekly" && sessions.length === 0) return null;
        return (
          <section key={date} className="flex flex-col gap-2">
            {plan.scope === "weekly" && <h3 className="text-[0.65rem] tracking-[0.24em] text-mist uppercase first-letter:uppercase">{dayLabel(date)}</h3>}
            {sessions.length === 0 && <p className="text-sm text-mist">Nada planificado.</p>}
            <ul className="flex flex-col gap-2">
              {sessions.map((s, i) => (
                <li key={s.id} className={`flex flex-col gap-2 rounded-xl border border-ivory/8 bg-ink-soft p-3 ${s.status !== "planned" ? "opacity-60" : ""}`}>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 w-5 shrink-0 text-xs text-mist tabular-nums">{i + 1}.</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      {s.assignmentId ? (
                        <Link href={`/pendientes/${s.assignmentId}`} className={`text-sm text-ivory hover:text-gold ${s.status === "done" ? "line-through" : ""}`}>{s.title}</Link>
                      ) : (
                        <span className="text-sm text-mist">{s.title}</span>
                      )}
                      <span className="text-xs text-mist">
                        {[s.subjectName, s.note, s.durationMinutes ? `~${s.durationMinutes} min (estimado)` : null, s.status === "done" ? "Hecho" : s.status === "skipped" ? "Omitido" : null, s.assignmentStatus === "completed" ? "Actividad completada" : null].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-8">
                    {active && s.status === "planned" && (
                      <>
                        <form action={setSessionStatusAction.bind(null, s.id, "done")}><button className="min-h-10 rounded-lg border border-gold/30 px-3 text-xs text-gold hover:bg-gold/10">Hecho</button></form>
                        <form action={setSessionStatusAction.bind(null, s.id, "skipped")}><button className="min-h-10 rounded-lg px-3 text-xs text-mist hover:text-ivory">Omitir</button></form>
                      </>
                    )}
                    {active && s.status !== "planned" && (
                      <form action={setSessionStatusAction.bind(null, s.id, "planned")}><button className="min-h-10 rounded-lg px-3 text-xs text-mist hover:text-ivory">Deshacer</button></form>
                    )}
                    {plan.scope === "weekly" && s.status === "planned" && (
                      <form action={moveSessionAction.bind(null, s.id)} className="flex items-center gap-1">
                        <label className="sr-only" htmlFor={`d-${s.id}`}>Mover a</label>
                        <select id={`d-${s.id}`} name="date" defaultValue={s.scheduledOn} className="min-h-10 rounded-lg border border-ivory/12 bg-ink px-2 text-xs text-ivory">
                          {dates.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
                        </select>
                        <button className="min-h-10 rounded-lg px-2 text-xs text-mist hover:text-ivory">Mover</button>
                      </form>
                    )}
                    {s.status === "planned" && (
                      <form action={removeSessionAction.bind(null, s.id)}><button className="min-h-10 rounded-lg px-2 text-xs text-mist hover:text-red-200">Quitar del plan</button></form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="flex flex-wrap gap-2">
        {plan.status === "proposed" && (
          <form action={setPlanStatusAction.bind(null, plan.id, "accepted")}><Button type="submit">Aceptar plan</Button></form>
        )}
        <form action={setPlanStatusAction.bind(null, plan.id, "rejected")}><Button type="submit" variant="ghost">{plan.status === "proposed" ? "Rechazar" : "Descartar plan"}</Button></form>
      </div>
    </div>
  );
}

export default async function PlanPage() {
  const now = new Date();
  const { daily, weekly, prefs } = await getActivePlans(now);

  return (
    <div className="flex flex-col gap-10">
      <BackLink href="/pendientes" label="Mis pendientes" />
      <PageHeader
        eyebrow="Planificación"
        title="Mi plan"
        description="RUBIO propone un orden de trabajo con tus entregas reales. Tú decides: acepta, ajusta o rechaza."
      />
      {!prefs.studyMinutes && (
        <p className="rounded-xl border border-ivory/8 p-4 text-sm text-mist">
          Sin tu disponibilidad el plan no asigna horarios ni duraciones. Puedes registrarla en{" "}
          <Link href="/ajustes" className="text-gold underline-offset-4 hover:underline">Ajustes</Link>.
        </p>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Hoy</h2>
        {daily ? <Plan plan={daily} /> : <GeneratePlanButton scope="daily" label="Organizar mi día" />}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Próximos 7 días</h2>
        {weekly ? <Plan plan={weekly} /> : <GeneratePlanButton scope="weekly" label="Planificar la semana" variant="ghost" />}
      </section>
      <p className="text-xs text-mist">Las duraciones, si aparecen, son estimaciones por tipo de actividad, no tiempos reales.</p>
    </div>
  );
}
