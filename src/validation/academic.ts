import { z } from "zod";

const uuid = z.uuid({ error: "Selección inválida." });
/** Texto obligatorio con el mismo mensaje si falta o si viene vacío. */
const required = (msg: string) => z.string({ error: msg }).min(1, msg);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida.");
/** Acepta "8,5" y "8.5". */
const decimal = (msg: string) =>
  z
    .string({ error: msg })
    .transform((s) => Number(s.replace(",", ".")))
    .pipe(z.number(msg).finite(msg));

export const ASSIGNMENT_FIELDS = [
  "title", "subjectId", "description", "kind", "priority", "status",
  "assignedOn", "dueDate", "dueTime", "points",
] as const;

export const assignmentSchema = z
  .object({
    title: required("Escribe el nombre de la actividad.").max(200, "Máximo 200 caracteres."),
    subjectId: z.uuid({ error: "Selecciona la materia." }),
    description: z.string().max(10000, "Máximo 10 000 caracteres.").optional(),
    kind: z.enum(["task", "project", "exam", "presentation", "activity", "other"]).default("task"),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
    status: z.enum(["pending", "in_progress", "completed"]).default("pending"),
    assignedOn: isoDate.optional(),
    dueDate: isoDate.optional(),
    dueTime: time.optional(),
    points: decimal("Escribe un número.").pipe(z.number().min(0, "No puede ser negativo.").max(10000)).optional(),
  })
  .refine((v) => !v.dueTime || v.dueDate, { path: ["dueTime"], message: "Indica también la fecha." })
  .refine((v) => !v.assignedOn || !v.dueDate || v.assignedOn <= v.dueDate, {
    path: ["dueDate"],
    message: "La entrega no puede ser antes de la asignación.",
  });
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const GRADE_FIELDS = ["subjectId", "assignmentId", "title", "score", "maxScore", "weight", "source", "gradedOn"] as const;

export const gradeSchema = z
  .object({
    subjectId: z.uuid({ error: "Selecciona la materia." }),
    assignmentId: uuid.optional(),
    title: required("Describe la calificación.").max(200),
    score: decimal("Escribe la calificación.").pipe(z.number().min(0, "No puede ser negativa.")),
    maxScore: decimal("Escribe el máximo.").pipe(z.number().gt(0, "Debe ser mayor que 0.").max(10000)).default(10),
    weight: decimal("Escribe un porcentaje.").pipe(z.number().gt(0, "Mayor que 0.").max(100, "Máximo 100 %.")).optional(),
    source: z.enum(["registered", "estimated", "pending_confirmation"]).default("registered"),
    gradedOn: isoDate.optional(),
  })
  .refine((v) => v.score <= v.maxScore, { path: ["score"], message: "No puede superar el máximo." });
export type GradeFormInput = z.infer<typeof gradeSchema>;

export const subjectSchema = z.object({
  name: z.string({ error: "Escribe el nombre." }).trim().min(1, "Escribe el nombre.").max(120, "Máximo 120 caracteres."),
});

export const subjectNotesSchema = z.object({
  notes: z.string().max(5000, "Máximo 5 000 caracteres.").optional(),
});

export const uuidSchema = uuid;

/** Slug estable a partir de un nombre ("Lenguaje y Comunicación III" → "lenguaje-y-comunicacion-iii"). */
export function slugify(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "materia"
  );
}
