import type { Metadata } from "next";
import { PreferencesForm } from "@/components/features/preferences-form";
import { PageHeader } from "@/components/ui/page-header";
import { getPreferencesForOwner } from "@/services/insights";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const prefs = await getPreferencesForOwner();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="ORÉGON Intelligence" title="Ajustes" description="Recordatorios, resúmenes y tu tiempo disponible." />
      <div className="rounded-3xl border border-ivory/8 bg-ink-soft p-5 sm:p-8">
        <PreferencesForm initial={prefs} />
      </div>
      <p className="text-xs text-mist">Los avisos aparecen en el inicio. Las notificaciones push en el iPhone llegan con la instalación de la aplicación (Fase 7).</p>
    </div>
  );
}
