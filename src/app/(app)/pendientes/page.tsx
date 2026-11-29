import type { Metadata } from "next";
import Link from "next/link";
import { AssignmentCard } from "@/components/features/assignment-card";
import { ActionIcon } from "@/components/ui/action-icon";
import { Flash } from "@/components/ui/flash";
import { PageHeader } from "@/components/ui/page-header";
import { StateView } from "@/components/ui/state-view";
import { getCoreEnv } from "@/config/env";
import { BUCKET_LABEL, BUCKET_ORDER } from "@/domain/assignments";
import { getPendingOverview } from "@/services/overview";
import { getRisks } from "@/services/insights";
import { RiskList } from "@/components/features/risk-list";

export const metadata: Metadata = { title: "Mis pendientes" };

export default async function PendingPage({ searchParams }: PageProps<"/pendientes">) {
  const { ok } = await searchParams;
  const now = new Date();
  const tz = getCoreEnv().APP_TIMEZONE;
  const groups = await getPendingOverview(now);
  // Vencidas y urgentes ya se ven en sus secciones: aquí solo lo que aporta información nueva.
  const risks = (await getRisks(now)).filter((r) => r.kind !== "overdue" && r.kind !== "due_soon");
  const total = BUCKET_ORDER.reduce((n, b) => n + groups[b].length, 0);
  const open = total - groups.completed.length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Organizado por urgencia"
        icon={<ActionIcon name="pending" className="size-4" />}
        title="Mis pendientes"
        description={
          total === 0
            ? undefined
            : open === 0
              ? "No tienes actividades abiertas."
              : `${open} ${open === 1 ? "actividad abierta" : "actividades abiertas"}${groups.overdue.length ? `, ${groups.overdue.length} vencida${groups.overdue.length === 1 ? "" : "s"}` : ""}.`
        }
      />
      <Flash ok={ok} />
      {total > 0 && (
        <div className="flex flex-wrap gap-3">
          <Link href="/pendientes/plan" className="inline-flex h-12 items-center rounded-xl bg-gold px-6 text-sm font-medium text-ink hover:bg-[#d2b47f]">Planificar</Link>
          <Link href="/agregar" className="inline-flex h-12 items-center rounded-xl border border-ivory/15 px-6 text-sm text-ivory hover:border-gold/60 hover:text-gold">Agregar trabajo</Link>
        </div>
      )}
      {risks.length > 0 && (
        <section aria-labelledby="riesgos" className="flex flex-col gap-3">
          <h2 id="riesgos" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">Riesgos detectados · {risks.length}</h2>
          <RiskList risks={risks} limit={5} />
        </section>
      )}

      {total === 0 ? (
        <StateView
          kind="empty"
          title="Aún no hay actividades registradas"
          description="Registra tu primer trabajo y aparecerá aquí, ordenado por fecha de entrega."
          action={
            <Link href="/agregar" className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline">
              Agregar trabajo
            </Link>
          }
        />
      ) : (
        BUCKET_ORDER.filter((b) => groups[b].length > 0).map((b) =>
          b === "completed" ? (
            <details key={b} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[0.65rem] tracking-[0.32em] text-mist uppercase">
                {BUCKET_LABEL[b]} · {groups[b].length}
                <span className="text-xs tracking-normal normal-case group-open:hidden">Mostrar</span>
              </summary>
              <ul className="mt-3 flex flex-col gap-2">
                {groups[b].map((a) => (
                  <AssignmentCard key={a.id} a={a} now={now} tz={tz} />
                ))}
              </ul>
            </details>
          ) : (
            <section key={b} aria-labelledby={`b-${b}`} className="flex flex-col gap-3">
              <h2 id={`b-${b}`} className={`text-[0.65rem] tracking-[0.32em] uppercase ${b === "overdue" ? "text-red-200" : b === "urgent" ? "text-gold" : "text-mist"}`}>
                {BUCKET_LABEL[b]} · {groups[b].length}
              </h2>
              <ul className="flex flex-col gap-2">
                {groups[b].map((a) => (
                  <AssignmentCard key={a.id} a={a} now={now} tz={tz} />
                ))}
              </ul>
            </section>
          ),
        )
      )}
    </div>
  );
}
