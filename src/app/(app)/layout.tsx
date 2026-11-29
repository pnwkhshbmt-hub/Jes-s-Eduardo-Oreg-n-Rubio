import { AppHeader } from "@/components/layout/app-header";
import { PrimaryNav } from "@/components/layout/primary-nav";

/**
 * Área de la aplicación. En la Fase 3 este layout verificará la sesión del
 * propietario en el servidor (además de proxy.ts) antes de renderizar.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col md:pl-24">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-10 md:pt-12 md:pb-16">
        {children}
      </main>
      <PrimaryNav />
    </div>
  );
}
