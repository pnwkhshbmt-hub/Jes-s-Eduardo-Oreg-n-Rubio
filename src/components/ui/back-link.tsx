import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2 text-sm text-mist hover:text-gold">
      <span aria-hidden>←</span> {label}
    </Link>
  );
}
