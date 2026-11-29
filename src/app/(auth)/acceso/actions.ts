"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { getIntegrationStatus } from "@/config/env";
import { databaseConfigured } from "@/lib/config/database";
import { signInSchema, type SignInState } from "@/validation/auth";

const INVALID = "Usuario o contraseña incorrectos.";
const LOCKED = "Demasiados intentos fallidos. Espera unos minutos antes de volver a intentarlo.";

/**
 * Inicio de sesión. La verificación real (Argon2id + bloqueo progresivo)
 * ocurre en el Credentials Provider (src/auth.ts). Los mensajes son
 * genéricos: nunca revelan si el usuario existe.
 */
export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const rawUsername = formData.get("username");
  const username = typeof rawUsername === "string" ? rawUsername.slice(0, 64) : undefined;

  const parsed = signInSchema.safeParse({ username: rawUsername, password: formData.get("password") });
  if (!parsed.success) {
    const fieldErrors: SignInState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === "username" || key === "password") && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { status: "invalid", fieldErrors, username };
  }

  const status = getIntegrationStatus();
  if (!status.auth || !(await databaseConfigured())) {
    return {
      status: "unavailable",
      message: "El acceso no está configurado en este servidor. Revisa docs/CONFIGURACION.md.",
      username: parsed.data.username,
    };
  }

  try {
    // En caso de éxito lanza una redirección de Next.js (se propaga abajo).
    await signIn("credentials", { ...parsed.data, redirectTo: "/" });
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      return {
        status: "error",
        message: error.code === "locked" ? LOCKED : INVALID,
        username: parsed.data.username,
      };
    }
    if (error instanceof AuthError) {
      console.error("[auth] Error de inicio de sesión:", error.type);
      return { status: "error", message: "No se pudo iniciar sesión. Intenta de nuevo.", username: parsed.data.username };
    }
    throw error;
  }
  return { status: "idle" };
}
