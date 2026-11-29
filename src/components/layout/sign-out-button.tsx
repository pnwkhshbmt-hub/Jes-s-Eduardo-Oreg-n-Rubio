"use client";

import { signOutAction } from "@/lib/auth/actions";
import { IconSignOut } from "@/components/ui/icons";
import { clearPrivateCaches } from "./service-worker";

/** Cierra sesión borrando antes las copias guardadas para uso sin conexión. */
export function SignOutButton() {
  return (
    <form
      action={async () => {
        await clearPrivateCaches().catch(() => {});
        await signOutAction();
      }}
    >
      <button
        type="submit"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className="flex size-11 items-center justify-center rounded-xl text-mist transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-gold"
      >
        <IconSignOut className="size-5" />
      </button>
    </form>
  );
}
