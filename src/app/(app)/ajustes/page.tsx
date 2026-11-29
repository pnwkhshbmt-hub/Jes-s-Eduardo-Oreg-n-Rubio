import type { Metadata } from "next";
import { PreferencesForm } from "@/components/features/preferences-form";
import { PageHeader } from "@/components/ui/page-header";
import { getPreferencesForOwner } from "@/services/insights";
import { countDevices, pushPublicKey } from "@/services/push";
import { PushSettings } from "@/components/features/push-settings";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const prefs = await getPreferencesForOwner();
  const devices = await countDevices();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="ORÉGON Intelligence" title="Ajustes" description="Recordatorios, resúmenes y tu tiempo disponible." />
      <div className="rounded-3xl border border-ivory/8 bg-ink-soft p-5 sm:p-8">
        <PreferencesForm initial={prefs} />
      </div>
      <section className="flex flex-col gap-4 rounded-3xl border border-ivory/8 bg-ink-soft p-5 sm:p-8">
        <h2 className="text-xs tracking-[0.18em] text-mist uppercase">Notificaciones en este dispositivo</h2>
        <PushSettings publicKey={pushPublicKey()} devices={devices} />
      </section>
      <p className="text-xs text-mist">Los avisos siempre aparecen también en el inicio.</p>
    </div>
  );
}
