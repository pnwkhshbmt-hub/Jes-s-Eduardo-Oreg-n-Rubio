# ORÉGON Intelligence — Arquitectura (Fase 1)

> Estado: **aprobada por el propietario** (recomendaciones 1–5 de la sección 10).
> Pendiente: destino de la página de violinista (punto 6).

## 1. Visión general

Aplicación web progresiva (PWA) privada, de un solo usuario, construida como un
monolito modular en Next.js. Todo el acceso a datos, archivos e IA ocurre en el
servidor; el navegador solo recibe HTML/RSC y los datos ya autorizados.

```
 iPhone / iPad (Safari, PWA instalada)
        │  HTTPS · cookie de sesión HttpOnly
        ▼
 ┌──────────────────────── Next.js (servidor) ────────────────────────┐
 │ proxy.ts ─ verificación optimista de sesión (redirige a /acceso)    │
 │ app/ (páginas RSC) ──► Server Actions / Route Handlers              │
 │                          │  1. auth (sesión válida)                 │
 │                          │  2. validación Zod                       │
 │                          ▼  3. servicio de dominio                  │
 │   services/  (assignments, grades, planning, risks, assistant…)     │
 │        │                         │                                  │
 │   data/ (repositorios)      ai/ (capa neutral al proveedor)         │
 │        │                         │  herramientas tipadas → services │
 └────────┼─────────────────────────┼──────────────────────────────────┘
          ▼                         ▼
   Supabase Postgres + RLS     Proveedor de IA (Anthropic / OpenAI)
   Supabase Storage (privado)
```

Principio rector: **la IA propone, el backend ejecuta.** El modelo nunca ve
SQL ni claves; solo puede invocar herramientas declaradas (p. ej.
`create_assignment`, `list_pending`) cuyos argumentos se validan con Zod y que
llaman a los mismos servicios que usa la interfaz.

## 2. Estructura de carpetas

Solo existen hoy las carpetas con contenido real; el resto se crea en su fase.

```
src/
  app/                      Rutas (App Router)
    (auth)/acceso/          Fase 2-3 · inicio de sesión
    (app)/                  Fase 2+  · área protegida (layout verifica sesión)
      page.tsx              Dashboard: saludo, resumen, 4 acciones
      agregar/              Agregar trabajo
      pendientes/           Mis pendientes
      rendimiento/          Mi rendimiento
      asistente/            RUBIO ASSISTANT
      materias/[slug]/      Expediente por materia
    api/                    Route Handlers (health, subida de archivos, chat stream)
  components/
    ui/                     Primitivas visuales (botón, campo, hoja, estados)
    brand/                  Logotipo e identidad
    features/               Componentes por módulo
  config/                   ✅ env.ts, brand.ts, subjects.ts
  lib/
    auth/                   Auth.js, hash de contraseñas, rate limit de login
    supabase/               Clientes de servidor (con JWT de RLS / service role)
    dates/                  Zona horaria, cálculo de vencimientos
  services/                 Lógica de dominio (sin dependencias de UI)
  data/                     Repositorios: única capa que habla con Supabase
  ai/
    providers/              Adaptadores Anthropic / OpenAI
    tools/                  Herramientas controladas (esquemas Zod + ejecutor)
    prompts/                Personalidad y reglas de RUBIO ASSISTANT
  validation/               Esquemas Zod compartidos (formularios, acciones)
  types/                    Tipos de dominio y tipos generados de la BD
supabase/
  migrations/               SQL versionado (Fase 3)
  seed.sql                  Materias iniciales (generado desde config/subjects.ts)
scripts/
  create-owner.ts           Inicialización segura del propietario (Fase 3)
tests/
  unit/  integration/  e2e/ Vitest · Vitest + Supabase local · Playwright
docs/
```

## 3. Dependencias

