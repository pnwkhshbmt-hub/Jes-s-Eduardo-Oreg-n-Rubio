"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { FormState } from "@/validation/form-data";

/** Eliminación en dos pasos: nada se borra sin una confirmación explícita. */
export function ConfirmDelete({
  label,
  question,
  onConfirm,
}: {
  label: string;
  question: string;
  onConfirm: () => Promise<FormState | void>;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (!asking) {
    return (
      <Button variant="ghost" type="button" onClick={() => setAsking(true)} className="border-red-400/30 text-red-200 hover:border-red-400/60 hover:text-red-100">
        {label}
      </Button>
    );
  }
  return (
    <div role="alertdialog" aria-label={question} className="flex flex-col gap-3 rounded-2xl border border-red-400/30 bg-red-400/5 p-4">
      <p className="text-sm text-ivory">{question}</p>
      <FormMessage status={error ? "error" : "idle"} message={error} />
      <div className="flex gap-3">
        <Button variant="ghost" type="button" onClick={() => setAsking(false)} disabled={pending}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={pending}
          className="bg-red-300 text-ink hover:bg-red-200"
          onClick={() =>
            start(async () => {
              const r = await onConfirm();
              if (r && r.status === "error") setError(r.message);
            })
          }
        >
          {pending ? "Eliminando…" : "Sí, eliminar"}
        </Button>
      </div>
    </div>
  );
}
