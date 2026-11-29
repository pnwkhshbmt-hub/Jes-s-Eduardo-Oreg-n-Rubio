import { AppHeader } from "@/components/layout/app-header";
import { PrimaryNav } from "@/components/layout/primary-nav";
import { requireOwner } from "@/lib/auth/session";

/**
 * Área protegida. Verifica la sesión en el servidor antes de renderizar
 * (además del proxy). Sin sesión válida → /acceso.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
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
