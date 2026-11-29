import { describe, expect, it } from "vitest";
import { formatLongDate, greetingFor, localHour } from "@/lib/dates/greeting";

const TZ = "America/Mexico_City"; // UTC-6, sin horario de verano desde 2022

describe("saludo por zona horaria", () => {
  it("usa la hora de la zona configurada, no la del servidor", () => {
    // 14:00 UTC = 08:00 en Ciudad de México
    expect(localHour(new Date("2026-11-29T14:00:00Z"), TZ)).toBe(8);
  });

  it.each([
    ["2026-11-29T11:00:00Z", "Buenos días"], // 05:00
    ["2026-11-29T17:59:00Z", "Buenos días"], // 11:59
    ["2026-11-29T18:00:00Z", "Buenas tardes"], // 12:00
    ["2026-11-30T00:59:00Z", "Buenas tardes"], // 18:59
    ["2026-11-30T01:00:00Z", "Buenas noches"], // 19:00
    ["2026-11-30T06:00:00Z", "Buenas noches"], // 00:00
    ["2026-11-29T10:59:00Z", "Buenas noches"], // 04:59
  ])("%s → %s", (iso, expected) => {
    expect(greetingFor(new Date(iso), TZ)).toBe(expected);
  });

  it("formatea la fecha en español", () => {
    expect(formatLongDate(new Date("2026-11-29T18:00:00Z"), TZ)).toBe("domingo, 29 de noviembre");
  });
});
