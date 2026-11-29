# Configuración que necesita el propietario

Nada de esto es necesario para la Fase 1. Se pedirá en cada fase.

## Fase 3 — Supabase y acceso

1. Crear un proyecto en https://supabase.com (región cercana, p. ej. `us-east`).
2. En *Project Settings → API* copiar `Project URL` y la clave `service_role`.
3. En *Project Settings → JWT* copiar el secreto JWT (o la llave de firma, según
   el tipo de proyecto).
4. Generar `AUTH_SECRET`: `openssl rand -base64 48`.
5. Guardar todo en `.env.local` (local) y en las variables del hosting.
   **Nunca** en el repositorio ni en chats.
6. Ejecutar `npm run owner:create` (se añadirá en la Fase 3) para crear la
   cuenta del propietario; la contraseña se escribe en la terminal.

## Fase 5 — Inteligencia artificial

1. Crear una clave API en el proveedor elegido.
2. Definir `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` y los límites de consumo.
3. Configurar un límite de gasto mensual también en el panel del proveedor.

## Fase 7 — Instalación en iPhone/iPad

Abrir la URL en Safari → Compartir → *Agregar a pantalla de inicio*.
