import { describe, expect, it } from "vitest";
import { INITIAL_SUBJECTS } from "@/config/subjects";

describe("materias iniciales", () => {
  it("contiene exactamente las 12 materias", () => {
    expect(INITIAL_SUBJECTS).toHaveLength(12);
  });

  it("no tiene slugs, nombres ni posiciones duplicados", () => {
    for (const key of ["slug", "name", "position"] as const) {
      const values = INITIAL_SUBJECTS.map((s) => s[key]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it("usa slugs en formato kebab-case ASCII", () => {
    for (const s of INITIAL_SUBJECTS) expect(s.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});
