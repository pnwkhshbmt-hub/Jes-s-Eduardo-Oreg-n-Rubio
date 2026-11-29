import "server-only";
import type { Tx } from "@/lib/db/transaction";
import type { GradeSource } from "@/domain/grades";

export interface Grade {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectSlug: string;
  assignmentId: string | null;
  title: string;
  score: number;
  maxScore: number;
  weight: number | null;
  source: GradeSource;
  gradedOn: string | null;
  createdAt: Date;
}

const SELECT = `
  select g.id, g.subject_id, s.name as subject_name, s.slug as subject_slug, g.assignment_id, g.title,
         g.score::float8 as score, g.max_score::float8 as max_score, g.weight::float8 as weight, g.source,
         to_char(g.graded_on, 'YYYY-MM-DD') as graded_on, g.created_at
  from grades g join subjects s on s.id = g.subject_id`;

const map = (r: Record<string, unknown>): Grade => ({
  id: r.id as string,
  subjectId: r.subject_id as string,
  subjectName: r.subject_name as string,
  subjectSlug: r.subject_slug as string,
  assignmentId: (r.assignment_id as string | null) ?? null,
  title: r.title as string,
  score: r.score as number,
  maxScore: r.max_score as number,
  weight: (r.weight as number | null) ?? null,
  source: r.source as GradeSource,
  gradedOn: (r.graded_on as string | null) ?? null,
  createdAt: r.created_at as Date,
});

export async function listGrades(tx: Tx, filter: { subjectId?: string } = {}): Promise<Grade[]> {
  const order = "order by coalesce(g.graded_on, g.created_at::date) desc, g.created_at desc";
  const rows = filter.subjectId
    ? await tx.query(`${SELECT} where g.subject_id = $1 ${order}`, [filter.subjectId])
    : await tx.query(`${SELECT} ${order}`);
  return rows.map(map);
}

export async function getGradeForAssignment(tx: Tx, assignmentId: string): Promise<Grade | null> {
  const r = await tx.one(`${SELECT} where g.assignment_id = $1`, [assignmentId]);
  return r ? map(r) : null;
}

export async function insertGrade(
  tx: Tx,
  ownerId: string,
  g: { subjectId: string; assignmentId: string | null; title: string; score: number; maxScore: number; weight: number | null; source: GradeSource; gradedOn: string | null },
): Promise<string> {
  const r = await tx.one<{ id: string }>(
    `insert into grades (owner_id, subject_id, assignment_id, title, score, max_score, weight, source, graded_on)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
    [ownerId, g.subjectId, g.assignmentId, g.title, g.score, g.maxScore, g.weight, g.source, g.gradedOn],
  );
  return r!.id;
}

export async function deleteGrade(tx: Tx, id: string): Promise<{ title: string } | null> {
  return tx.one<{ title: string }>("delete from grades where id = $1 returning title", [id]);
}
