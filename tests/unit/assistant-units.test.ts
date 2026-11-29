import { describe, expect, it } from "vitest";
import { matchSubject } from "@/ai/tools/subject-match";
import { turnContext, RUBIO_SYSTEM } from "@/ai/prompts";
import { TOOL_SPECS } from "@/ai/tools/registry";
import { INITIAL_SUBJECTS } from "@/config/subjects";
import type { Subject } from "@/data/academic/subjects";

const subjects: Subject[] = INITIAL_SUBJECTS.map((s, i) => ({ id: `id-${i}`, slug: s.slug, name: s.name, position: s.position, notes: null, archivedAt: null }));

describe("identificación de materias", () => {
  it.each([
    ["Matemáticas", "Matemáticas"],
    ["mate", "Matemáticas"],
    ["matematicas", "Matemáticas"],
    ["filosofia", "Filosofía"],
    ["ingles", "Inglés"],
    ["lenguaje", "Lenguaje y Comunicación III"],
    ["hoja de calculo", "Hoja de cálculo"],
    ["sistema terrestre", "El sistema terrestre"],
  ])("%s → %s", (q, name) => {
    const r = matchSubject(q, subjects);
    expect(r.ok && r.subject.name).toBe(name);
  });

  it("nunca adivina cuando hay varias coincidencias", () => {
    const r = matchSubject("educacion", subjects);
    expect(r).toMatchObject({ ok: false, reason: "ambiguous" });
    expect(!r.ok && r.candidates).toEqual(["Educación física", "Educación integral"]);
  });

  it("sin coincidencias devuelve las opciones válidas", () => {
    expect(matchSubject("química", subjects)).toMatchObject({ ok: false, reason: "none" });
  });
});

describe("contexto de cada turno", () => {
  it("incluye fecha, hora local y un calendario de 15 días con días de la semana", () => {
    const ctx = turnContext(new Date("2026-12-01T16:00:00Z"), "America/Mexico_City", ["aviso de prueba"]);
    expect(ctx).toContain("martes 2026-12-01, 10:00");
    expect(ctx).toContain("mañana miércoles 2026-12-02");
    expect(ctx).toContain("viernes 2026-12-04");
    expect(ctx).toContain("martes 2026-12-15");
    expect(ctx).toContain("Aviso: aviso de prueba");
  });

  it("las instrucciones fijas no contienen datos variables (caché estable)", () => {
    expect(RUBIO_SYSTEM).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(RUBIO_SYSTEM).toContain("Nunca inventes fechas, calificaciones");
  });
});

describe("herramientas expuestas al modelo", () => {
  it("son exactamente las previstas, sin acceso a SQL", () => {
    expect(TOOL_SPECS.map((t) => t.name)).toEqual([
      "consultar_actividades",
      "ver_actividad",
      "registrar_actividad",
      "cambiar_estado",
      "eliminar_actividad",
      "registrar_calificacion",
      "consultar_rendimiento",
      "consultar_materias",
      "detectar_riesgos",
      "proponer_plan",
      "reporte_semanal",
    ]);
  });

  it("cada esquema es un objeto JSON Schema cerrado", () => {
    for (const t of TOOL_SPECS) {
      expect(t.inputSchema).toMatchObject({ type: "object", additionalProperties: false });
      expect(t.inputSchema.$schema).toBeUndefined();
      expect(t.description.length).toBeGreaterThan(20);
    }
  });

  it("registrar_actividad exige título y materia, y la fecha va en formato AAAA-MM-DD", () => {
    const spec = TOOL_SPECS.find((t) => t.name === "registrar_actividad")!.inputSchema as { required: string[]; properties: Record<string, { pattern?: string }> };
    expect(spec.required).toEqual(expect.arrayContaining(["titulo", "materia"]));
    expect(spec.properties.fecha_entrega!.pattern).toBe("^\\d{4}-\\d{2}-\\d{2}$");
  });
});
