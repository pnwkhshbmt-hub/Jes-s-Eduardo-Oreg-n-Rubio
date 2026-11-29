import type { Tx } from "@/lib/db/transaction";

/** Lo que una herramienta necesita para ejecutarse. Se inyecta (probable). */
export interface ToolContext {
  ownerId: string;
  /** Ejecuta `fn` en una transacción bajo RLS como el propietario. */
  runTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  now: Date;
  timeZone: string;
  /** Preferencia del propietario: registrar sin confirmar cuando no hay ambigüedad. */
  autoRegister: boolean;
}

/** Acción que espera la confirmación explícita del propietario. */
export type PendingAction =
  | { type: "create_assignment"; summary: string; input: CreateAssignmentPayload }
  | { type: "delete_assignment"; summary: string; input: { id: string; title: string } }
  | { type: "create_grade"; summary: string; input: CreateGradePayload };

export interface CreateAssignmentPayload {
  title: string;
  subjectId: string;
  subjectName: string;
  description?: string;
  kind: "task" | "project" | "exam" | "presentation" | "activity" | "other";
  priority: "low" | "medium" | "high";
  assignedOn?: string;
  dueDate?: string;
  dueTime?: string;
  points?: number;
}

export interface CreateGradePayload {
  subjectId: string;
  subjectName: string;
  assignmentId?: string;
  title: string;
  score: number;
  maxScore: number;
  weight?: number;
  source: "registered" | "estimated" | "pending_confirmation";
  gradedOn?: string;
}

export interface ToolOutcome {
  /** Resultado para el modelo (se serializa a JSON). */
  result: Record<string, unknown>;
  isError?: boolean;
  pending?: PendingAction;
  /** Actividad creada directamente (para adjuntar fotografías originales). */
  createdAssignmentId?: string;
}
