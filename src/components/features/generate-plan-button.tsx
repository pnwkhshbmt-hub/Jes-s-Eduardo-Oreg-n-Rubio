"use client";

import { useActionState } from "react";
import { generatePlanAction } from "@/actions/insights";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import type { FormState } from "@/validation/form-data";

export function GeneratePlanButton({ scope, label, variant = "primary" }: { scope: "daily" | "weekly"; label: string; variant?: "primary" | "ghost" }) {
  const [state, action, pending] = useActionState(async () => generatePlanAction(scope), { status: "idle" } as FormState);
  return (
    <form action={action} className="flex flex-col gap-2">
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? "Analizando…" : label}
      </Button>
      {state.status === "error" && <FormMessage status="error" message={state.message} />}
    </form>
  );
}
