import { connection } from "next/server";
import { ActionGrid } from "@/components/features/action-grid";
import { StateView } from "@/components/ui/state-view";
import { getCoreEnv, getIntegrationStatus } from "@/config/env";
import { formatLongDate, greetingFor } from "@/lib/dates/greeting";

export default async function DashboardPage() {
  // El saludo depende de la hora actual: renderizar en cada petición.
  await connection();
  const { APP_TIMEZONE } = getCoreEnv();
  const now = new Date();
  const integrations = getIntegrationStatus();

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-2 animate-rise">
        <span className="text-[0.65rem] tracking-[0.32em] text-mist uppercase first-letter:uppercase">
          {formatLongDate(now, APP_TIMEZONE)}
        </span>
        <h1 className="font-display text-4xl font-light text-ivory sm:text-5xl">
          {greetingFor(now, APP_TIMEZONE)}, <span className="text-gold">Jesús</span>.
        </h1>
      </section>

      <section aria-labelledby="resumen" className="flex flex-col gap-3 animate-rise [animation-delay:60ms]">
        <h2 id="resumen" className="text-[0.65rem] tracking-[0.32em] text-mist uppercase">
          Resumen de pendientes
        </h2>
        {integrations.supabase ? (
          // Fase 4: aquí se mostrará el conteo real (urgentes, próximas, vencidas).
          <StateView kind="empty" title="Resumen en preparación" description="La consulta de pendientes se habilita en la Fase 4." />
        ) : (
          <StateView
            kind="empty"
            title="Sin información todavía"
            description="El resumen aparecerá cuando la base de datos esté conectada."
          />
        )}
      </section>

      <section aria-label="Acciones principales">
        <ActionGrid />
      </section>
    </div>
  );
}
