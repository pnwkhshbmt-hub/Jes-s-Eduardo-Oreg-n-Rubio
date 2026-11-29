"use client";

import { useSyncExternalStore } from "react";
import { IconOffline } from "@/components/ui/icons";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Indicador de conexión. Solo aparece cuando el dispositivo está sin red;
 * en el servidor se asume conectado para no mostrar un falso aviso.
 */
export function ConnectionStatus() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  if (online) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-full border border-ivory/10 bg-ink-soft px-3 py-1.5 text-[0.7rem] text-mist"
    >
      <IconOffline className="size-4" />
      Sin conexión · vista guardada
    </div>
  );
}
