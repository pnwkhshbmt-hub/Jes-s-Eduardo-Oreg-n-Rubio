/**
 * Fechas en la zona horaria del propietario sin dependencias externas.
 * Las entregas se guardan como instantes UTC (timestamptz); "sin hora"
 * significa fin del día local (23:59:59).
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Desfase (ms) de la zona respecto a UTC en un instante dado. */
function zoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** Convierte fecha (y hora opcional) locales de `timeZone` a un instante UTC. */
export function zonedToUtc(date: string, time: string | null, timeZone: string): Date {
  const d = DATE_RE.exec(date);
  if (!d) throw new Error("Fecha inválida");
  const t = time ? TIME_RE.exec(time) : null;
  if (time && !t) throw new Error("Hora inválida");
  const [h, m, s] = t ? [Number(t[1]), Number(t[2]), 0] : [23, 59, 59];
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), h, m, s);
  // Dos pasadas para cubrir cambios de horario.
  let utc = wall - zoneOffsetMs(wall, timeZone);
  utc = wall - zoneOffsetMs(utc, timeZone);
  const result = new Date(utc);
  if (localDate(result, timeZone) !== date) throw new Error("Fecha inexistente en la zona horaria");
  return result;
}

/** "YYYY-MM-DD" del instante en la zona dada. */
export function localDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    instant,
  );
}

/** "HH:MM" del instante en la zona dada. */
export function localTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    instant,
  );
}

/** Días de calendario entre dos fechas "YYYY-MM-DD" (b - a). */
export function calendarDaysBetween(a: string, b: string): number {
  const toUtc = (s: string) => {
    const m = DATE_RE.exec(s)!;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Suma días a una fecha "YYYY-MM-DD". */
export function addDays(date: string, days: number): string {
  const m = DATE_RE.exec(date)!;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days)).toISOString().slice(0, 10);
}

/** "vie 5 de dic" o "vie 5 de dic · 14:30". */
export function formatDue(instant: Date, hasTime: boolean, timeZone: string): string {
  const day = new Intl.DateTimeFormat("es-MX", { timeZone, weekday: "short", day: "numeric", month: "short" })
    .format(instant)
    .replace(/\./g, "");
  return hasTime ? `${day} · ${localTime(instant, timeZone)}` : day;
}

/** Fecha de calendario "YYYY-MM-DD" legible: "5 de diciembre de 2026". */
export function formatCalendarDate(date: string): string {
  const m = DATE_RE.exec(date);
  if (!m) return date;
  return new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))),
  );
}
