/** Convierte FormData en objeto plano: cadenas vacías → undefined, recortadas. */
export function formToObject(form: FormData, keys: readonly string[]): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of keys) {
    const v = form.get(k);
    out[k] = typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
  }
  return out;
}

/** Errores de Zod → primer mensaje por campo. */
export function fieldErrors(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

/** Estado común de los formularios con useActionState. */
export interface FormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | undefined>;
  /** Identificador creado (p. ej. para subir adjuntos después). */
  id?: string;
}
