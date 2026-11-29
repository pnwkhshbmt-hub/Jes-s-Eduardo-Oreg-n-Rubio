# Configuración que necesita el propietario

Nunca pegues claves en chats, issues ni commits. Solo en `.env.local` (tu
computadora) y en las variables de entorno del hosting.

## Fase 3 — Supabase y acceso

### 1. Proyecto de Supabase
1. Crea un proyecto en https://supabase.com (región cercana, p. ej. `us-east-1`).
2. *Project Settings → API Keys*: copia
   - **Project URL** → `SUPABASE_URL`
   - **anon / publishable** → `SUPABASE_ANON_KEY`
   - **service_role / secret** → `SUPABASE_SERVICE_ROLE_KEY` (solo servidor)
3. *Project Settings → JWT Keys*: copia el **Legacy JWT secret** (HS256) →
   `SUPABASE_JWT_SECRET`.
   - Si tu proyecto usa únicamente llaves de firma asimétricas y no muestra
     un secreto HS256, **avísame antes de continuar**: hay que ajustar
     `src/lib/supabase/rls-token.ts` para firmar con una llave importada.
4. *Project Settings → Data API*: deja expuesto solo el esquema `public`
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
Completa `AUTH_SECRET` y las cuatro variables de Supabase. Fuera de Vercel,
define también `AUTH_URL` (URL pública con https).

### 4. Crear tu cuenta de propietario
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

## Fase 5 — Inteligencia artificial
1. Crea una clave API en Anthropic (console.anthropic.com).
2. Define `AI_PROVIDER=anthropic`, `AI_API_KEY`, `AI_MODEL` y los límites.
3. Configura también un límite de gasto mensual en el panel del proveedor.

## Fase 7 — Instalación en iPhone/iPad
Abrir la URL en Safari → Compartir → *Agregar a pantalla de inicio*.
