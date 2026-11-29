"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createGradeAction } from "@/actions/grades";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { GRADE_SOURCE_LABEL } from "@/domain/grades";
import type { FormState } from "@/validation/form-data";

export function GradeForm({
  subjects,
  initial,
  assignment,
  cancelHref,
}: {
  subjects: { id: string; name: string }[];
  initial: Record<string, string | undefined>;
  assignment?: { id: string; title: string };
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState(createGradeAction, { status: "idle" } as FormState);
  const v = { ...initial, ...state.values };
  const e = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {assignment ? (
        <>
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <input type="hidden" name="subjectId" value={v.subjectId} />
          <p className="text-sm text-mist">Actividad: <span className="text-ivory">{assignment.title}</span></p>
        </>
      ) : (
        <SelectField label="Materia" name="subjectId" defaultValue={v.subjectId ?? ""} error={e.subjectId}>
          <option value="" disabled>Selecciona la materia</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </SelectField>
      )}
      <Field label="Concepto" name="title" defaultValue={v.title} error={e.title} placeholder="Ej. Examen parcial 1" maxLength={200} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calificación" name="score" inputMode="decimal" defaultValue={v.score} error={e.score} />
        <Field label="Sobre" name="maxScore" inputMode="decimal" defaultValue={v.maxScore ?? "10"} error={e.maxScore} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Tipo" name="source" defaultValue={v.source ?? "registered"} error={e.source} hint="Las estimadas no cuentan en el promedio oficial.">
          {Object.entries(GRADE_SOURCE_LABEL).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </SelectField>
        <Field label="Ponderación % (opcional)" name="weight" inputMode="decimal" defaultValue={v.weight} error={e.weight} placeholder="—" />
      </div>
      <Field label="Fecha" name="gradedOn" type="date" defaultValue={v.gradedOn} error={e.gradedOn} />
      <FormMessage status={state.status} message={state.message} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className="inline-flex h-12 items-center justify-center rounded-xl px-6 text-sm text-mist hover:text-ivory">Cancelar</Link>
        <Button type="submit" disabled={pending} className="sm:min-w-48">{pending ? "Guardando…" : "Registrar calificación"}</Button>
      </div>
    </form>
  );
}
