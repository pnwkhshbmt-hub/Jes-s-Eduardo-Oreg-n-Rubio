import type { Metadata } from "next";
import { OregonMark } from "@/components/brand/marks";
import { RetryButton } from "@/components/features/retry-button";

export const metadata: Metadata = { title: "Sin conexión" };

/**
 * Página pública y estática (sin datos académicos). El service worker la
 * muestra cuando no hay red y la página pedida no se guardó antes.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <OregonMark className="size-14 text-ivory" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-light text-ivory">Sin conexión</h1>
        <p className="max-w-sm text-sm leading-relaxed text-mist">
          Esta sección no está guardada en el dispositivo. Puedes consultar el inicio, tus pendientes y tu rendimiento tal como los viste por última vez. Para registrar o modificar algo, se necesita conexión.
        </p>
      </div>
      {/* Enlaces normales a propósito: sin conexión, una navegación completa
          permite que el service worker entregue la copia guardada. */}
      {/* eslint-disable @next/next/no-html-link-for-pages */}
      <nav className="flex flex-wrap justify-center gap-3 text-sm">
        <a href="/" className="rounded-xl border border-ivory/15 px-4 py-3 text-ivory">Inicio</a>
        <a href="/pendientes" className="rounded-xl border border-ivory/15 px-4 py-3 text-ivory">Mis pendientes</a>
        <a href="/rendimiento" className="rounded-xl border border-ivory/15 px-4 py-3 text-ivory">Mi rendimiento</a>
      </nav>
      {/* eslint-enable @next/next/no-html-link-for-pages */}
      <RetryButton />
    </main>
  );
}
