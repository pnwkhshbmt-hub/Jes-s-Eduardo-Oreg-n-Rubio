import type { Metadata } from "next";
import { connection } from "next/server";
import { OregonMark } from "@/components/brand/marks";
import { SetupWizard } from "@/components/features/setup-wizard";
import { setupEnabled } from "@/services/setup";

export const metadata: Metadata = { title: "Configuración inicial" };

/** Configuración inicial sin terminal. Protegida por SETUP_TOKEN. */
export default async function SetupPage() {
  await connection();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-8 px-5 py-[max(2.5rem,env(safe-area-inset-top))]">
      <header className="flex flex-col items-center gap-4 text-center">
        <OregonMark className="size-12 text-ivory" />
        <h1 className="font-display text-3xl font-light text-ivory">Configuración inicial</h1>
        <p className="text-sm text-mist">Prepara tu base de datos y crea tu cuenta. Solo se hace una vez.</p>
      </header>
      {setupEnabled() ? (
        <SetupWizard />
      ) : (
        <p className="rounded-2xl border border-ivory/10 p-5 text-center text-sm text-mist">La configuración inicial no está habilitada en este servidor.</p>
      )}
    </main>
  );
}
