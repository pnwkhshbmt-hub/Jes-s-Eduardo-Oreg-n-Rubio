import Link from "next/link";
import { Wordmark } from "@/components/brand/marks";
import { ConnectionStatus } from "./connection-status";
import { IconSettings, IconSignOut } from "@/components/ui/icons";
import { signOutAction } from "@/lib/auth/actions";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-ivory/6 bg-ink/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 md:px-10">
        <Link href="/" aria-label="Inicio — ORÉGON Intelligence" className="rounded-lg focus-visible:outline-2 focus-visible:outline-gold">
          <Wordmark />
        </Link>
        <div className="flex items-center gap-3">
          <ConnectionStatus />
          <Link
            href="/ajustes"
            aria-label="Ajustes"
            title="Ajustes"
            className="flex size-11 items-center justify-center rounded-xl text-mist transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-gold"
          >
            <IconSettings className="size-5" />
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="flex size-11 items-center justify-center rounded-xl text-mist transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-gold"
            >
              <IconSignOut className="size-5" />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
