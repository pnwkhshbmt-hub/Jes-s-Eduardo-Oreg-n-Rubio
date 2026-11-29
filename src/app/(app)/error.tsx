"use client";

import { Button } from "@/components/ui/button";
import { StateView } from "@/components/ui/state-view";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StateView
      kind="error"
      title="Algo no salió como esperábamos"
      description="La operación no se completó. Ningún dato se modificó."
      action={
        <Button variant="ghost" onClick={reset}>
          Reintentar
        </Button>
      }
    />
  );
}
