import { describe, expect, it } from "vitest";
import { addDays, calendarDaysBetween, formatDue, localDate, localTime, zonedToUtc } from "@/domain/dates";

const MX = "America/Mexico_City"; // UTC-6 todo el año
const NY = "America/New_York"; // con horario de verano

describe("conversión de fechas locales a UTC", () => {
  it("sin hora = fin del día local", () => {
    expect(zonedToUtc("2026-12-04", null, MX).toISOString()).toBe("2026-12-05T05:59:59.000Z");
  });

  it("con hora", () => {
    expect(zonedToUtc("2026-12-04", "14:30", MX).toISOString()).toBe("2026-12-04T20:30:00.000Z");
  });

  it("respeta el horario de verano en otras zonas", () => {
    expect(zonedToUtc("2026-07-01", "12:00", NY).toISOString()).toBe("2026-07-01T16:00:00.000Z");
    expect(zonedToUtc("2026-12-01", "12:00", NY).toISOString()).toBe("2026-12-01T17:00:00.000Z");
  });

  it("es reversible con localDate/localTime", () => {
    const d = zonedToUtc("2026-03-08", "09:15", NY);
    expect([localDate(d, NY), localTime(d, NY)]).toEqual(["2026-03-08", "09:15"]);
  });

  it.each(["2026-13-01", "2026-02-30", "ayer"])("rechaza la fecha inválida %s", (d) => {
    expect(() => zonedToUtc(d, null, MX)).toThrow();
  });

  it("rechaza horas inválidas", () => {
    expect(() => zonedToUtc("2026-12-04", "25:00", MX)).toThrow();
  });
});

describe("utilidades de calendario", () => {
  it("cuenta días de calendario, cruzando meses y años", () => {
    expect(calendarDaysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(calendarDaysBetween("2026-12-05", "2026-12-04")).toBe(-1);
  });

  it("suma días", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });

  it("formatea la entrega en español", () => {
    const d = zonedToUtc("2026-12-04", "14:30", MX);
    expect(formatDue(d, true, MX)).toBe("vie 4 de dic · 14:30");
    expect(formatDue(zonedToUtc("2026-12-04", null, MX), false, MX)).toBe("vie 4 de dic");
  });
});
