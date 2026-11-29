"use client";

import { useActionState } from "react";
import { createSubjectAction } from "@/actions/subjects";
import { Button } from "@/components/ui/button";
import { Field, TextareaField } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import type { FormState } from "@/validation/form-data";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;
const idle: FormState = { status: "idle" };

export function CreateSubjectForm() {
  const [state, action, pending] = useActionState(createSubjectAction, idle);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <Field label="Nueva materia" name="name" defaultValue={state.values?.name} error={state.fieldErrors?.name} maxLength={120} />
        </div>
        <Button type="submit" variant="ghost" disabled={pending}>Agregar</Button>
      </div>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}

export function RenameSubjectForm({ action, name }: { action: Action; name: string }) {
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <Field label="Nombre de la materia" name="name" defaultValue={name} error={state.fieldErrors?.name} maxLength={120} />
        </div>
        <Button type="submit" variant="ghost" disabled={pending}>Guardar</Button>
      </div>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}

export function NotesForm({ action, notes }: { action: Action; notes: string }) {
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <TextareaField label="Observaciones" name="notes" defaultValue={notes} error={state.fieldErrors?.notes} maxLength={5000} placeholder="Criterios de evaluación, nombre del profesor, fechas importantes…" />
      <div className="flex items-center justify-between gap-3">
        <FormMessage status={state.status} message={state.message} />
        <Button type="submit" variant="ghost" disabled={pending}>Guardar</Button>
      </div>
    </form>
  );
}
