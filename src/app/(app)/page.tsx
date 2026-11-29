import { connection } from "next/server";
import { ActionGrid } from "@/components/features/action-grid";
import { StateView } from "@/components/ui/state-view";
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
        {/* Fase 4: conteo real de urgentes, próximas y vencidas. */}
        <StateView
          kind="empty"
          title="Sin información todavía"
          description="El resumen de pendientes se habilita con el registro de actividades (Fase 4)."
        />
      </section>

      <section aria-label="Acciones principales">
        <ActionGrid />
      </section>
    </div>
  );
}
