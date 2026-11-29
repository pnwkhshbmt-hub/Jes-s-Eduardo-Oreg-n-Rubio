import { IconAlert, IconCheck } from "./icons";

/** Mensaje de resultado de un formulario, anunciado a lectores de pantalla. */
export function FormMessage({ status, message }: { status: "idle" | "error" | "success"; message?: string }) {
  return (
    <p aria-live="polite" className="min-h-5 text-sm">
      {message && (
        <span className={`flex items-start gap-2 ${status === "error" ? "text-red-200" : "text-ivory"}`}>
          {status === "error" ? (
            <IconAlert className="mt-0.5 size-4 shrink-0 text-red-300" />
          ) : (
            <IconCheck className="mt-0.5 size-4 shrink-0 text-gold" />
          )}
          {message}
        </span>
      )}
    </p>
  );
}