| Paquete | Estado | Uso |
|---|---|---|
| next 16.4, react 19.3, typescript 5 | ✅ instalado | Base |
| tailwindcss 4.3 | ✅ instalado | Estilos y tokens de marca |
| zod 4 | ✅ instalado | Validación de entorno, formularios, acciones, salidas de IA |
| server-only | ✅ instalado | Impide importar módulos de servidor desde el cliente |
| vitest 5 | ✅ instalado | Pruebas unitarias/integración |
| next-auth `5.0.0-beta.x` | Fase 3 | Auth.js con Credentials Provider 🔶 |
| @node-rs/argon2 | Fase 3 | Hash Argon2id |
| @supabase/supabase-js | Fase 3 | Acceso a Postgres/Storage desde el servidor |
| jose | Fase 3 | Firmar JWT de corta duración para RLS |
| supabase (CLI, dev) | Fase 3 | Migraciones y BD local |
| @anthropic-ai/sdk **o** openai | Fase 5 | Según proveedor elegido 🔶 |
| @playwright/test (dev) | Fase 7 | Pruebas e2e en viewports iPhone/iPad |

Sin librerías de componentes, gestores de estado ni ORM: RSC + Server Actions
cubren el estado del servidor; se evita peso innecesario en móvil.

## 4. Servicios externos

| Servicio | Para qué | Quién lo crea |
|---|---|---|
| Supabase (proyecto nuevo) | Postgres, RLS, Storage privado | Propietario |
| Proveedor de IA | RUBIO ASSISTANT, lectura de fotografías | Propietario (clave API) |
| Hosting Node.js (recomendado: Vercel) 🔶 | Ejecutar Next.js con HTTPS | Propietario |
| Programador de tareas (Vercel Cron o pg_cron) | Recordatorios y resúmenes (Fase 6) | Fase 6 |
| Web Push (VAPID, sin proveedor externo) | Notificaciones en PWA iOS ≥16.4 | Fase 6 |

Ninguna conexión está configurada todavía. No hay credenciales en el repositorio.

## 5. Variables de entorno

Definidas y validadas en `src/config/env.ts`; plantilla en `.env.example`.
Ninguna usa `NEXT_PUBLIC_`, así que ninguna llega al navegador.

| Variable | Fase | Descripción |
|---|---|---|
| `APP_TIMEZONE` | 1 | Zona para "hoy"/vencimientos (default `America/Mexico_City`) |
| `AUTH_SECRET` | 3 | ≥32 caracteres, cifra la sesión |
| `AUTH_URL` | 3 | URL pública (fuera de Vercel) |
| `SUPABASE_URL` | 3 | URL del proyecto |
| `DATABASE_URL` / `DATABASE_SSL` / `DATABASE_SSL_CA` | 4 | Conexión directa (sustituye a la clave service_role) |
| `SUPABASE_JWT_SECRET` | 3 | Firma de tokens que activan RLS |
| `SUPABASE_STORAGE_BUCKET` | 3 | Bucket privado (default `academic-files`) |
| `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL` / `AI_EFFORT` | 5 | Proveedor de IA (anthropic, claude-opus-5-5, medium) |
| `AI_DAILY_REQUEST_LIMIT` / `AI_MAX_OUTPUT_TOKENS` | 5 | Control de costos |

La validación es **perezosa por integración**: la app arranca sin IA, pero la
primera llamada al asistente falla con `MissingConfigurationError` y un mensaje
explícito — nunca con datos simulados.

## 6. Cómo se conectan los módulos

- **Agregar trabajo** → formulario (Server Action `createAssignment`) o texto
  libre → `ai.interpret()` devuelve un *borrador* estructurado (Zod) con campos
  faltantes marcados → si está completo y el propietario activó el registro
  directo, `assignments.create()`; si no, se muestra el borrador para confirmar.
  Fotografías: se suben a Storage privado tal cual (original intacto) y el
  modelo con visión extrae texto; el resultado se guarda aparte.
- **Mis pendientes** → `assignments.listClassified(now, tz)`: función pura que
  clasifica en urgente / próxima / en proceso / completada / vencida. "Vencida"
  se calcula (fecha < ahora y no completada), nunca se confunde con completada.
