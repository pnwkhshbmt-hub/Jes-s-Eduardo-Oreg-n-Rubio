import "server-only";
import type { Tx } from "@/lib/db/transaction";

export interface Subject {
  id: string;
  slug: string;
  name: string;
  position: number;
  notes: string | null;
  archivedAt: Date | null;
}

const COLS = "id, slug, name, position, notes, archived_at";
const map = (r: Record<string, unknown>): Subject => ({
  id: r.id as string,
  slug: r.slug as string,
  name: r.name as string,
  position: r.position as number,
  notes: (r.notes as string | null) ?? null,
  archivedAt: (r.archived_at as Date | null) ?? null,
});

export async function listSubjects(tx: Tx, opts: { includeArchived?: boolean } = {}): Promise<Subject[]> {
  const rows = await tx.query(
    `select ${COLS} from subjects ${opts.includeArchived ? "" : "where archived_at is null"} order by position, name`,
  );
  return rows.map(map);
}

export async function getSubjectBySlug(tx: Tx, slug: string): Promise<Subject | null> {
  const r = await tx.one(`select ${COLS} from subjects where slug = $1`, [slug]);
  return r ? map(r) : null;
}

export async function getSubjectById(tx: Tx, id: string): Promise<Subject | null> {
  const r = await tx.one(`select ${COLS} from subjects where id = $1`, [id]);
  return r ? map(r) : null;
}

/** Crea con slug único (sufijo numérico si ya existe). */
export async function insertSubject(tx: Tx, ownerId: string, name: string, baseSlug: string): Promise<Subject> {
  const taken = new Set(
    (await tx.query<{ slug: string }>("select slug from subjects where slug like $1", [`${baseSlug}%`])).map((r) => r.slug),
  );
  let slug = baseSlug;
  for (let i = 2; taken.has(slug); i++) slug = `${baseSlug}-${i}`;
  const r = await tx.one(
    `insert into subjects (owner_id, slug, name, position)
     values ($1, $2, $3, coalesce((select max(position) + 1 from subjects), 1))
     returning ${COLS}`,
    [ownerId, slug, name],
  );
  return map(r!);
}

export async function renameSubject(tx: Tx, id: string, name: string): Promise<Subject | null> {
  const r = await tx.one(`update subjects set name = $2 where id = $1 returning ${COLS}`, [id, name]);
  return r ? map(r) : null;
}

export async function updateSubjectNotes(tx: Tx, id: string, notes: string | null): Promise<boolean> {
  return (await tx.query("update subjects set notes = $2 where id = $1 returning id", [id, notes])).length === 1;
}

export async function setSubjectArchived(tx: Tx, id: string, archived: boolean): Promise<boolean> {
  return (
    await tx.query(
      "update subjects set archived_at = case when $2 then coalesce(archived_at, now()) else null end where id = $1 returning id",
      [id, archived],
    )
  ).length === 1;
}
