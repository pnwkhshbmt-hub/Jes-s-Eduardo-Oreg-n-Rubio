/**
 * Saludo según la hora local del propietario (APP_TIMEZONE), calculado en el
 * servidor para que no dependa de la zona del dispositivo ni cause
 * diferencias de hidratación.
 */
export type Greeting = "Buenos días" | "Buenas tardes" | "Buenas noches";

export function localHour(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  }).format(date);
  return Number(hour);
}

export function greetingFor(date: Date, timeZone: string): Greeting {
  const h = localHour(date, timeZone);
  if (h >= 5 && h < 12) return "Buenos días";
  if (h >= 12 && h < 19) return "Buenas tardes";
  return "Buenas noches";
}

/** Fecha larga en español, p. ej. "domingo, 29 de noviembre". */
export function formatLongDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}