- **Mi rendimiento** → `grades` con `source` = `registered | estimated |
  pending_confirmation`; promedios ponderados calculados en servicios puros. Sin
  datos suficientes → estado explícito "aún no hay datos".
- **RUBIO ASSISTANT** → bucle de herramientas: el modelo pide
  `list_pending`, `get_subject_record`, `create_assignment`, `propose_plan`…;
  el ejecutor valida, verifica sesión y llama a `services/`. Acciones
  destructivas devuelven `requires_confirmation` y solo se ejecutan tras un
  segundo paso explícito del propietario. Cada acción queda en `activity_logs`.
- **Inteligencia** (riesgos, planificación, análisis) → servicios
  deterministas sobre datos reales; la IA solo redacta y prioriza a partir de
  sus resultados. Sin disponibilidad registrada, el plan es una lista ordenada,
  no un horario inventado.

## 7. Modelo de datos (borrador para Fase 3)

`profiles`, `user_preferences`, `academic_periods`, `subjects` (slug único por
propietario), `assignments` (estado, prioridad, fechas, puntos, `subject_id`),
`assignment_attachments` (ruta en Storage, mime, tamaño, hash para evitar
duplicados, texto OCR), `grades` (valor, máximo, ponderación, `source`),
`study_plans` / `study_sessions` (estado `proposed | accepted | rejected`),
`assistant_conversations` / `assistant_messages`, `notifications`,
`activity_logs`. Todas con `id uuid`, `owner_id`, `created_at`, `updated_at`
(trigger), FKs con `on delete` explícito, CHECKs de rango e índices por
`(owner_id, due_at)`, `(owner_id, status)`.

## 8. Seguridad

- Sin registro público. El propietario se crea con `scripts/create-owner.ts`,
  ejecutado manualmente con la clave de servicio; pide la contraseña por
  terminal (no por argumentos ni variables) y la guarda con Argon2id.
- Sesión: cookie HttpOnly, Secure, SameSite=Lax; expiración y rotación.
- Autorización en cada Server Action / Route Handler (`requireOwner()` en la
  capa de datos), además de `proxy.ts`. Ocultar botones no es seguridad.
- RLS en todas las tablas: `owner_id = auth.uid()`. El servidor consulta con un
  JWT de corta duración firmado con `SUPABASE_JWT_SECRET` (rol
  `authenticated`, `sub` = id del propietario) 🔶.
- Storage privado; descargas solo con URLs firmadas de pocos minutos
  generadas tras verificar sesión. Validación de tipo real (magic bytes), límite
  de tamaño y nombres generados por el servidor.
- Rate limiting del login persistido en Postgres (por usuario e IP) con
  bloqueo progresivo.
- Service Worker: solo cachea recursos estáticos y una instantánea de lectura
  marcada como privada; nunca respuestas de API ni archivos adjuntos. Al cerrar
  sesión se borra la caché.

## 9. Riesgos técnicos

| Riesgo | Mitigación |
|---|---|
| **Auth.js v5 sigue en beta** (5.0.0-beta.32) | Fijar versión exacta, cubrir con pruebas, aislar en `lib/auth`. Alternativa 🔶 abajo. |
| Auth.js no emite tokens de Supabase → RLS no se activa sola | JWT propio firmado para RLS. Verificar en Fase 3 que el proyecto acepte el secreto JWT (Supabase migra a llaves asimétricas; en ese caso se usa la llave de firma correspondiente). |
| Clave de servicio omite RLS | Uso restringido a login/bootstrap/cron en un módulo aislado; nunca en servicios de dominio. |
| Fechas y zonas horarias ("el viernes", "mañana") | Resolver fechas relativas en el servidor con `APP_TIMEZONE` y la fecha actual; el modelo devuelve expresiones, el servidor calcula; ambigüedad → confirmación. |
| Alucinaciones de la IA (fechas, calificaciones) | Salidas validadas con Zod; campos no presentes quedan `null` + pregunta; respuestas sobre registros siempre tras consultar herramientas. |
| Costos de IA | Límite diario, tope de tokens, registro de consumo por solicitud. |
| iOS: PWA y Web Push | Push solo con la app instalada en pantalla de inicio (iOS ≥16.4); almacenamiento de Safari puede purgarse → la caché offline es solo apoyo. |
| Fotografías grandes desde iPhone (HEIC) | Límite de tamaño, aceptar HEIC/JPEG/PNG/PDF; el original se guarda sin modificar. |

