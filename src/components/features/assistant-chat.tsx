"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cancelPendingAction, confirmPendingAction, sendMessageAction } from "@/actions/assistant";
import { RubioMark } from "@/components/brand/marks";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { IconAdd, IconArrow } from "@/components/ui/icons";
import type { ChatItem } from "@/services/assistant";
import { makeAnalysisCopy, type AnalysisCopy } from "./analysis-copy";
import { RichText } from "./rich-text";
import { uploadFiles } from "./upload-files";

const EXAMPLES = [
  "¿Qué tengo que entregar esta semana?",
  "¿Cuántas tareas tengo vencidas?",
  "¿Qué materia necesita más atención?",
  "Organiza mis pendientes de hoy",
];

interface Attached {
  original: File;
  copy: AnalysisCopy;
}

export function AssistantChat({
  conversationId,
  items,
  storageEnabled,
  initialText,
}: {
  conversationId: string | null;
  items: ChatItem[];
  storageEnabled: boolean;
  initialText?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(initialText ?? "");
  const [attached, setAttached] = useState<Attached[]>([]);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [sending, startSend] = useTransition();
  const [optimistic, setOptimistic] = useState<{ text: string; files: number } | null>(null);
  /** Originales del último mensaje con fotos: se adjuntan a la actividad que se cree. */
  const originals = useRef<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [items.length, optimistic]);

  async function attachOriginals(assignmentId: string) {
    const files = originals.current;
    if (!files.length) return;
    originals.current = [];
    if (!storageEnabled) {
      setNote("La actividad se registró. Las fotografías no se guardaron porque el almacenamiento de archivos no está configurado.");
      return;
    }
    const results = await uploadFiles(assignmentId, files);
    const failed = results.filter((r) => !r.ok);
    setNote(failed.length ? `No se adjuntaron ${failed.length} archivo(s): ${failed.map((f) => f.error).join(" ")}` : "Fotografía original adjuntada a la actividad.");
    router.refresh();
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    setError(undefined);
    const files = Array.from(e.target.files ?? []).slice(0, 3 - attached.length);
    e.target.value = "";
    for (const f of files) {
      try {
        const copy = await makeAnalysisCopy(f);
        setAttached((prev) => [...prev, { original: f, copy }].slice(0, 3));
      } catch (err) {
        setError((err as Error).message);
      }
    }
  }

  function send(message: string) {
    if (sending || (!message.trim() && attached.length === 0)) return;
    setError(undefined);
    setNote(undefined);
    const files = attached;
    setOptimistic({ text: message.trim(), files: files.length });
    startSend(async () => {
      const r = await sendMessageAction({
        conversationId: conversationId ?? undefined,
        text: message,
        attachments: files.map((f) => ({ data: f.copy.data })),
      });
      setOptimistic(null);
      if (files.length) originals.current = files.map((f) => f.original);
      setText("");
      setAttached([]);
      if (!r.ok) setError(r.error);
      if (r.ok) for (const id of r.createdAssignmentIds) await attachOriginals(id);
      const target = r.conversationId ?? conversationId;
      if (target && target !== conversationId) router.replace(`/asistente?c=${target}`);
      else router.refresh();
    });
  }

  const empty = items.length === 0 && !optimistic;

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-4" aria-live="polite" aria-label="Conversación con RUBIO ASSISTANT">
        {empty && (
          <li className="flex flex-col items-center gap-4 rounded-2xl border border-ivory/8 bg-ink-soft px-5 py-8 text-center">
            <RubioMark className="size-12 text-ivory" aria-hidden title="" />
            <p className="max-w-sm text-sm text-mist">Escribe una instrucción, haz una pregunta o envía la fotografía de una tarea.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => send(ex)} className="min-h-11 rounded-full border border-ivory/12 px-4 text-xs text-ivory hover:border-gold/50 hover:text-gold">
                  {ex}
                </button>
              ))}
            </div>
          </li>
        )}
        {items.map((item) => (
          <ChatRow key={item.id} item={item} onConfirmed={attachOriginals} />
        ))}
        {optimistic && (
          <>
            <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gold/15 px-4 py-3 text-sm text-ivory">
              {optimistic.text || "(adjuntos)"}
              {optimistic.files > 0 && <span className="mt-1 block text-xs text-mist">{optimistic.files} adjunto(s)</span>}
            </li>
            <li role="status" className="flex items-center gap-3 text-sm text-mist">
              <RubioMark className="size-6 animate-pulse text-ivory" aria-hidden title="" />
              RUBIO está trabajando…
            </li>
          </>
        )}
      </ol>

      <FormMessage status={error ? "error" : "success"} message={error ?? note} />
      <div ref={bottom} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex flex-col gap-2 rounded-2xl border border-ivory/10 bg-ink-soft/95 p-3 backdrop-blur md:bottom-4"
      >
        {attached.length > 0 && (
          <ul className="flex gap-2">
            {attached.map((a, i) => (
              <li key={i} className="relative">
                {a.copy.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.copy.preview} alt={a.copy.name} className="size-16 rounded-lg object-cover" />
                ) : (
                  <span className="flex size-16 items-center justify-center rounded-lg border border-ivory/10 text-xs text-mist">PDF</span>
                )}
                <button
                  type="button"
                  aria-label={`Quitar ${a.copy.name}`}
                  onClick={() => setAttached((p) => p.filter((_, j) => j !== i))}
                  className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-ink text-xs text-ivory ring-1 ring-ivory/20"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={sending || attached.length >= 3}
            aria-label="Adjuntar fotografía o PDF"
            title="Adjuntar fotografía o PDF"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl text-mist hover:text-gold disabled:opacity-40"
          >
            <IconAdd className="size-6" />
          </button>
          <input ref={fileInput} type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={onPick} tabIndex={-1} />
          <label className="sr-only" htmlFor="rubio-input">Mensaje para RUBIO</label>
          <textarea
            id="rubio-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(text);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Escribe a RUBIO…"
            className="max-h-40 min-h-11 flex-1 resize-none rounded-xl bg-ink px-3 py-2.5 text-base text-ivory outline-none placeholder:text-mist/60 focus:ring-1 focus:ring-gold/50"
          />
          <Button type="submit" disabled={sending || (!text.trim() && attached.length === 0)} className="size-11 shrink-0 px-0 disabled:bg-ivory/10 disabled:text-mist" aria-label="Enviar">
            <IconArrow className="size-5" />
          </Button>
        </div>
      </form>
    </div>
  );
}

function ChatRow({ item, onConfirmed }: { item: ChatItem; onConfirmed: (assignmentId: string) => Promise<void> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  if (item.kind === "user") {
    return (
      <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gold/15 px-4 py-3 text-sm text-ivory">
        {item.text || "(adjuntos)"}
        {item.attachments > 0 && <span className="mt-1 block text-xs text-mist">{item.attachments} adjunto(s)</span>}
      </li>
    );
  }
  if (item.kind === "assistant") {
    return (
      <li className="flex max-w-[92%] gap-3">
        <RubioMark className="mt-0.5 size-6 shrink-0 text-ivory" aria-hidden title="" />
        <div className="flex min-w-0 flex-col gap-2 text-sm leading-relaxed text-ivory/90">
          {item.activity.length > 0 && <span className="text-[0.7rem] tracking-wide text-mist">{item.activity.join(" · ")}</span>}
          {item.text && <RichText text={item.text} />}
        </div>
      </li>
    );
  }

  const tone = item.status === "pending" ? "border-gold/40" : item.status === "confirmed" ? "border-ivory/10" : "border-ivory/8 opacity-70";
  const statusText = { pending: "Requiere tu confirmación", confirmed: "Confirmada", cancelled: "Cancelada", failed: "Falló" }[item.status];
  const destructive = item.type === "delete_assignment";

  return (
    <li className={`ml-9 flex flex-col gap-3 rounded-2xl border bg-ink-soft p-4 ${tone}`}>
      <span className={`text-[0.65rem] tracking-[0.24em] uppercase ${item.status === "pending" ? "text-gold" : item.status === "failed" ? "text-red-200" : "text-mist"}`}>{statusText}</span>
      <p className="text-sm text-ivory">{item.summary}</p>
      {item.outcome && item.status !== "pending" && <p className="text-xs text-mist">{item.outcome}</p>}
      {item.status === "confirmed" && item.assignmentId && (
        <Link href={`/pendientes/${item.assignmentId}`} className="text-xs text-gold underline-offset-4 hover:underline">Ver actividad</Link>
      )}
      {item.status === "pending" && (
        <div className="flex gap-2">
          <Button
            type="button"
            disabled={pending}
            className={destructive ? "bg-red-300 text-ink hover:bg-red-200" : undefined}
            onClick={() =>
              start(async () => {
                const r = await confirmPendingAction(item.id);
                if (!r.ok) setError(r.error);
                else if (r.assignmentId) await onConfirmed(r.assignmentId);
                router.refresh();
              })
            }
          >
            {pending ? "Aplicando…" : destructive ? "Sí, eliminar" : "Confirmar"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await cancelPendingAction(item.id);
                if (!r.ok) setError(r.error);
                router.refresh();
              })
            }
          >
            Cancelar
          </Button>
        </div>
      )}
      <FormMessage status="error" message={error} />
    </li>
  );
}
