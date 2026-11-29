/**
 * Materias iniciales. Fuente única para la semilla de la base de datos
 * (Fase 3). El `slug` es estable y sirve para evitar duplicados: el nombre
 * visible podrá editarse sin romper referencias.
 */
export interface InitialSubject {
  slug: string;
  name: string;
  position: number;
}

export const INITIAL_SUBJECTS: readonly InitialSubject[] = [
  { slug: "hoja-de-calculo", name: "Hoja de cálculo", position: 1 },
  { slug: "matematicas", name: "Matemáticas", position: 2 },
  { slug: "filosofia", name: "Filosofía", position: 3 },
  { slug: "lenguaje-y-comunicacion-iii", name: "Lenguaje y Comunicación III", position: 4 },
  { slug: "gestion-de-archivos", name: "Gestión de archivos", position: 5 },
  { slug: "ingles", name: "Inglés", position: 6 },
  { slug: "temas-selectos", name: "Temas selectos", position: 7 },
  { slug: "espacio-geografico", name: "Espacio geográfico", position: 8 },
  { slug: "el-sistema-terrestre", name: "El sistema terrestre", position: 9 },
  { slug: "educacion-fisica", name: "Educación física", position: 10 },
  { slug: "orientacion", name: "Orientación", position: 11 },
  { slug: "educacion-integral", name: "Educación integral", position: 12 },
] as const;