## 10. Decisiones que requieren aprobación 🔶

1. **Autenticación.** (A) Auth.js v5 beta como pide la especificación
   — *recomendado*, con versión fijada; (B) Supabase Auth (estable, RLS nativa,
   menos código propio) si se prefiere evitar una dependencia beta.
2. **Activación de RLS** con JWT firmado por el servidor (recomendado) frente a
   usar solo la clave de servicio con RLS como defensa pasiva (más simple, menos
   seguro).
3. **Proveedor de IA.** Recomendado: Anthropic Claude (herramientas y visión en
   un solo modelo, útil para fotografías de tareas). La capa es intercambiable.
4. **OCR** mediante la visión del modelo de IA (recomendado; mejor con fotos de
   cuadernos) en lugar de un motor OCR separado.
5. **Hosting.** Recomendado: Vercel (HTTPS, cron, despliegues por rama). Cualquier
   host Node 22 funciona.
6. **Contenido previo del README** (página de violinista): se conservó intacto
   en `docs/legacy/pagina-oficial-violinista.md`. Indicar si debe vivir en otro
   repositorio o eliminarse.

## 11. Implementación de la Fase 3

| Pieza | Archivo |
|---|---|
| Esquema (13 tablas, FKs compuestas por propietario) | `supabase/migrations/20261129000100_core_schema.sql` |
| RLS, permisos, esquema `private`, funciones de auth | `supabase/migrations/20261129000200_security.sql` |
| Bucket privado y políticas de Storage | `supabase/migrations/20261129000300_storage.sql` |
| Auth.js (Credentials, JWT, 7 días) | `src/auth.ts`, `src/auth.config.ts` |
| Verificación de credenciales (inyectable) | `src/lib/auth/authorize.ts` |
| Argon2id (19 MiB, t=2, p=1) | `src/lib/auth/password.ts` |
| Bloqueo progresivo (usuario 5 / IP 20 fallos) | `src/lib/auth/rate-limit.ts` |
| Comprobación optimista | `src/proxy.ts` |
| Verificación autoritativa (DAL) | `src/lib/auth/session.ts` → `requireOwner()` |
| Cliente bajo RLS (JWT de 5 min) | `src/lib/supabase/owner.ts`, `rls-token.ts` |
| Cliente service_role (solo auth) | `src/lib/supabase/admin.ts`, `src/data/auth-repository.ts` |
| Archivos: validación por firma de bytes, subida, URL firmada | `src/lib/storage/*` |
| Alta del propietario | `scripts/create-owner.ts` |

Decisiones tomadas en esta fase:
- **Integridad entre propietarios** con llaves foráneas compuestas
  `(id, owner_id)`: aun con un error en el código o en RLS, la base de datos
  no permite enlazar una actividad propia a una materia ajena.
- **"Vencida" no es un estado almacenado**; se calcula. El estado `completed`
  exige `completed_at` (CHECK), así que no pueden confundirse.
- **Credenciales fuera de la API**: `private.credentials` no está expuesto;
  solo funciones `SECURITY DEFINER` ejecutables por `service_role`.
- **Un solo propietario** garantizado por `admin_create_owner` (bloqueo de
  tabla + verificación).
- **Sesión**: cookie JWT cifrada de Auth.js (HttpOnly, SameSite=Lax, Secure en
  HTTPS), 7 días con renovación diaria. Cada página verifica además que el
  perfil siga existiendo.
- **Archivos**: tipo detectado por contenido (JPEG, PNG, WebP, HEIC/HEIF, PDF),
  15 MiB máx., ruta generada por el servidor, `upsert: false` (el original no
  se sobrescribe), sin política UPDATE en Storage.

