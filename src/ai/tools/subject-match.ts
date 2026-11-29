import type { Subject } from "@/data/academic/subjects";

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type SubjectMatch = { ok: true; subject: Subject } | { ok: false; reason: "none" | "ambiguous"; candidates: string[] };

/**
 * Identifica una materia a partir de lo que escribió el propietario o el
 * modelo ("mate", "matemáticas", "lenguaje"). Nunca adivina entre varias.
 */
export function matchSubject(query: string, subjects: Subject[]): SubjectMatch {
  const q = norm(query);
  if (!q) return { ok: false, reason: "none", candidates: subjects.map((s) => s.name) };
  const exact = subjects.filter((s) => norm(s.name) === q || s.slug === q.replace(/ /g, "-"));
  if (exact.length === 1) return { ok: true, subject: exact[0]! };
  const partial = subjects.filter((s) => {
    const n = norm(s.name);
    return (
      n.startsWith(q) ||
      n.split(" ").some((w) => w.length > 2 && w.startsWith(q)) ||
      (q.length >= 4 && n.includes(q)) ||
      q.includes(n)
    );
  });
  if (partial.length === 1) return { ok: true, subject: partial[0]! };
  return {
    ok: false,
    reason: partial.length > 1 ? "ambiguous" : "none",
    candidates: (partial.length > 1 ? partial : subjects).map((s) => s.name),
  };
}
