/**
 * Gráficos sencillos en SVG/HTML, sin dependencias.
 * Una sola serie → sin leyenda (el título la nombra); color dorado de marca
 * (contraste ≥ 3:1 sobre la superficie); marcas finas con extremos de 4 px;
 * cada gráfico tiene su equivalente en texto/tabla para accesibilidad.
 */

/** Barras horizontales 0–10 por materia. */
export function SubjectBars({ rows }: { rows: { name: string; value: number; href: string; note?: string }[] }) {
  return (
    <ul className="flex flex-col gap-1" aria-label="Promedio registrado por materia, escala 0 a 10">
      {rows.map((r) => (
        <li key={r.name}>
          <a href={r.href} className="group grid min-h-11 grid-cols-[minmax(0,9rem)_1fr_3rem] items-center gap-3 sm:grid-cols-[minmax(0,14rem)_1fr_3rem]">
            <span className="truncate text-sm text-ivory group-hover:text-gold">{r.name}</span>
            <span className="relative h-2 rounded-full bg-ivory/6" title={`${r.name}: ${r.value.toFixed(1)} de 10${r.note ? ` (${r.note})` : ""}`}>
              <span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-gold" style={{ width: `${Math.max(1, r.value * 10)}%` }} />
            </span>
            <span className="text-right text-sm tabular-nums text-ivory">{r.value.toFixed(1)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

/** Línea de evolución mensual (escala fija 0–10 para no exagerar cambios). */
export function EvolutionChart({ points }: { points: { month: string; value: number; count: number }[] }) {
  const W = 600;
  const H = 180;
  const pad = { l: 28, r: 16, t: 12, b: 28 };
  const x = (i: number) => pad.l + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / 10) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Evolución mensual del promedio registrado">
        {[0, 5, 10].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="currentColor" className="text-ivory/8" strokeWidth="1" />
            <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="fill-mist text-[11px]">{v}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--color-gold)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={p.month}>
            {/* Objetivo táctil mayor que el marcador; el título funciona como tooltip. */}
            <circle cx={x(i)} cy={y(p.value)} r="14" fill="transparent">
              <title>{`${monthLabel(p.month)}: ${p.value.toFixed(1)} (${p.count} calificaci${p.count === 1 ? "ón" : "ones"})`}</title>
            </circle>
            <circle cx={x(i)} cy={y(p.value)} r="4" fill="var(--color-gold)" stroke="var(--color-ink-soft)" strokeWidth="2" pointerEvents="none" />
            <text x={x(i)} y={H - 8} textAnchor="middle" className="fill-mist text-[11px]">{monthLabel(p.month)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="sr-only">
        {points.map((p) => `${monthLabel(p.month)}: ${p.value.toFixed(1)}`).join("; ")}
      </figcaption>
    </figure>
  );
}