## 12. Fase 4 — conexión directa y funciones académicas

### Conexión directa a PostgreSQL (decisión aprobada por el propietario)
El servidor se conecta con `DATABASE_URL` (pooler de transacciones de
Supabase). El usuario `postgres` de Supabase tiene BYPASSRLS, así que **nunca**
se consulta fuera de `src/lib/db/transaction.ts`, que en cada operación:

1. `BEGIN; SET LOCAL ROLE authenticated` (o `service_role` solo para auth);
2. `set_config('request.jwt.claims' | 'request.jwt.claim.sub', …, true)`;
3. verifica `current_user` y `auth.uid()` antes de ejecutar;
4. `COMMIT` o `ROLLBACK`; todo es LOCAL y desaparece al terminar.

`withOwnerTx` (src/lib/db/owner.ts) obtiene el propietario de la sesión
verificada en el servidor; las operaciones con varias escrituras son atómicas.
Pruebas: `tests/db/transaction.test.ts` usa un rol equivalente al `postgres` de
Supabase (BYPASSRLS, no superusuario) e incluye un control que demuestra que sin
el cambio de rol se verían datos ajenos. `npm run db:verify` repite las
comprobaciones contra la base real. La aplicación ya no usa la clave
service_role de Supabase.

### Archivos (límite de 4.5 MB por petición en Vercel)
El navegador sube el original directo a Storage con una URL firmada de un solo
uso generada por el servidor; después el servidor lo descarga y verifica
(tamaño, tipo real por contenido, SHA-256 para duplicados). Si no es válido lo
elimina. Las descargas usan URLs firmadas de 5 minutos tras verificar sesión.
**No probado contra Supabase Storage real** (no disponible en este entorno).

### Módulos
| Módulo | Lógica pura (probada) | Datos | Servicio | Interfaz |
|---|---|---|---|---|
| Materias / expediente | `validation/academic.ts` (slug) | `data/academic/subjects.ts` | `services/subjects.ts` | `/materias`, `/materias/[slug]` |
| Agregar trabajo | `domain/dates.ts` (zona horaria) | `data/academic/assignments.ts` | `services/assignments.ts` | `/agregar` |
| Mis pendientes | `domain/assignments.ts` (clasificación, orden, tiempo restante) | — | `services/overview.ts` | `/pendientes`, `/pendientes/[id]` |
| Archivos | `lib/storage/file-validation.ts` | `data/academic/attachments.ts` | `services/attachments.ts` | detalle + `/api/archivos/[id]` |
| Calificaciones / rendimiento | `domain/grades.ts` (promedios, ponderación, cumplimiento, evolución) | `data/academic/grades.ts` | `services/grades.ts`, `overview.ts` | `/rendimiento`, `/rendimiento/registrar` |
| Historial | — | `data/academic/activity.ts` | todas las escrituras | detalle de actividad |

### Reglas de negocio
- **Vencida** = fecha pasada y no completada (calculado). **Urgente** = entrega
  en ≤ 48 h. Completar una vencida la saca de vencidas.
- **Sin fecha de entrega** no se inventa: queda "Sin fecha" y al final.
- Sin hora = fin del día en `APP_TIMEZONE`.
- **Promedio oficial** solo con calificaciones *registradas*; las *estimadas*
  se muestran aparte con "~"; las *pendientes de confirmar* nunca promedian.
- **Ponderación** solo si todas las calificaciones de la materia la tienen; si
  es mixta, promedio simple y aviso.
- **Cumplimiento** = completadas / (completadas + vencidas).
- **Atención**: promedio registrado < 7 o actividades vencidas.
- **Evolución**: requiere calificaciones en al menos dos meses.
- Eliminar una actividad pide confirmación, borra sus archivos y conserva su
  calificación (sin enlace).

## 13. Fase 5 — RUBIO ASSISTANT

### Superficie
Messages API con un ciclo de herramientas propio (no Managed Agents): la
especificación exige una capa independiente del proveedor y herramientas que
se ejecuten en nuestro servidor con nuestros permisos, RLS y confirmaciones.

