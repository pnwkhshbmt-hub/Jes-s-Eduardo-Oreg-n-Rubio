"use client";

import { useActionState, useEffect } from "react";
import { clearPrivateCaches } from "@/components/layout/service-worker";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { IconAlert } from "@/components/ui/icons";
import type { SignInState } from "@/validation/auth";
import { signInAction } from "./actions";

const initialState: SignInState = { status: "idle" };

export function SignInForm() {
  const [state, formAction, pending] = useActionState(signInAction, initialState);
  // Sin sesión no debe quedar ninguna copia privada en el dispositivo.
  useEffect(() => {
    clearPrivateCaches().catch(() => {});
  }, []);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Field
        label="Usuario"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        defaultValue={state.username}
        error={state.fieldErrors?.username}
      />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />

      <p aria-live="polite" className="min-h-5 text-sm">
        {state.message && (
          <span className="flex items-start gap-2 text-mist">
            <IconAlert className="mt-0.5 size-4 shrink-0 text-gold" />
            {state.message}
          </span>
        )}
      </p>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Verificando…" : "Entrar"}
      </Button>
    </form>
  );
}
