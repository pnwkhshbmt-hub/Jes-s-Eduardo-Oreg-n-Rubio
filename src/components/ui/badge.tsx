import { cn } from "@/lib/cn";

type Tone = "neutral" | "gold" | "danger" | "muted";
const tones: Record<Tone, string> = {
  neutral: "border-ivory/12 text-ivory",
  gold: "border-gold/40 text-gold",
  danger: "border-red-400/40 text-red-200",
  muted: "border-ivory/8 text-mist",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.7rem] tracking-wide", tones[tone])}>
      {children}
    </span>
  );
}
