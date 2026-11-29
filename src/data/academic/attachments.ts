import "server-only";
import type { Tx } from "@/lib/db/transaction";

export interface Attachment {
  id: string;
  assignmentId: string;
  storagePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

const COLS = "id, assignment_id, storage_path, original_name, mime_type, size_bytes, created_at";
const map = (r: Record<string, unknown>): Attachment => ({
  id: r.id as string,
  assignmentId: r.assignment_id as string,
  storagePath: r.storage_path as string,
  originalName: r.original_name as string,
  mimeType: r.mime_type as string,
  sizeBytes: r.size_bytes as number,
  createdAt: r.created_at as Date,
});

export async function listAttachments(tx: Tx, assignmentId: string): Promise<Attachment[]> {
  return (await tx.query(`select ${COLS} from assignment_attachments where assignment_id = $1 order by created_at`, [assignmentId])).map(map);
}

export async function listAttachmentsForSubject(tx: Tx, subjectId: string): Promise<(Attachment & { assignmentTitle: string })[]> {
  const rows = await tx.query(
    `select x.id, x.assignment_id, x.storage_path, x.original_name, x.mime_type, x.size_bytes, x.created_at, a.title as assignment_title
     from assignment_attachments x join assignments a on a.id = x.assignment_id
     where a.subject_id = $1 order by x.created_at desc`,
    [subjectId],
  );
  return rows.map((r) => ({ ...map(r), assignmentTitle: r.assignment_title as string }));
}

export async function getAttachment(tx: Tx, id: string): Promise<Attachment | null> {
  const r = await tx.one(`select ${COLS} from assignment_attachments where id = $1`, [id]);
  return r ? map(r) : null;
}

export async function findBySha(tx: Tx, assignmentId: string, sha256: string): Promise<Attachment | null> {
  const r = await tx.one(`select ${COLS} from assignment_attachments where assignment_id = $1 and sha256 = $2`, [assignmentId, sha256]);
  return r ? map(r) : null;
}

export async function insertAttachment(
  tx: Tx,
  ownerId: string,
  a: { assignmentId: string; storagePath: string; originalName: string; mimeType: string; sizeBytes: number; sha256: string },
): Promise<string> {
  const r = await tx.one<{ id: string }>(
    `insert into assignment_attachments (owner_id, assignment_id, storage_path, original_name, mime_type, size_bytes, sha256)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [ownerId, a.assignmentId, a.storagePath, a.originalName, a.mimeType, a.sizeBytes, a.sha256],
  );
  return r!.id;
}

export async function deleteAttachment(tx: Tx, id: string): Promise<Attachment | null> {
  const r = await tx.one(`delete from assignment_attachments where id = $1 returning ${COLS}`, [id]);
  return r ? map(r) : null;
}
