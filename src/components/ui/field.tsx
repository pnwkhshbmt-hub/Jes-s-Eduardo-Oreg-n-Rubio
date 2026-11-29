import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
}

export const controlClass = (error?: string) =>
  cn(
    // 16 px evita el zoom automático de Safari en iOS al enfocar.
    "w-full rounded-xl border bg-ink px-4 text-base text-ivory placeholder:text-mist/60",
    "transition-colors duration-200 outline-none focus:border-gold/70",
    error ? "border-red-400/60" : "border-ivory/12",
  );

function Wrapper({ label, name, error, hint, children }: { label: string; name: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-xs tracking-[0.18em] text-mist uppercase">{label}</span>
      {children}
      {hint && !error && <span className="text-xs text-mist/80">{hint}</span>}
      {error && (
        <span id={`${name}-error`} className="text-xs text-red-300">
          {error}
        </span>
      )}
    </label>
  );
}

export function SelectField({
  label,
  name,
  error,
  hint,
  children,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; name: string; error?: string; hint?: string }) {
  return (
    <Wrapper label={label} name={name} error={error} hint={hint}>
      <select
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={cn(controlClass(error), "h-12 appearance-none bg-[length:12px] pr-10", className)}
        {...props}
      >
        {children}
      </select>
    </Wrapper>
  );
}

export function TextareaField({
  label,
  name,
  error,
  hint,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; name: string; error?: string; hint?: string }) {
  return (
    <Wrapper label={label} name={name} error={error} hint={hint}>
      <textarea
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={cn(controlClass(error), "min-h-28 py-3 leading-relaxed", className)}
        {...props}
      />
    </Wrapper>
  );
}

/** Campo con etiqueta visible, error accesible y tamaño táctil ≥ 48 px. */
export function Field({ label, name, error, hint, className, ...props }: FieldProps) {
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
          "h-12 w-full min-w-0 rounded-xl border bg-ink px-4 text-base text-ivory placeholder:text-mist/60",
          "transition-colors duration-200 outline-none focus:border-gold/70",
          error ? "border-red-400/60" : "border-ivory/12",
          className,
        )}
        {...props}
      />
      {hint && !error && <span className="text-xs text-mist/80">{hint}</span>}
      {error && (
        <span id={errorId} className="text-xs text-red-300">
          {error}
        </span>
      )}
    </label>
  );
}
