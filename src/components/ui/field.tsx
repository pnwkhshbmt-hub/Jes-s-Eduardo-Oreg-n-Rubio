import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string;
}

/** Campo con etiqueta visible, error accesible y tamaño táctil ≥ 48 px. */
export function Field({ label, name, error, className, ...props }: FieldProps) {
  const errorId = error ? `${name}-error` : undefined;
  return (
    <label className="flex flex-col gap-2">
      <span className="text-xs tracking-[0.18em] text-mist uppercase">{label}</span>
      <input
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(
          // 16 px evita el zoom automático de Safari en iOS al enfocar.
          "h-12 rounded-xl border bg-ink px-4 text-base text-ivory placeholder:text-mist/60",
          "transition-colors duration-200 outline-none focus:border-gold/70",
          error ? "border-red-400/60" : "border-ivory/12",
          className,
        )}
        {...props}
      />
      {error && (
        <span id={errorId} className="text-xs text-red-300">
          {error}
        </span>
      )}
    </label>
  );
}
