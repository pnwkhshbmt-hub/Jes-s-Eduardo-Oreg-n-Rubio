# Configuración que necesita el propietario

> **Publicación actual: Netlify** — https://oregon-intelligence.netlify.app
> Ya configurado por el asistente: `AUTH_SECRET`, `AUTH_URL`, `CRON_SECRET`,
> `SETUP_TOKEN`, claves VAPID, `APP_TIMEZONE`, función de recordatorios cada hora.
>
> **Lo único que falta (sin terminal):**
> 1. Crear el proyecto gratuito en https://supabase.com.
> 2. Copiar la cadena de **Connect → Transaction pooler** (con tu contraseña).
> 3. Abrir https://oregon-intelligence.netlify.app/configurar con el código de
>    configuración y pegar la cadena en "Guardar y conectar". Se prueba la
>    conexión y se guarda **cifrada** (AES-256-GCM) en Netlify Blobs mediante la
>    función `oregon-config` (autenticada con HMAC; solo acepta `DATABASE_URL`).
>    Una variable de entorno `DATABASE_URL` en Netlify tiene prioridad si existe.
> 4. En la misma página: preparar la base de datos, verificarla y crear tu cuenta.
>
> Las secciones siguientes describen la alternativa con terminal (scripts).

Nunca pegues claves en chats, issues ni commits. Solo en `.env.local` (tu
computadora) y en las variables de entorno del hosting.

## Fase 3 — Supabase y acceso

### 1. Proyecto de Supabase
1. Crea un proyecto en https://supabase.com (región cercana, p. ej. `us-east-1`).
2. *Connect → Transaction pooler*: copia la cadena de conexión (puerto 6543)
   con la contraseña de la base de datos → `DATABASE_URL` (solo servidor).
   *Database Settings → SSL Configuration*: descarga el certificado y pon su
   contenido (PEM en una línea, saltos como `\n`) en `DATABASE_SSL_CA`.
3. *Project Settings → API Keys* (para archivos):
   - **Project URL** → `SUPABASE_URL`
   - **anon / publishable** → `SUPABASE_ANON_KEY`
   - La clave **service_role ya no es necesaria** para la aplicación.
4. *Project Settings → JWT Keys*: copia el **Legacy JWT secret** (HS256) →
   `SUPABASE_JWT_SECRET`.
   - Si tu proyecto usa únicamente llaves de firma asimétricas y no muestra
     un secreto HS256, **avísame antes de continuar**: hay que ajustar
     `src/lib/supabase/rls-token.ts` para firmar con una llave importada.
5. *Project Settings → Data API*: deja expuesto solo el esquema `public`
   (el esquema `private` **no** debe exponerse).

### 2. Aplicar las migraciones
Con la CLI de Supabase en tu computadora:

```bash
npx supabase login
npx supabase link --project-ref <ref-del-proyecto>
npx supabase db push        # aplica supabase/migrations/*.sql en orden
```

### 3. Variables
```bash
cp .env.example .env.local
openssl rand -base64 48     # → AUTH_SECRET
```
Completa `AUTH_SECRET`, `DATABASE_URL`, `DATABASE_SSL_CA` y las variables de
Supabase Storage. Para pruebas locales usa una base local, **nunca** la de producción. Fuera de Vercel,
define también `AUTH_URL` (URL pública con https).

### 4. Verificar la seguridad de la conexión
```bash
npm run db:verify
```
Debe terminar con "✓ Verificación completa". Si algo falla, no uses la
aplicación y avísame con la salida (no contiene secretos).

### 5. Crear tu cuenta de propietario
```bash
npm run owner:create
```
Te pide usuario, nombre y contraseña (mínimo 12 caracteres; no se muestra al
escribir). Crea la cuenta, tus preferencias y las 12 materias. Solo puede
existir un propietario.

Cambiar la contraseña (también desbloquea el acceso):
```bash
npm run owner:create -- --reset
```

## Fase 5 — RUBIO ASSISTANT
1. Crea una clave API en https://platform.claude.com (Claude Console → API keys).
2. En el hosting (y en `.env.local`): `AI_PROVIDER=anthropic`, `AI_API_KEY=<tu clave>`.
   Opcionales: `AI_MODEL` (por defecto `claude-opus-5-5`), `AI_EFFORT`
   (`low`/`medium`/`high`, por defecto `medium`), `AI_DAILY_REQUEST_LIMIT`
   (por defecto 200 llamadas al día), `AI_MAX_OUTPUT_TOKENS`.
3. Configura también un **límite de gasto mensual** en la Console de Anthropic.
4. Abre RUBIO y prueba: "¿Qué tengo que entregar esta semana?".

Referencia de precio (Claude Opus 5.5): $4 por millón de tokens de entrada y
$20 por millón de salida; el prefijo repetido (instrucciones y herramientas) se
cachea y cuesta mucho menos.

## Fase 6 — Recordatorios programados
1. Genera un secreto: `openssl rand -base64 48` → `CRON_SECRET` en Vercel.
2. `vercel.json` ya programa el proceso a diario (7:00 en CDMX). Vercel envía el
   secreto automáticamente.
3. Sin esto, los avisos igual aparecen cada vez que abres el inicio.
4. En **Ajustes** elige cuándo avisarte, los resúmenes y (opcional) tu tiempo
   disponible para estudiar.

## Fase 7 — Instalación y notificaciones
1. Claves de notificaciones (una sola vez):
   ```bash
   npx web-push generate-vapid-keys
   ```
   En Vercel: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y
   `VAPID_SUBJECT=mailto:tu-correo` (no uses localhost: Safari lo rechaza).
2. En el iPhone/iPad: abre la URL en **Safari** → Compartir → **Agregar a
   pantalla de inicio**. Abre ORÉGON desde el icono.
3. Dentro de la app: **Ajustes → Activar notificaciones** → Permitir →
   **Enviar prueba**.

## Lista final de variables (Vercel)

| Variable | Obligatoria | Para qué |
|---|---|---|
| `AUTH_SECRET` | Sí | Sesiones |
| `DATABASE_URL`, `DATABASE_SSL_CA` | Sí | Base de datos (conexión directa) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET` | Para archivos | Fotografías y documentos |
| `AI_PROVIDER=anthropic`, `AI_API_KEY` | Para RUBIO | Asistente |
| `CRON_SECRET` | Recomendada | Recordatorios programados |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Para push | Notificaciones al iPhone |
| `APP_TIMEZONE` | No (CDMX) | Zona horaria |

Después de desplegar: `npm run db:verify` (con tu `.env.local`) debe terminar
en "✓ Verificación completa".
