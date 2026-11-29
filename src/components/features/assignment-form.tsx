"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, SelectField, TextareaField } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { KIND_LABEL, PRIORITY_LABEL, STATUS_LABEL } from "@/domain/assignments";
import type { FormState } from "@/validation/form-data";
import { uploadFiles, type UploadOutcome } from "./upload-files";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

export interface AssignmentFormValues {
  title?: string;
  subjectId?: string;
  description?: string;
  kind?: string;
  priority?: string;
  status?: string;
  assignedOn?: string;
  dueDate?: string;
  dueTime?: string;
  points?: string;
}

export function AssignmentForm({
  action,
  subjects,
  initial,
  mode,
  storageEnabled,
  cancelHref,
}: {
  action: Action;
  subjects: { id: string; name: string }[];
  initial: AssignmentFormValues;
  mode: "create" | "edit";
  storageEnabled: boolean;
  cancelHref: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const files = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<{ done: number; total: number; results?: UploadOutcome[]; id?: string } | null>(null);
  const [showDetails, setShowDetails] = useState(mode === "edit");

  // Tras crear la actividad: subir adjuntos (si hay) y abrir su detalle.
  useEffect(() => {
    if (state.status !== "success" || !state.id) return;
    const id = state.id;
    const selected = Array.from(files.current?.files ?? []);
    if (selected.length === 0) {
      router.push(`/pendientes/${id}?ok=registrada`);
      return;
    }
    let cancelled = false;
    setUpload({ done: 0, total: selected.length, id });
    uploadFiles(id, selected, (done, total) => !cancelled && setUpload({ done, total, id })).then((results) => {
      if (cancelled) return;
      if (results.every((r) => r.ok)) router.push(`/pendientes/${id}?ok=registrada`);
      else setUpload({ done: selected.length, total: selected.length, results, id });
    });
    return () => {
      cancelled = true;
    };
  }, [state, router]);

  const v = { ...initial, ...state.values };
  const e = state.fieldErrors ?? {};
  const busy = pending || (upload !== null && !upload.results);

  if (upload?.results) {
    const failed = upload.results.filter((r) => !r.ok);
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-ivory/8 bg-ink-soft p-6" role="status">
        <p className="text-ivory">La actividad se registró, pero {failed.length === 1 ? "un archivo no se adjuntó" : `${failed.length} archivos no se adjuntaron`}:</p>
        <ul className="flex flex-col gap-1 text-sm text-mist">
          {failed.map((f) => (
            <li key={f.name}>
              <span className="text-ivory">{f.name}</span> — {f.error}
            </li>
          ))}
        </ul>
        <Link href={`/pendientes/${upload.id}`} className="text-sm text-gold underline-offset-4 hover:underline">
          Abrir la actividad e intentar de nuevo
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Field label="Actividad" name="title" defaultValue={v.title} error={e.title} required maxLength={200} placeholder="Ej. Trabajo de ecuaciones" autoComplete="off" />

      <SelectField label="Materia" name="subjectId" defaultValue={v.subjectId ?? ""} error={e.subjectId} required>
        <option value="" disabled>
          Selecciona la materia
        </option>
        {subjects.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </SelectField>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Entrega" name="dueDate" type="date" defaultValue={v.dueDate} error={e.dueDate} />
        <Field label="Hora" name="dueTime" type="time" defaultValue={v.dueTime} error={e.dueTime} hint="Opcional" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Prioridad" name="priority" defaultValue={v.priority ?? "medium"} error={e.priority}>
          {Object.entries(PRIORITY_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </SelectField>
        <Field label="Puntos (opcional)" name="points" inputMode="decimal" defaultValue={v.points} error={e.points} placeholder="—" />
      </div>

      {storageEnabled ? (
        mode === "create" && (
          <label className="flex flex-col gap-2">
            <span className="text-xs tracking-[0.18em] text-mist uppercase">Fotografía o archivo (opcional)</span>
            <input
              ref={files}
              type="file"
              name="files"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.heic,.heif"
              className="rounded-xl border border-dashed border-ivory/15 bg-ink p-4 text-sm text-mist file:mr-3 file:rounded-lg file:border-0 file:bg-ink-soft file:px-3 file:py-2 file:text-ivory"
            />
            <span className="text-xs text-mist/80">Se guarda el original, sin modificarlo. Máximo 15 MB por archivo.</span>
          </label>
        )
      ) : (
        mode === "create" && <p className="text-xs text-mist">Los archivos adjuntos se habilitan cuando se configure Supabase Storage.</p>
      )}

      {!showDetails ? (
        <button type="button" onClick={() => setShowDetails(true)} className="self-start text-sm text-gold underline-offset-4 hover:underline">
          Agregar descripción, tipo, estado o fecha de asignación
        </button>
      ) : (
        <div className="flex flex-col gap-5">
          <TextareaField label="Descripción" name="description" defaultValue={v.description} error={e.description} maxLength={10000} />
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Tipo" name="kind" defaultValue={v.kind ?? "task"} error={e.kind}>
              {Object.entries(KIND_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </SelectField>
            <SelectField label="Estado" name="status" defaultValue={v.status ?? "pending"} error={e.status}>
              {Object.entries(STATUS_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </SelectField>
          </div>
          <Field label="Asignada el" name="assignedOn" type="date" defaultValue={v.assignedOn} error={e.assignedOn} />
        </div>
      )}
      {/* Si los detalles están ocultos, se envían los valores actuales sin cambios. */}
      {!showDetails && (
        <>
          <input type="hidden" name="kind" value={v.kind ?? "task"} />
          <input type="hidden" name="status" value={v.status ?? "pending"} />
          <input type="hidden" name="assignedOn" value={v.assignedOn ?? ""} />
          <input type="hidden" name="description" value={v.description ?? ""} />
        </>
      )}

      <FormMessage status={state.status} message={upload ? `Subiendo archivos… ${upload.done}/${upload.total}` : state.message} />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className="inline-flex h-12 items-center justify-center rounded-xl px-6 text-sm text-mist hover:text-ivory">
          Cancelar
        </Link>
        <Button type="submit" disabled={busy} className="sm:min-w-48">
          {busy ? "Guardando…" : mode === "create" ? "Registrar actividad" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
