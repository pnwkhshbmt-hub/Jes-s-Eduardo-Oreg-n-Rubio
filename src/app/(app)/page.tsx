import { connection } from "next/server";
import { ActionGrid } from "@/components/features/action-grid";
import Link from "next/link";
import { StateView } from "@/components/ui/state-view";
import { getDashboardSummary } from "@/services/overview";
import { getNotices, getRisks } from "@/services/insights";
import { markNoticeReadAction } from "@/actions/insights";
import { RiskList } from "@/components/features/risk-list";
import { IconBell } from "@/components/ui/icons";
import { timeRemaining } from "@/domain/assignments";
import { getCoreEnv } from "@/config/env";
import { formatLongDate, greetingFor } from "@/lib/dates/greeting";
import { requireOwner } from "@/lib/auth/session";

export default async function DashboardPage() {
  // El saludo depende de la hora actual: renderizar en cada petición.
  await connection();
  const owner = await requireOwner();
  const firstName = owner.name.trim().split(/\s+/)[0] ?? "";
  const { APP_TIMEZONE } = getCoreEnv();
  const now = new Date();
  const summary = await getDashboardSummary(now);
  const notices = await getNotices(now);
  const risks = (await getRisks(now)).filter((r) => r.severity !== "warning");
  const c = summary.counts;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-2 animate-rise">
        <span className="text-[0.65rem] tracking-[0.32em] text-mist uppercase first-letter:uppercase">
          {formatLongDate(now, APP_TIMEZONE)}
        </span>
        <h1 className="font-display text-4xl font-light text-ivory sm:text-5xl">
          {greetingFor(now, APP_TIMEZONE)}
          {firstName && (
            <>
              , <span className="text-gold">{firstName}</span>
            </>
          )}
          .
        </h1>
      </section>

      <section aria-labelledby="resumen" className="flex flex-col gap-3 animate-rise [animation-delay:60ms]">
        <h2 id="resumen" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">
          Resumen de pendientes
        </h2>
        {summary.total === 0 ? (
          <StateView kind="empty" title="Sin actividades registradas" description="Registra tu primer trabajo para ver aquí tus entregas." />
        ) : (
          <Link href="/pendientes" className="flex flex-col gap-4 rounded-2xl border border-ivory/8 bg-ink-soft p-5 hover:border-gold/30">
            <dl className="grid grid-cols-4 gap-2 text-center">
              {([
                ["Vencidas", c.overdue, "text-red-200"],
                ["Urgentes", c.urgent, "text-gold"],
                ["En proceso", c.in_progress, "text-ivory"],
                ["Próximas", c.upcoming, "text-ivory"],
              ] as const).map(([label, n, color]) => (
                <div key={label} className="flex flex-col-reverse justify-end gap-1">
                  <dt className="text-[0.58rem] leading-tight tracking-[0.08em] whitespace-nowrap text-mist uppercase">{label}</dt>
                  <dd className={`font-sans text-3xl font-extralight tabular-nums ${n ? color : "text-mist/60"}`}>{n}</dd>
                </div>
              ))}
            </dl>
            {summary.next.length > 0 ? (
              <ul className="flex flex-col gap-2 border-t border-ivory/8 pt-4">
                {summary.next.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-ivory">{a.title} <span className="text-xs text-mist">· {a.subjectName}</span></span>
                    <span className="shrink-0 text-xs text-mist">{a.dueAt ? timeRemaining(a.dueAt, a.dueHasTime, now, APP_TIMEZONE) : "Sin fecha"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-ivory/8 pt-4 text-sm text-mist">Todo al día: no hay actividades abiertas.</p>
            )}
          </Link>
        )}
      </section>

      {notices.length > 0 && (
        <section aria-labelledby="avisos" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 id="avisos" className="flex items-center gap-2 text-[0.65rem] tracking-[0.32em] text-mist uppercase">
              <IconBell className="size-4 text-gold" /> Avisos · {notices.length}
            </h2>
            <form action={markNoticeReadAction.bind(null, "all")}>
              <button type="submit" className="min-h-11 text-xs text-mist hover:text-ivory">Marcar todo como leído</button>
            </form>
          </div>
          <ul className="flex flex-col gap-2">
            {notices.slice(0, 4).map((n) => (
              <li key={n.id} className="flex items-center gap-2 rounded-xl border border-ivory/8 bg-ink-soft pl-4">
                <Link href={n.assignmentId ? `/pendientes/${n.assignmentId}` : "/pendientes"} className="min-w-0 flex-1 py-3">
                  <span className="block truncate text-sm text-ivory">{n.title}</span>
                  {n.body && <span className="text-xs text-mist">{n.body}</span>}
                </Link>
                <form action={markNoticeReadAction.bind(null, n.id)}>
                  <button type="submit" aria-label={`Marcar como leído: ${n.title}`} className="h-12 px-4 text-xs text-mist hover:text-ivory">Leído</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {risks.length > 0 && (
        <section aria-labelledby="riesgos" className="flex flex-col gap-3">
          <h2 id="riesgos" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Requiere tu atención</h2>
          <RiskList risks={risks} limit={2} />
        </section>
      )}

      <section aria-label="Acciones principales">
        <ActionGrid />
      </section>
    </div>
  );
}
