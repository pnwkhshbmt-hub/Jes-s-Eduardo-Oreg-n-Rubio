"use server";

import { signInSchema, type SignInState } from "@/validation/auth";

/**
 * Acción de inicio de sesión.
 *
 * Fase 2: valida la forma de los datos y responde con honestidad que el
 * acceso aún no está habilitado. La verificación real (Auth.js + Argon2id +
 * límite de intentos) se conecta aquí en la Fase 3. Nunca concede acceso.
 */
export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  const username = typeof formData.get("username") === "string" ? String(formData.get("username")).slice(0, 64) : undefined;

  if (!parsed.success) {
    const fieldErrors: SignInState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === "username" || key === "password") && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { status: "invalid", fieldErrors, username };
  }

  return {
    status: "unavailable",
    message: "El acceso se habilitará cuando se configure la autenticación (Fase 3).",
    username: parsed.data.username,
  };
}
