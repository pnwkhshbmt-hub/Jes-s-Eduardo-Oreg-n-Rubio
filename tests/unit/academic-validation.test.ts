import { describe, expect, it } from "vitest";
import { assignmentSchema, gradeSchema, slugify } from "@/validation/academic";
import { fieldErrors, formToObject } from "@/validation/form-data";

const SUBJECT = "6f1c2a1e-8a4b-4c1d-9e2f-3a4b5c6d7e8f";

describe("validación de actividades", () => {
  it("mensajes claros cuando faltan campos obligatorios", () => {
    const r = assignmentSchema.safeParse({});
    expect(r.success).toBe(false);
    const e = fieldErrors(r.error!.issues);
    expect(e.title).toBe("Escribe el nombre de la actividad.");
    expect(e.subjectId).toBe("Selecciona la materia.");
  });

  it("aplica valores por defecto y acepta puntos con coma decimal", () => {
    const r = assignmentSchema.parse({ title: "Ensayo", subjectId: SUBJECT, points: "7,5" });
    expect(r).toMatchObject({ kind: "task", priority: "medium", status: "pending", points: 7.5 });
  });

  it("la hora requiere fecha y la entrega no puede ser antes de la asignación", () => {
    const e1 = fieldErrors(assignmentSchema.safeParse({ title: "x", subjectId: SUBJECT, dueTime: "10:00" }).error!.issues);
    expect(e1.dueTime).toBe("Indica también la fecha.");
    const e2 = fieldErrors(
      assignmentSchema.safeParse({ title: "x", subjectId: SUBJECT, assignedOn: "2026-12-10", dueDate: "2026-12-01" }).error!.issues,
    );
    expect(e2.dueDate).toMatch(/antes de la asignación/);
  });

  it("rechaza puntos negativos o no numéricos", () => {
    expect(assignmentSchema.safeParse({ title: "x", subjectId: SUBJECT, points: "-1" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ title: "x", subjectId: SUBJECT, points: "veinte" }).success).toBe(false);
  });
});

describe("validación de calificaciones", () => {
  it("no permite superar el máximo", () => {
    const e = fieldErrors(gradeSchema.safeParse({ subjectId: SUBJECT, title: "Examen", score: "11", maxScore: "10" }).error!.issues);
    expect(e.score).toBe("No puede superar el máximo.");
  });

  it("máximo por defecto 10, ponderación 0–100", () => {
    expect(gradeSchema.parse({ subjectId: SUBJECT, title: "E", score: "9.5" })).toMatchObject({ maxScore: 10, source: "registered" });
    expect(gradeSchema.safeParse({ subjectId: SUBJECT, title: "E", score: "9", weight: "120" }).success).toBe(false);
  });
});

describe("utilidades de formularios", () => {
  it("cadenas vacías se tratan como ausentes", () => {
    const f = new FormData();
    f.set("title", "  Ensayo ");
    f.set("points", "");
    expect(formToObject(f, ["title", "points", "otro"])).toEqual({ title: "Ensayo", points: undefined, otro: undefined });
  });

  it("slug estable sin acentos", () => {
    expect(slugify("Lenguaje y Comunicación III")).toBe("lenguaje-y-comunicacion-iii");
    expect(slugify("¿¿??")).toBe("materia");
  });
});
