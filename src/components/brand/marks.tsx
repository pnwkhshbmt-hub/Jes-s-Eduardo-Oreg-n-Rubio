import type { SVGProps } from "react";

/**
 * Sistema de marcas.
 *
 * ORÉGON Intelligence: anillo abierto (la infraestructura) con un punto en la
 * apertura (la orden del propietario que entra al sistema).
 * RUBIO ASSISTANT: núcleo dorado dentro de una órbita fina con un arco activo
 * (el operador que escucha y ejecuta).
 *
 * Geometría en una retícula de 48×48; ambas marcas comparten radio y trazo.
 */

type MarkProps = SVGProps<SVGSVGElement> & { title?: string };

export function OregonMark({ title = "ORÉGON Intelligence", ...props }: MarkProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" role="img" aria-label={title} {...props}>
      <path
        d="M38.72 15.5 A17 17 0 1 1 32.5 9.28"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
      <circle cx="36.02" cy="11.98" r="3.2" fill="var(--color-gold)" />
    </svg>
  );
}

export function RubioMark({ title = "RUBIO ASSISTANT", ...props }: MarkProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" role="img" aria-label={title} {...props}>
      <circle cx="24" cy="24" r="17" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.25" />
      <path
        d="M11.98 11.98 A17 17 0 0 1 36.02 11.98"
        stroke="var(--color-gold)"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="5" fill="var(--color-gold)" />
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3 text-ivory">
      <OregonMark className="size-7 shrink-0" aria-hidden title="" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[0.8rem] font-medium tracking-[0.32em]">ORÉGON</span>
          <span className="mt-1 text-[0.55rem] tracking-[0.42em] text-gold">INTELLIGENCE</span>
        </span>
      )}
    </span>
  );
}
