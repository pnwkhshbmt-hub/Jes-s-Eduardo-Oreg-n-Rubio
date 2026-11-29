import type { Metadata } from "next";
import { OregonMark } from "@/components/brand/marks";
import { brand } from "@/config/brand";
import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/auth/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Acceso" };

export default async function SignInPage() {
  // Con sesión válida no tiene sentido mostrar el acceso.
  if (await getOwnerSession()) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,color-mix(in_srgb,var(--color-gold)_9%,transparent),transparent)] px-5 py-[max(2rem,env(safe-area-inset-top))]">
      {/* Halo dorado como fondo: no crea elementos fuera del viewport. */}
      <div className="relative flex w-full max-w-sm flex-col gap-10">
        <div className="flex flex-col items-center gap-5 text-center animate-rise">
          <OregonMark className="size-16 text-ivory" />
          <div className="flex flex-col gap-2">
            <h1 className="text-lg font-light tracking-[0.36em] text-ivory">ORÉGON</h1>
            <p className="text-[0.62rem] tracking-[0.5em] text-gold">INTELLIGENCE</p>
          </div>
        </div>

        <div className="rounded-3xl border border-ivory/8 bg-ink-soft/80 p-6 backdrop-blur animate-rise [animation-delay:100ms] sm:p-8">
          <SignInForm />
        </div>

        <p className="text-center text-[0.62rem] tracking-[0.3em] text-mist uppercase animate-rise [animation-delay:180ms]">
          {brand.tagline}
        </p>
      </div>
    </main>
  );
}
