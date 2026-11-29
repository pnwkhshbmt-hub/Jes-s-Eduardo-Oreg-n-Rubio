import type { Metadata } from "next";
import { BackLink } from "@/components/ui/back-link";
import { PrintButton } from "@/components/features/print-button";
import { getCoreEnv } from "@/config/env";
import { formatCalendarDate, formatDue } from "@/domain/dates";
import { GRADE_SOURCE_LABEL, type GradeSource } from "@/domain/grades";
import { getWeeklyReport } from "@/services/insights";

export const metadata: Metadata = { title: "Reporte semanal" };

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="text-[0.65rem] tracking-[0.32em] text-mist uppercase print:text-black">{children}</h2>;

export default async function ReportPage() {
  const now = new Date();
  const tz = getCoreEnv().APP_TIMEZONE;
  const r = await getWeeklyReport(now);

  return (
    <article className="flex flex-col gap-8 print:gap-5 print:text-black">
      <div className="flex items-center justify-between print:hidden">
        <BackLink href="/rendimiento" label="Mi rendimiento" />
        <PrintButton />
      </div>
      <header className="flex flex-col gap-1">
        <span className="text-[0.65rem] tracking-[0.32em] text-gold uppercase">ORÉGON Intelligence · Reporte semanal</span>
        <h1 className="font-display text-4xl font-light text-ivory print:text-black">Del {formatCalendarDate(r.from)} al {formatCalendarDate(r.to)}</h1>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-ivory/8 bg-ivory/8 sm:grid-cols-4 print:border-black/20">
        {[
          ["Completadas (7 días)", String(r.completed.length)],
          ["Próximas (7 días)", String(r.upcoming.length)],
          ["Vencidas", String(r.overdue.length)],
          ["Promedio general", r.overall ? r.overall.value.toFixed(1) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse gap-1 bg-ink-soft p-4 print:bg-white">
            <dt className="text-[0.62rem] tracking-[0.2em] text-mist uppercase">{k}</dt>
            <dd className="text-3xl font-extralight tabular-nums text-ivory print:text-black">{v}</dd>
          </div>
        ))}
      </dl>

      {r.risks.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Riesgos</H2>
          <ul className="flex flex-col gap-1 text-sm">{r.risks.map((x, i) => <li key={i}>• {x.title} — <span className="text-mist">{x.detail}</span></li>)}</ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <H2>Próximas entregas</H2>
        {r.upcoming.length ? (
          <ul className="flex flex-col gap-1 text-sm">{r.upcoming.map((a) => <li key={a.id}>• {a.title} <span className="text-mist">— {a.subjectName}, {formatDue(a.dueAt, a.dueHasTime, tz)}</span></li>)}</ul>
        ) : <p className="text-sm text-mist">Sin entregas registradas para los próximos 7 días.</p>}
      </section>

      {r.overdue.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Vencidas</H2>
          <ul className="flex flex-col gap-1 text-sm">{r.overdue.map((a) => <li key={a.id}>• {a.title} <span className="text-mist">— {a.subjectName}, venció {formatDue(a.dueAt, false, tz)}</span></li>)}</ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <H2>Completadas en el periodo</H2>
        {r.completed.length ? (
          <ul className="flex flex-col gap-1 text-sm">{r.completed.map((a, i) => <li key={i}>• {a.title} <span className="text-mist">— {a.subjectName}</span></li>)}</ul>
        ) : <p className="text-sm text-mist">Ninguna.</p>}
      </section>

      <section className="flex flex-col gap-2">
        <H2>Calificaciones del periodo</H2>
        {r.gradesInPeriod.length ? (
          <ul className="flex flex-col gap-1 text-sm">{r.gradesInPeriod.map((g, i) => <li key={i}>• {g.title} <span className="text-mist">— {g.subjectName}: {g.score}/{g.maxScore}{g.source !== "registered" ? ` (${GRADE_SOURCE_LABEL[g.source as GradeSource].toLowerCase()})` : ""}</span></li>)}</ul>
        ) : <p className="text-sm text-mist">Sin calificaciones registradas en el periodo.</p>}
      </section>

      <section className="flex flex-col gap-2">
        <H2>Por materia</H2>
        {r.subjects.length ? (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-mist"><tr><th className="py-1 font-normal">Materia</th><th className="py-1 text-right font-normal">Promedio</th><th className="py-1 text-right font-normal">Abiertas</th><th className="py-1 text-right font-normal">Vencidas</th></tr></thead>
            <tbody>{r.subjects.map((s) => <tr key={s.name} className="border-t border-ivory/8 print:border-black/10"><td className="py-1.5">{s.name}</td><td className="text-right tabular-nums">{s.average?.toFixed(1) ?? "—"}</td><td className="text-right tabular-nums">{s.open}</td><td className="text-right tabular-nums">{s.overdue}</td></tr>)}</tbody>
          </table>
        ) : <p className="text-sm text-mist">Aún no hay datos suficientes.</p>}
        {r.completion !== null && <p className="text-xs text-mist">Cumplimiento general: {r.completion}% (completadas vs. vencidas).</p>}
      </section>
      <p className="text-[0.65rem] text-mist">Solo datos registrados. Promedios con calificaciones registradas (sin estimadas).</p>
    </article>
  );
}
