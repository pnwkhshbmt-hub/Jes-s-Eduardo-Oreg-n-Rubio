# ORÉGON Intelligence

**Your command. Our execution.**

Sistema académico inteligente y privado de Jesús Eduardo Orégon Rubio, con su
asistente **RUBIO ASSISTANT**. PWA para iPhone y iPad.

## Estado

| Fase | Estado |
|---|---|
| 1. Fundación | ✅ Completa |
| 2. Diseño | ✅ Identidad, acceso, dashboard y navegación |
| 3. Base de datos y seguridad | ✅ Código y pruebas locales — falta conectar tu proyecto de Supabase |
| 4. Funciones académicas | Pendiente |
| 5. RUBIO ASSISTANT | Pendiente |
| 6. Inteligencia y automatización | Pendiente |
| 7. PWA y optimización | Pendiente |

El acceso (Auth.js + Argon2id + bloqueo progresivo), el esquema con RLS y el
almacenamiento privado están implementados y probados contra PostgreSQL local.
Sin configuración, toda la aplicación redirige a `/acceso` (falla cerrado).
Los módulos académicos muestran "este módulo aún no está activo" hasta la Fase 4.

## Requisitos

- Node.js ≥ 22.12
- npm 10

## Uso

```bash
npm install
cp .env.example .env.local   # completar cuando cada fase lo requiera
npm run dev                  # http://localhost:3000
npm run check                # lint + typecheck + pruebas unitarias
npm run test:db              # migraciones y RLS (requiere PostgreSQL local)
npm run test:e2e             # flujo de acceso en navegador (requiere build + PostgreSQL)
npm run owner:create         # crear la cuenta del propietario (ver docs/CONFIGURACION.md)
npm run build
```

## Documentación

- [Arquitectura y decisiones pendientes](docs/ARQUITECTURA.md)
- [Sistema visual](docs/DISENO.md)
- [Configuración que necesita el propietario](docs/CONFIGURACION.md)

## Stack

Next.js 16 (App Router) · React 19 · TypeScript estricto · Tailwind CSS 4 ·
Zod · Vitest · Supabase (Postgres + RLS + Storage privado) · Auth.js v5
(Credentials) · Argon2id. Próxima: proveedor de IA desde el servidor (Fase 5).
