import { IconCheck } from "./icons";

const MESSAGES: Record<string, string> = {
  actualizada: "Actividad actualizada.",
  eliminada: "Actividad eliminada.",
  calificada: "Calificación registrada.",
  calificacion: "Calificación registrada.",
  registrada: "Actividad registrada.",
};

/** Confirmación de una operación tras redirección (?ok=clave). Solo claves conocidas. */
export function Flash({ ok }: { ok?: string | string[] }) {
  const key = Array.isArray(ok) ? ok[0] : ok;
  const text = key ? MESSAGES[key] : undefined;
  if (!text) return null;
  return (
    <div role="status" className="flex items-center gap-2 rounded-xl border border-gold/30 bg-gold/8 px-4 py-3 text-sm text-ivory animate-rise">
      <IconCheck className="size-4 text-gold" />
      {text}
    </div>
  );
}
