import Link from "next/link";
import { StateView } from "@/components/ui/state-view";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md items-center px-5">
      <StateView
        kind="empty"
        className="w-full"
        title="Esta sección no existe"
        action={
          <Link href="/" className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline">
            Volver al inicio
          </Link>
        }
      />
    </main>
  );
}
