import { brand } from "@/config/brand";

/**
 * Página provisional de la Fase 1. No contiene controles: el acceso,
 * el dashboard y las cuatro acciones principales se construyen en la Fase 2
 * sobre la autenticación de la Fase 3.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-xs tracking-[0.4em] text-gold uppercase">{brand.tagline}</p>
      <h1 className="text-3xl font-light tracking-[0.2em] text-ivory sm:text-4xl">
        {brand.platform}
      </h1>
      <p className="max-w-sm text-sm text-mist">
        Fase 1 · Fundación técnica. La plataforma aún no está disponible.
      </p>
    </main>
  );
}
