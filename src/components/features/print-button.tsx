"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-11 rounded-xl border border-ivory/15 px-4 text-sm text-ivory hover:border-gold/60 hover:text-gold">
      Imprimir o guardar PDF
    </button>
  );
}