| Pieza | Archivo |
|---|---|
| Interfaz neutral (proveedor intercambiable) | `src/ai/types.ts` |
| Adaptador Anthropic (`claude-opus-5-5`, esfuerzo `medium`, caché automático, respaldo `fallbacks: "default"`) | `src/ai/providers/anthropic.ts` |
| Personalidad y reglas (estables, cacheables) + contexto por turno (fecha, calendario de 15 días, avisos) | `src/ai/prompts.ts` |
| 8 herramientas controladas (Zod) | `src/ai/tools/registry.ts` |
| Ciclo: máx. 6 pasos, límite diario, errores honestos | `src/ai/agent.ts` |
| Confirmación atómica de acciones pendientes | `src/ai/pending.ts` |
| Persistencia | `src/data/assistant.ts` (assistant_conversations / assistant_messages) |
| Interfaz | `/asistente`, `src/components/features/assistant-chat.tsx` |

### Garantías
- El modelo no ejecuta SQL: solo pide herramientas; los argumentos se validan
  y los errores vuelven al modelo, no se convierten en "éxitos".
- Cada herramienta corre en su propia transacción bajo RLS; nunca se mantiene
  una transacción abierta mientras se espera al modelo.
- **Eliminar** y **registrar calificaciones** siempre requieren confirmación.
  **Registrar actividad** también, salvo que el propietario active "Registrar
  sin confirmar" y la herramienta no detecte ambigüedad (falta de fecha o
  materia ambigua siempre se devuelven como error para que el modelo pregunte).
- Confirmar marca y ejecuta en la misma transacción con la fila bloqueada: un
  doble clic no duplica. El resultado se informa al modelo una sola vez en el
  siguiente turno.
- El historial se guarda en formato nativo y solo crece al final (requisito de
  los modelos actuales para conservar su razonamiento).
- Costos: límite diario `AI_DAILY_REQUEST_LIMIT` (cada llamada al modelo cuenta),
  `AI_MAX_OUTPUT_TOKENS`, máximo 6 pasos por mensaje, tokens registrados por llamada.

### Fotografías
El teléfono genera una **copia de análisis** (JPEG ≤ 1600 px; convierte HEIC);
el servidor valida su tipo por contenido y tamaño. El **original** no viaja al
modelo: queda en memoria y, cuando se crea la actividad, se adjunta sin
modificar vía Storage (si está configurado; si no, se informa que no se guardó).
PDF ≤ 2.5 MB se envían como documento.

### Pruebas
- `tests/db/assistant.test.ts`: ciclo con un proveedor guionizado contra la BD
  real (aislamiento, confirmaciones, límites, errores, historial append-only).
- `tests/e2e/assistant-flow.e2e.ts`: interfaz + adaptador real contra un
  **simulador** local de la API (formato de solicitud, herramientas,
  confirmación, fotografía). No evalúa la calidad del modelo.
- **Pendiente:** prueba con la API real de Anthropic (requiere la clave).

## 14. Fase 6 — Inteligencia y automatización

| Pieza | Lógica pura (probada) | Servicio | Interfaz |
|---|---|---|---|
| Riesgos | `domain/risks.ts` | `services/insights-core.ts` | Inicio (críticos/importantes), Mis pendientes, RUBIO `detectar_riesgos` |
| Planificación | `domain/planning.ts` | `generatePlan` + `data/plans.ts` | `/pendientes/plan`, RUBIO `proponer_plan` |
| Recordatorios | `domain/reminders.ts` | `syncReminders` + `data/notifications.ts` | Inicio (avisos), `/api/cron/recordatorios` |
| Reporte | — | `buildWeeklyReport` | `/rendimiento/reporte` (imprimible), RUBIO `reporte_semanal` |
| Preferencias | — | `data/preferences.ts` | `/ajustes` |

Migración `0400`: disponibilidad de estudio por día (opcional), índice de
avisos visibles y un solo plan vigente por alcance y día.

