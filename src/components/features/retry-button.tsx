"use client";

export function RetryButton() {
  return (
    <button type="button" onClick={() => location.reload()} className="min-h-11 text-sm text-gold underline-offset-4 hover:underline">
      Reintentar
    </button>
  );
}
