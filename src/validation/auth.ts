import { z } from "zod";

/** Credenciales del formulario de acceso (validación de forma, no de identidad). */
export const signInSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Escribe tu usuario.")
    .max(64, "Usuario demasiado largo.")
    .regex(/^[a-zA-Z0-9._-]+$/, "Solo letras, números, punto, guion y guion bajo."),
  password: z
    .string()
    .min(1, "Escribe tu contraseña.")
    // Límite superior: evita entradas enormes contra el hash (DoS).
    .max(256, "Contraseña demasiado larga."),
});

export type SignInInput = z.infer<typeof signInSchema>;

export type SignInState = {
  status: "idle" | "invalid" | "unavailable" | "error";
  message?: string;
  fieldErrors?: Partial<Record<keyof SignInInput, string>>;
  /** Se devuelve el usuario (nunca la contraseña) para no obligar a reescribirlo. */
  username?: string;
};
