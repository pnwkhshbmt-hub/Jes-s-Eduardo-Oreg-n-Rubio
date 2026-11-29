import Link from "next/link";
import { StateView } from "@/components/ui/state-view";

/**
 * Estado honesto para módulos cuya lógica aún no está conectada.
 * Indica en qué fase se habilita, sin simular datos ni controles.
 */
export function ModuleUnavailable({ reason }: { reason: string }) {
  return (
    <StateView
      kind="empty"
      className="animate-rise [animation-delay:120ms]"
      title="Este módulo aún no está activo"
      description={reason}
      action={
        <Link href="/" className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline">
          Volver al inicio
        </Link>
      }
    />
  );
}
