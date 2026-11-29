"use client";

import { useState, useTransition } from "react";
import { setupDatabaseUrlAction, setupMigrateAction, setupOwnerAction, setupStatusAction } from "@/actions/setup";
import { TextareaField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { IconAlert, IconCheck } from "@/components/ui/icons";
import type { SetupStatus } from "@/services/setup";

type Check = { ok: boolean; label: string };

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className={`flex flex-col gap-4 rounded-2xl border p-5 ${done ? "border-gold/30" : "border-ivory/10"} bg-ink-soft`}>
      <h2 className="flex items-center gap-3 text-sm text-ivory">
        <span className={`flex size-7 items-center justify-center rounded-full text-xs ${done ? "bg-gold text-ink" : "border border-ivory/20 text-mist"}`}>{done ? "✓" : n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Checks({ checks }: { checks: Check[] }) {
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {checks.map((c, i) => (
        <li key={i} className="flex items-start gap-2">
          {c.ok ? <IconCheck className="mt-0.5 size-4 shrink-0 text-gold" /> : <IconAlert className="mt-0.5 size-4 shrink-0 text-red-300" />}
          <span className={c.ok ? "text-ivory/90" : "text-red-200"}>{c.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function SetupWizard() {
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [pending, start] = useTransition();
  const [owner, setOwner] = useState({ username: "", displayName: "", password: "", confirm: "" });
  const [created, setCreated] = useState(false);
  const [dbUrl, setDbUrl] = useState("");

  const refresh = (t = token) =>
    start(async () => {
      setError(undefined);
      const r = await setupStatusAction(t);
      if (!r.ok) return setError(r.error);
      setStatus(r.status);
    });

  if (!status) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          refresh();
        }}
        className="flex flex-col gap-4"
      >
        <Field label="Código de configuración" name="token" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} hint="Es el código que te dieron para preparar la aplicación." />
        <FormMessage status={error ? "error" : "idle"} message={error} />
        <Button type="submit" disabled={pending || token.trim().length < 24}>{pending ? "Comprobando…" : "Continuar"}</Button>
      </form>
    );
  }

  const dbOk = status.database.ok;
  const migrated = dbOk && status.pending.length === 0;
  const secure = migrated && status.checks.length > 0 && status.checks.every((c) => c.ok);

  return (
    <div className="flex flex-col gap-4">
      <Step n={1} title="Conexión con la base de datos" done={dbOk}>
        {status.database.ok ? (
          <p className="text-sm text-mist">Conectado a tu base de datos de Supabase.</p>
        ) : status.database.missing && status.canPasteDatabaseUrl ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                setError(undefined);
                const r = await setupDatabaseUrlAction(token, dbUrl);
                if (!r.ok) return setError(r.error);
                setDbUrl("");
                const s = await setupStatusAction(token);
                if (s.ok) setStatus(s.status);
              });
            }}
            className="flex flex-col gap-3"
          >
            <p className="text-sm text-ivory">Pega aquí la dirección de tu base de datos.</p>
            <p className="text-xs text-mist">Es el texto de Supabase (Connect → Transaction pooler) que empieza con postgresql:// y ya tiene tu contraseña. Se guarda cifrado.</p>
            <TextareaField
              label="Dirección de la base de datos"
              name="databaseUrl"
              value={dbUrl}
              onChange={(e) => setDbUrl(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="postgresql://postgres.xxxx:tu-contraseña@aws-…pooler.supabase.com:6543/postgres"
              className="min-h-24 font-mono text-sm"
            />
            <FormMessage status={error ? "error" : "idle"} message={error} />
            <Button type="submit" disabled={pending || dbUrl.trim().length < 20}>{pending ? "Comprobando conexión…" : "Guardar y conectar"}</Button>
          </form>
        ) : (
          <FormMessage status="error" message={status.database.error} />
        )}
        {status.storeError && <p className="text-xs text-mist">Diagnóstico del almacén: {status.storeError}</p>}
        {!dbOk && !(status.database.ok === false && status.database.missing && status.canPasteDatabaseUrl) && (
          <Button type="button" variant="ghost" onClick={() => refresh()} disabled={pending}>Reintentar</Button>
        )}
      </Step>

      {dbOk && (
        <Step n={2} title="Preparar y verificar la base de datos" done={secure}>
          {!migrated ? (
            <>
              <p className="text-sm text-mist">Se crearán las tablas y las reglas de seguridad ({status.pending.length} paso{status.pending.length === 1 ? "" : "s"}). Tarda unos segundos.</p>
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setError(undefined);
                    const r = await setupMigrateAction(token);
                    if (!r.ok) return setError(r.error);
                    if (r.report.error) return setError(`Falló el paso ${r.report.error.migration}: ${r.report.error.message}`);
                    setInfo(`Base de datos preparada (${r.report.applied.length} pasos aplicados).`);
                    const s = await setupStatusAction(token);
                    if (s.ok) setStatus(s.status);
                  })
                }
              >
                {pending ? "Preparando…" : "Preparar base de datos"}
              </Button>
            </>
          ) : (
            <>
              <Checks checks={status.checks} />
              {!secure && <FormMessage status="error" message="Alguna comprobación de seguridad falló. No crees tu cuenta todavía; comparte esta pantalla con quien configura la app." />}
            </>
          )}
          <FormMessage status={error ? "error" : "success"} message={error ?? info} />
        </Step>
      )}

      {secure && (
        <Step n={3} title="Tu cuenta de propietario" done={status.ownerExists || created}>
          {status.ownerExists || created ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-ivory">{created ? "Cuenta creada con tus 12 materias." : "La cuenta del propietario ya existe."}</p>
              {!status.authReady && <FormMessage status="error" message="Falta AUTH_SECRET en el servidor para poder iniciar sesión." />}
              <a href="/acceso" className="inline-flex h-12 items-center justify-center rounded-xl bg-gold px-6 text-sm font-medium text-ink">Ir a iniciar sesión</a>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  setError(undefined);
                  const r = await setupOwnerAction(token, owner);
                  if (!r.ok) return setError(r.error);
                  setCreated(true);
                  setOwner({ username: "", displayName: "", password: "", confirm: "" });
                });
              }}
              className="flex flex-col gap-4"
            >
              <Field label="Usuario" name="username" value={owner.username} onChange={(e) => setOwner({ ...owner, username: e.target.value })} autoComplete="username" autoCapitalize="none" spellCheck={false} hint="Con el que entrarás. Letras, números, punto o guion." />
              <Field label="Tu nombre" name="displayName" value={owner.displayName} onChange={(e) => setOwner({ ...owner, displayName: e.target.value })} autoComplete="name" />
              <Field label="Contraseña" name="password" type="password" value={owner.password} onChange={(e) => setOwner({ ...owner, password: e.target.value })} autoComplete="new-password" hint="Mínimo 12 caracteres, variados y sin tu usuario." />
              <Field label="Repite la contraseña" name="confirm" type="password" value={owner.confirm} onChange={(e) => setOwner({ ...owner, confirm: e.target.value })} autoComplete="new-password" />
              <FormMessage status={error ? "error" : "idle"} message={error} />
              <Button type="submit" disabled={pending}>{pending ? "Creando…" : "Crear mi cuenta"}</Button>
            </form>
          )}
        </Step>
      )}
    </div>
  );
}
