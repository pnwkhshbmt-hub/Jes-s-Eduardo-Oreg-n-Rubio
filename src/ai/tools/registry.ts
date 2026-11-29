import "server-only";
import { z } from "zod";
import { classify, groupByBucket, timeRemaining, type Bucket } from "@/domain/assignments";
import { formatDue, localDate, localTime, zonedToUtc } from "@/domain/dates";
import { completionRate, overallAverage, subjectPerformance, ATTENTION_THRESHOLD } from "@/domain/grades";
import * as assignmentsRepo from "@/data/academic/assignments";
import { listGrades, getGradeForAssignment } from "@/data/academic/grades";
import { listSubjects } from "@/data/academic/subjects";
import { listAttachments } from "@/data/academic/attachments";
import { logActivity } from "@/data/academic/activity";
import type { ToolSpec } from "../types";
import { buildWeeklyReport, computeRisks, generatePlan } from "@/services/insights-core";
import type { ToolContext, ToolOutcome } from "./context";
import { matchSubject } from "./subject-match";

/**
 * Herramientas controladas de RUBIO ASSISTANT.
 *
 * El modelo NUNCA ejecuta SQL: solo puede pedir estas operaciones, cuyos
 * argumentos se validan con Zod y que pasan por la capa de datos bajo RLS.
 * Las acciones destructivas o sensibles devuelven una acción pendiente que
 * solo se ejecuta si el propietario la confirma en la interfaz.
 */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD.");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usa el formato HH:MM (24 h).");

const BUCKET_ES: Record<Bucket, string> = {
  overdue: "vencida",
  urgent: "urgente",
  in_progress: "en_proceso",
  upcoming: "proxima",
  completed: "completada",
};

interface ToolDef<S extends z.ZodType> {
  name: string;
  description: string;
  schema: S;
  run: (input: z.infer<S>, ctx: ToolContext) => Promise<ToolOutcome>;
}

const define = <S extends z.ZodType>(d: ToolDef<S>) => d;

function describeAssignment(a: assignmentsRepo.Assignment, ctx: ToolContext) {
  return {
    id: a.id,
    titulo: a.title,
    materia: a.subjectName,
    estado: BUCKET_ES[classify(a, ctx.now)],
    prioridad: a.priority,
    entrega: a.dueAt ? formatDue(a.dueAt, a.dueHasTime, ctx.timeZone) : null,
    fecha_entrega: a.dueAt ? localDate(a.dueAt, ctx.timeZone) : null,
    tiempo_restante: a.dueAt && a.status !== "completed" ? timeRemaining(a.dueAt, a.dueHasTime, ctx.now, ctx.timeZone) : null,
    puntos: a.points,
  };
}

const consultarActividades = define({
  name: "consultar_actividades",
  description:
    "Consulta las actividades registradas del propietario (datos reales). Filtra por estado, materia, rango de fechas de entrega o texto. Úsala antes de responder cualquier pregunta sobre pendientes, entregas o tareas.",
  schema: z
    .object({
      estado: z.enum(["abiertas", "vencidas", "urgentes", "en_proceso", "proximas", "completadas", "todas"]).default("abiertas"),
      materia: z.string().max(120).optional().describe("Nombre de la materia, si se quiere filtrar."),
      entrega_desde: isoDate.optional(),
      entrega_hasta: isoDate.optional(),
      texto: z.string().max(100).optional().describe("Texto a buscar en el título o la descripción."),
    })
    .strict(),
  async run(input, ctx) {
    const { items, subjects } = await ctx.runTx(async (tx) => ({
      items: await assignmentsRepo.listAssignments(tx),
      subjects: await listSubjects(tx, { includeArchived: true }),
    }));
    let list = items;
    if (input.materia) {
      const m = matchSubject(input.materia, subjects);
      if (!m.ok) return { isError: true, result: { error: `Materia ${m.reason === "ambiguous" ? "ambigua" : "no encontrada"}`, opciones: m.candidates } };
      list = list.filter((a) => a.subjectId === m.subject.id);
    }
    const want: Record<string, Bucket[]> = {
      abiertas: ["overdue", "urgent", "in_progress", "upcoming"],
      vencidas: ["overdue"],
      urgentes: ["urgent"],
      en_proceso: ["in_progress"],
      proximas: ["upcoming"],
      completadas: ["completed"],
      todas: ["overdue", "urgent", "in_progress", "upcoming", "completed"],
    };
    list = list.filter((a) => want[input.estado]!.includes(classify(a, ctx.now)));
    if (input.entrega_desde || input.entrega_hasta) {
      list = list.filter((a) => {
        if (!a.dueAt) return false;
        const d = localDate(a.dueAt, ctx.timeZone);
        return (!input.entrega_desde || d >= input.entrega_desde) && (!input.entrega_hasta || d <= input.entrega_hasta);
      });
    }
    if (input.texto) {
      const t = input.texto.toLowerCase();
      list = list.filter((a) => a.title.toLowerCase().includes(t) || (a.description ?? "").toLowerCase().includes(t));
    }
    const grouped = groupByBucket(list, ctx.now);
    const ordered = (["overdue", "urgent", "in_progress", "upcoming", "completed"] as Bucket[]).flatMap((b) => grouped[b]);
    return { result: { total: ordered.length, actividades: ordered.slice(0, 50).map((a) => describeAssignment(a, ctx)), truncado: ordered.length > 50 } };
  },
});

