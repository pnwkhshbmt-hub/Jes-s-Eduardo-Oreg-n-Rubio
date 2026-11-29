/**
 * Las cuatro acciones principales: la única navegación de primer nivel.
 * El logotipo lleva al inicio.
 */
export const PRIMARY_ACTIONS = [
  {
    href: "/agregar",
    label: "Agregar trabajo",
    short: "Agregar",
    description: "Registra una actividad en segundos.",
    icon: "add",
  },
  {
    href: "/pendientes",
    label: "Mis pendientes",
    short: "Pendientes",
    description: "Urgentes, próximas y vencidas.",
    icon: "pending",
  },
  {
    href: "/rendimiento",
    label: "Mi rendimiento",
    short: "Rendimiento",
    description: "Calificaciones y cumplimiento.",
    icon: "performance",
  },
  {
    href: "/asistente",
    label: "RUBIO ASSISTANT",
    short: "RUBIO",
    description: "Tu operador inteligente.",
    icon: "assistant",
  },
] as const;

export type ActionIcon = (typeof PRIMARY_ACTIONS)[number]["icon"];