### Reglas
- **Riesgos**: vencida (crítico), entrega en < 48 h sin empezar (importante),
  3+ entregas el mismo día en los próximos 14 días, 4+ actividades abiertas en
  una materia, promedio registrado < 7 (< 6 crítico). Sin calificaciones no hay
  riesgo de rendimiento. Siempre con icono y etiqueta, no solo color.
- **Planes**: diario (vencidas, urgentes, en proceso) o semanal (lo que vence
  en 7 días). **Sin disponibilidad no hay horarios ni duraciones**: solo orden,
  máximo 3 por día, trabajando un día antes de la entrega. Con disponibilidad,
  duraciones *estimadas* por tipo y capacidad por día; lo que no cabe se reporta
  como conflicto. Estados: propuesta → aceptado → aceptado con cambios; o
  rechazado. Ajustar una propuesta no la acepta.
- **Avisos**: N horas antes de la entrega (configurable, máx. 5), vencidas,
  resumen diario (7:00, solo si hay algo) y semanal (lunes). Clave de
  deduplicación: nunca se repiten. Se ocultan si la actividad se completó.
  Se generan al abrir el inicio y con el proceso programado.
- **Proceso programado**: `GET /api/cron/recordatorios` con
  `Authorization: Bearer CRON_SECRET` (comparación en tiempo constante; sin
  secreto configurado responde 503). `vercel.json` lo ejecuta a diario
  (13:00 UTC = 7:00 en CDMX; el plan gratuito de Vercel solo permite cron diario).
- **Push** al iPhone: requiere la PWA instalada (Fase 7); la columna `sent_at`
  ya está preparada.

## 15. Fase 7 — PWA y optimización

| Pieza | Archivo |
|---|---|
| Manifiesto (standalone, iconos normales y adaptables, accesos directos) | `src/app/manifest.ts` |
| Iconos generados desde el logotipo vectorial | `scripts/generate-icons.mts` → `public/icons/`, `src/app/apple-icon.png` |
| Metadatos de iPhone/iPad (pantalla completa, barra de estado) | `src/app/layout.tsx` |
| Service worker | `public/sw.js` (registro: `src/components/layout/service-worker.tsx`) |
| Página sin conexión (pública, sin datos) | `/sin-conexion` |
| Push: suscripciones (RLS) | migración `0500`, `src/data/push.ts` |
| Push: envío (web-push, VAPID, aes128gcm) | `src/lib/push/send.ts`, `src/services/push-core.ts` |
| Push: interfaz por dispositivo | `/ajustes` → `src/components/features/push-settings.tsx` |
| CSP y cabeceras | `next.config.ts` |

### Sin conexión (decisión de seguridad)
- Solo se guarda una copia de lectura de **inicio, pendientes y rendimiento**, en
  la caché privada del dispositivo (Cache API), máx. 7 días. Nunca `/api/*`
  (archivos, autenticación), POST, Server Actions ni datos RSC.
- Al **cerrar sesión** o llegar a `/acceso` se borran las copias.
- Sin conexión se indica "Sin conexión · vista guardada". Registrar o
  modificar requiere conexión.

### Push
- iPhone/iPad: solo con la app instalada en la pantalla de inicio (iOS 16.4+);
  Ajustes explica cómo instalarla.
- Solo se aceptan suscripciones HTTPS de Apple, Google, Mozilla o Microsoft.
- El proceso programado genera avisos y los envía (últimas 24 h, sin duplicar);
  los dispositivos que responden 404/410 se eliminan.

### Seguridad y calidad
- CSP: solo recursos propios; conexiones al propio dominio y a Supabase;
  `frame-ancestors 'none'`. `sw.js` sin caché y con CSP propia.
- Prueba automática en 11 páginas: axe (WCAG 2.1 AA) sin violaciones graves,
  controles ≥ 24×24 px (WCAG 2.2), sin desbordamiento en iPhone SE, iPhone 15
  Pro e iPad vertical/horizontal, sin violaciones de CSP ni errores de JavaScript.
