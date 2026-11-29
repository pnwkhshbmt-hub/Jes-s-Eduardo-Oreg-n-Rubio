"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { uploadFiles } from "./upload-files";

export function AttachmentUploader({ assignmentId }: { assignmentId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: "idle" | "error" | "success"; text?: string }>({ kind: "idle" });
  const [busy, setBusy] = useState(false);

  async function onChange() {
    const files = Array.from(input.current?.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setStatus({ kind: "idle", text: `Subiendo 0/${files.length}…` });
    const results = await uploadFiles(assignmentId, files, (d, t) => setStatus({ kind: "idle", text: `Subiendo ${d}/${t}…` }));
    const failed = results.filter((r) => !r.ok);
    setStatus(
      failed.length === 0
        ? { kind: "success", text: files.length === 1 ? "Archivo adjuntado." : "Archivos adjuntados." }
        : { kind: "error", text: failed.map((f) => `${f.name}: ${f.error}`).join(" ") },
    );
    if (input.current) input.current.value = "";
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <label className={`inline-flex h-12 cursor-pointer items-center justify-center rounded-xl border border-dashed border-ivory/15 px-5 text-sm text-ivory hover:border-gold/50 ${busy ? "pointer-events-none opacity-50" : ""}`}>
        Adjuntar fotografía o archivo
        <input ref={input} type="file" multiple onChange={onChange} disabled={busy} className="sr-only"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.heic,.heif" />
      </label>
      <FormMessage status={status.kind === "idle" ? "success" : status.kind} message={status.text} />
    </div>
  );
}