const verActividad = define({
  name: "ver_actividad",
  description: "Muestra el detalle de una actividad por su id: descripción, archivos, calificación y fechas.",
  schema: z.object({ id: z.uuid() }).strict(),
  async run({ id }, ctx) {
    const data = await ctx.runTx(async (tx) => {
      const a = await assignmentsRepo.getAssignment(tx, id);
      if (!a) return null;
      return { a, files: await listAttachments(tx, id), grade: await getGradeForAssignment(tx, id) };
    });
    if (!data) return { isError: true, result: { error: "No existe una actividad con ese id." } };
    return {
      result: {
        ...describeAssignment(data.a, ctx),
        descripcion: data.a.description,
        tipo: data.a.kind,
        asignada: data.a.assignedOn,
        archivos: data.files.map((f) => f.originalName),
        calificacion: data.grade ? { valor: data.grade.score, maximo: data.grade.maxScore, tipo: data.grade.source } : null,
      },
    };
  },
});

const registrarActividad = define({
  name: "registrar_actividad",
  description:
    "Registra una actividad (tarea, proyecto, examen…). Usa solo datos que el propietario dio o que aparecen en la fotografía/documento. Si falta la fecha de entrega, pregunta; usa sin_fecha=true solo si el propietario dijo que no tiene fecha. Si la preferencia de registro directo está desactivada, queda pendiente de confirmación.",
  schema: z
    .object({
      titulo: z.string().min(1).max(200),
      materia: z.string().min(1).max(120),
      fecha_entrega: isoDate.optional(),
      hora_entrega: hhmm.optional().describe("Solo si se indicó una hora."),
      sin_fecha: z.boolean().optional(),
      descripcion: z.string().max(4000).optional(),
      tipo: z.enum(["task", "project", "exam", "presentation", "activity", "other"]).default("task"),
      prioridad: z.enum(["low", "medium", "high"]).default("medium"),
      puntos: z.number().min(0).max(10000).optional(),
      fecha_asignacion: isoDate.optional(),
    })
    .strict(),
  async run(input, ctx) {
    if (!input.fecha_entrega && !input.sin_fecha) {
      return { isError: true, result: { error: "Falta la fecha de entrega. Pregunta al propietario; no la inventes." } };
    }
    if (input.hora_entrega && !input.fecha_entrega) return { isError: true, result: { error: "Hay hora pero no fecha." } };
    if (input.fecha_entrega) {
      try {
        zonedToUtc(input.fecha_entrega, input.hora_entrega ?? null, ctx.timeZone);
      } catch {
        return { isError: true, result: { error: "La fecha de entrega no es válida." } };
      }
    }
    const subjects = await ctx.runTx((tx) => listSubjects(tx));
    const m = matchSubject(input.materia, subjects);
    if (!m.ok) {
      return { isError: true, result: { error: m.reason === "ambiguous" ? "La materia es ambigua; pregunta cuál." : "No existe esa materia.", opciones: m.candidates } };
    }
    const payload = {
      title: input.titulo.trim(),
      subjectId: m.subject.id,
      subjectName: m.subject.name,
      description: input.descripcion?.trim() || undefined,
      kind: input.tipo,
      priority: input.prioridad,
      assignedOn: input.fecha_asignacion,
      dueDate: input.fecha_entrega,
      dueTime: input.hora_entrega,
      points: input.puntos,
    };
    const when = input.fecha_entrega
      ? formatDue(zonedToUtc(input.fecha_entrega, input.hora_entrega ?? null, ctx.timeZone), Boolean(input.hora_entrega), ctx.timeZone)
      : "sin fecha";
    const summary = `Registrar "${payload.title}" en ${payload.subjectName}, entrega ${when}${payload.points !== undefined ? `, ${payload.points} pts` : ""}.`;

    if (!ctx.autoRegister) {
      return { pending: { type: "create_assignment", summary, input: payload }, result: { estado: "pendiente_de_confirmacion", resumen: summary } };
    }
    const id = await ctx.runTx(async (tx) => {
      const newId = await assignmentsRepo.insertAssignment(
        tx,
        ctx.ownerId,
        {
          subjectId: payload.subjectId,
          title: payload.title,
          description: payload.description ?? null,
          kind: payload.kind,
          priority: payload.priority,
          status: "pending",
          assignedOn: payload.assignedOn ?? null,
          dueAt: payload.dueDate ? zonedToUtc(payload.dueDate, payload.dueTime ?? null, ctx.timeZone) : null,
          dueHasTime: Boolean(payload.dueTime),
          points: payload.points ?? null,
        },
        "assistant",
      );
      await logActivity(tx, ctx.ownerId, { actor: "assistant", action: "assignment.created", entityType: "assignment", entityId: newId, details: { title: payload.title, subject: payload.subjectName } });
      return newId;
    });
    return { createdAssignmentId: id, result: { estado: "registrada", id, resumen: summary } };
  },
});

