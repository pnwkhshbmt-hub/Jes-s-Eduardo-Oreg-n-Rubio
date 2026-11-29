"use client";

import { useEffect, useState, useTransition } from "react";
import { subscribePushAction, testPushAction, unsubscribePushAction } from "@/actions/push";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Env = "loading" | "unsupported" | "ios-not-installed" | "ready";

/**
 * Activación de notificaciones en ESTE dispositivo.
 * En iPhone/iPad solo es posible con la app instalada en la pantalla de inicio (iOS 16.4+).
 */
export function PushSettings({ publicKey, devices }: { publicKey: string | null; devices: number }) {
  const [env, setEnv] = useState<Env>("loading");
  const [subscribed, setSubscribed] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string }>();
  const [pending, start] = useTransition();

  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    // Solo se informa el estado del navegador (sin cambios de lógica): se difiere para no re-renderizar en el efecto.
    queueMicrotask(() => {
      if (ios && !standalone) return setEnv("ios-not-installed");
      if (!supported) return setEnv("unsupported");
      setEnv("ready");
      navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => setSubscribed(Boolean(s))).catch(() => {});
    });
  }, []);

  if (!publicKey) return <p className="text-sm text-mist">Las notificaciones push aún no están configuradas en el servidor (claves VAPID).</p>;
  if (env === "loading") return null;
  if (env === "ios-not-installed") {
    return (
      <div className="flex flex-col gap-2 text-sm text-mist">
        <p className="text-ivory">Para recibir notificaciones en iPhone o iPad, instala la aplicación:</p>
        <ol className="list-decimal pl-5 leading-relaxed">
          <li>Abre esta página en Safari.</li>
          <li>Toca Compartir y luego «Agregar a pantalla de inicio».</li>
          <li>Abre ORÉGON desde el icono y vuelve a Ajustes.</li>
        </ol>
      </div>
    );
  }
  if (env === "unsupported") return <p className="text-sm text-mist">Este navegador no admite notificaciones push.</p>;

  const enable = () =>
    start(async () => {
      setMsg(undefined);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setMsg({ kind: "error", text: "Permiso denegado. Puedes activarlo en los ajustes del sistema." });
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      const r = await subscribePushAction(JSON.parse(JSON.stringify(sub)), navigator.userAgent);
      if (!r.ok) {
        await sub.unsubscribe().catch(() => {});
        return setMsg({ kind: "error", text: r.error });
      }
      setSubscribed(true);
      setMsg({ kind: "success", text: r.message });
    });

  const disable = () =>
    start(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await unsubscribePushAction(sub.endpoint);
        await sub.unsubscribe().catch(() => {});
      }
      setSubscribed(false);
      setMsg({ kind: "success", text: "Notificaciones desactivadas en este dispositivo." });
    });

  const test = () =>
    start(async () => {
      const r = await testPushAction();
      setMsg(r.ok ? { kind: "success", text: r.message } : { kind: "error", text: r.error });
    });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-mist">
        {subscribed ? "Este dispositivo recibe notificaciones." : "Este dispositivo no recibe notificaciones."} Dispositivos registrados: {devices}.
      </p>
      <div className="flex flex-wrap gap-2">
        {subscribed ? (
          <>
            <Button type="button" variant="ghost" onClick={test} disabled={pending}>Enviar prueba</Button>
            <Button type="button" variant="ghost" onClick={disable} disabled={pending}>Desactivar</Button>
          </>
        ) : (
          <Button type="button" onClick={enable} disabled={pending}>{pending ? "Activando…" : "Activar notificaciones"}</Button>
        )}
      </div>
      <FormMessage status={msg?.kind ?? "idle"} message={msg?.text} />
    </div>
  );
}
