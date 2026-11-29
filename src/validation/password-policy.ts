import { z } from "zod";

/** Política para crear o cambiar la contraseña del propietario. */
export function passwordPolicy(username: string) {
  return z
    .string()
    .min(12, "Mínimo 12 caracteres.")
    .max(256, "Máximo 256 caracteres.")
    .refine((p) => new Set(p).size >= 6, "Usa más variedad de caracteres.")
    .refine((p) => !p.toLowerCase().includes(username.toLowerCase()), "No incluyas tu nombre de usuario.");
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,64}$/, "Usuario: 3–64 caracteres (letras, números, punto, guion, guion bajo).");