const cambiarEstado = define({
  name: "cambiar_estado",
  description: "Cambia el estado de una actividad: pending (pendiente), in_progress (en proceso) o completed (completada).",
  schema: z.object({ id: z.uuid(), estado: z.enum(["pending", "in_progress", "completed"]) }).strict(),
  async run({ id, estado }, ctx) {
    const ok = await ctx.runTx(async (tx) => {
      const a = await assignmentsRepo.getAssignment(tx, id);
      if (!a) return null;
      await assignmentsRepo.setAssignmentStatus(tx, id, estado);
      await logActivity(tx, ctx.ownerId, { actor: "assistant", action: "assignment.status_changed", entityType: "assignment", entityId: id, details: { status: estado } });
      return a.title;
    });
    if (!ok) return { isError: true, result: { error: "No existe una actividad con ese id." } };
    return { result: { estado: "actualizada", titulo: ok, nuevo_estado: estado } };
  },
});

const eliminarActividad = define({
  name: "eliminar_actividad",
  description: "Solicita eliminar una actividad. SIEMPRE requiere la confirmación del propietario en la interfaz; no se elimina hasta entonces.",
  schema: z.object({ id: z.uuid() }).strict(),
  async run({ id }, ctx) {
    const a = await ctx.runTx((tx) => assignmentsRepo.getAssignment(tx, id));
    if (!a) return { isError: true, result: { error: "No existe una actividad con ese id." } };
    const summary = `Eliminar "${a.title}" (${a.subjectName})${a.attachmentCount ? ` y sus ${a.attachmentCount} archivo(s)` : ""}.`;
    return { pending: { type: "delete_assignment", summary, input: { id, title: a.title } }, result: { estado: "pendiente_de_confirmacion", resumen: summary } };
  },
});

const registrarCalificacion = define({
  name: "registrar_calificacion",
  description:
    "Propone registrar una calificación que el propietario indicó explícitamente. Nunca inventes ni supongas calificaciones. SIEMPRE requiere confirmación.",
  schema: z
    .object({
      materia: z.string().min(1).max(120),
      concepto: z.string().min(1).max(200),
      calificacion: z.number().min(0),
      maximo: z.number().gt(0).max(10000).default(10),
      ponderacion: z.number().gt(0).max(100).optional(),
      tipo: z.enum(["registered", "estimated", "pending_confirmation"]).default("registered"),
      actividad_id: z.uuid().optional(),
      fecha: isoDate.optional(),
    })
    .strict(),
  async run(input, ctx) {
    if (input.calificacion > input.maximo) return { isError: true, result: { error: "La calificación supera el máximo." } };
    const subjects = await ctx.runTx((tx) => listSubjects(tx));
    const m = matchSubject(input.materia, subjects);
    if (!m.ok) return { isError: true, result: { error: "Materia no identificada.", opciones: m.candidates } };
    const summary = `Registrar calificación "${input.concepto}" en ${m.subject.name}: ${input.calificacion}/${input.maximo}${input.ponderacion ? ` (pondera ${input.ponderacion}%)` : ""}${input.tipo === "estimated" ? " — estimada" : input.tipo === "pending_confirmation" ? " — por confirmar" : ""}.`;
    return {
      pending: {
        type: "create_grade",
        summary,
        input: {
          subjectId: m.subject.id,
          subjectName: m.subject.name,
          assignmentId: input.actividad_id,
          title: input.concepto,
          score: input.calificacion,
          maxScore: input.maximo,
          weight: input.ponderacion,
          source: input.tipo,
          gradedOn: input.fecha,
        },
      },
      result: { estado: "pendiente_de_confirmacion", resumen: summary },
    };
  },
});

const consultarRendimiento = define({
  name: "consultar_rendimiento",
  description:
    "Consulta el rendimiento real: promedio general y por materia (solo calificaciones registradas), estimadas aparte, cumplimiento, vencidas y materias que requieren atención.",
  schema: z.object({ materia: z.string().max(120).optional() }).strict(),
  async run(input, ctx) {
    const { subjects, items, grades } = await ctx.runTx(async (tx) => ({
      subjects: await listSubjects(tx),
      items: await assignmentsRepo.listAssignments(tx),
      grades: await listGrades(tx),
    }));
    let scope = subjects;
    if (input.materia) {
      const m = matchSubject(input.materia, subjects);
      if (!m.ok) return { isError: true, result: { error: "Materia no identificada.", opciones: m.candidates } };
      scope = [m.subject];
    }
    const g = grades.map((x) => ({ subjectId: x.subjectId, score: x.score, maxScore: x.maxScore, weight: x.weight, source: x.source, date: x.gradedOn ?? "" }));
    const rows = scope.map((s) => {
      const perf = subjectPerformance(s.id, g);
      const list = items.filter((a) => a.subjectId === s.id);
      const overdue = list.filter((a) => classify(a, ctx.now) === "overdue").length;
      const completed = list.filter((a) => a.status === "completed").length;
      return {
        materia: s.name,
        promedio_registrado: perf.registered?.value ?? null,
        calificaciones_registradas: perf.registered?.count ?? 0,
        promedio_con_estimadas: perf.estimated?.value ?? null,
        por_confirmar: perf.pendingConfirmation,
        completadas: completed,
        abiertas: list.length - completed,
        vencidas: overdue,
        requiere_atencion: (perf.registered !== null && perf.registered.value < ATTENTION_THRESHOLD) || overdue > 0,
      };
    });
    const perfAll = scope.map((s) => subjectPerformance(s.id, g));
    const completed = rows.reduce((n, r) => n + r.completadas, 0);
    const overdue = rows.reduce((n, r) => n + r.vencidas, 0);
    return {
      result: {
        promedio_general: overallAverage(perfAll),
        cumplimiento_porcentaje: completionRate(completed, overdue),
        materias: input.materia ? rows : rows.filter((r) => r.calificaciones_registradas > 0 || r.abiertas > 0 || r.completadas > 0),
        nota: "Escala 0–10. Sin calificaciones registradas no hay promedio.",
      },
    };
  },
});

const consultarMaterias = define({
  name: "consultar_materias",
  description: "Lista las materias activas del propietario con sus observaciones.",
  schema: z.object({}).strict(),
  async run(_input, ctx) {
    const subjects = await ctx.runTx((tx) => listSubjects(tx));
    return { result: { materias: subjects.map((s) => ({ nombre: s.name, observaciones: s.notes })) } };
  },
});

const detectarRiesgos = define({
  name: "detectar_riesgos",
  description:
    "Detecta riesgos académicos reales: actividades vencidas, entregas cercanas sin empezar, días con exceso de entregas, acumulación por materia y bajo rendimiento. Úsala cuando pregunten qué requiere atención o cómo van.",
  schema: z.object({}).strict(),
  async run(_input, ctx) {
    const risks = await ctx.runTx((tx) => computeRisks(tx, ctx.now, ctx.timeZone));
    return { result: { total: risks.length, riesgos: risks.map((r) => ({ severidad: r.severity, titulo: r.title, detalle: r.detail, fecha: r.date })) } };
  },
});

const proponerPlan = define({
  name: "proponer_plan",
  description:
    "Genera una PROPUESTA de plan (diario o semanal) con las entregas reales y la guarda para que el propietario la acepte, ajuste o rechace en /pendientes/plan. Sin disponibilidad registrada no asigna horarios.",
  schema: z.object({ alcance: z.enum(["diario", "semanal"]) }).strict(),
  async run({ alcance }, ctx) {
    const scope = alcance === "diario" ? "daily" : "weekly";
    const r = await ctx.runTx((tx) => generatePlan(tx, ctx.ownerId, scope, ctx.now, ctx.timeZone));
    if (!r.ok) return { isError: true, result: { error: r.error, enlace: "/pendientes/plan" } };
    return {
      result: {
        estado: "propuesta_guardada",
        resumen: r.summary,
        con_disponibilidad: r.proposal.usesAvailability,
        dias: r.proposal.days.filter((d) => d.items.length).map((d) => ({ fecha: d.date, actividades: d.items.map((i) => `${i.title} (${i.subjectName}) — ${i.reason}${i.estimatedMinutes ? `, ~${i.estimatedMinutes} min estimados` : ""}`) })),
        no_caben: r.proposal.conflicts.map((c) => `${c.title}: ${c.detail}`),
        enlace: "/pendientes/plan",
        nota: "Es una propuesta: indica al propietario que la revise y la acepte en Mi plan.",
      },
    };
  },
});

const reporteSemanal = define({
  name: "reporte_semanal",
  description: "Resumen real de los últimos 7 días y de lo que viene en los próximos 7: completadas, próximas, vencidas, calificaciones del periodo, promedio y riesgos.",
  schema: z.object({}).strict(),
  async run(_input, ctx) {
    const r = await ctx.runTx((tx) => buildWeeklyReport(tx, ctx.now, ctx.timeZone));
    return {
      result: {
        periodo: `${r.from} a ${r.to}`,
        completadas: r.completed.map((a) => `${a.title} (${a.subjectName})`),
        proximas: r.upcoming.map((a) => `${a.title} (${a.subjectName}) — ${formatDue(a.dueAt, a.dueHasTime, ctx.timeZone)}`),
        vencidas: r.overdue.map((a) => `${a.title} (${a.subjectName})`),
        calificaciones: r.gradesInPeriod.map((g) => `${g.title} (${g.subjectName}): ${g.score}/${g.maxScore}${g.source !== "registered" ? ` [${g.source}]` : ""}`),
        promedio_general: r.overall?.value ?? null,
        cumplimiento_porcentaje: r.completion,
        riesgos: r.risks.map((x) => x.title),
        enlace: "/rendimiento/reporte",
      },
    };
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TOOLS: ToolDef<any>[] = [
  consultarActividades,
  verActividad,
  registrarActividad,
  cambiarEstado,
  eliminarActividad,
  registrarCalificacion,
  consultarRendimiento,
  consultarMaterias,
  detectarRiesgos,
  proponerPlan,
  reporteSemanal,
];

export const TOOL_SPECS: ToolSpec[] = TOOLS.map((t) => {
  const schema = z.toJSONSchema(t.schema, { io: "input" }) as Record<string, unknown>;
  delete schema.$schema;
  return { name: t.name, description: t.description, inputSchema: schema };
});

/** Valida y ejecuta una herramienta. Errores de validación vuelven al modelo, no al usuario. */
export async function executeTool(name: string, input: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { isError: true, result: { error: `Herramienta desconocida: ${name}` } };
  const parsed = tool.schema.safeParse(input ?? {});
  if (!parsed.success) {
    return { isError: true, result: { error: "Argumentos inválidos.", detalles: parsed.error.issues.map((i: z.core.$ZodIssue) => `${i.path.join(".")}: ${i.message}`) } };
  }
  try {
    return await tool.run(parsed.data, ctx);
  } catch (e) {
    console.error(`[ai] La herramienta ${name} falló:`, e);
    return { isError: true, result: { error: "La operación falló en el servidor. Informa al propietario; no digas que se realizó." } };
  }
}

/** Fecha/hora local para el contexto del modelo. */
export function localNow(now: Date, tz: string) {
  return { fecha: localDate(now, tz), hora: localTime(now, tz) };
}
