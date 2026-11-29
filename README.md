# ORÉGON Intelligence

**Your command. Our execution.**

Sistema académico inteligente y privado de Jesús Eduardo Orégon Rubio, con su
asistente **RUBIO ASSISTANT**. PWA para iPhone y iPad.

## Estado

| Fase | Estado |
|---|---|
| 1. Fundación | ✅ Base técnica lista — arquitectura en revisión |
| 2. Diseño | Pendiente |
| 3. Base de datos y seguridad | Pendiente |
| 4. Funciones académicas | Pendiente |
| 5. RUBIO ASSISTANT | Pendiente |
| 6. Inteligencia y automatización | Pendiente |
| 7. PWA y optimización | Pendiente |

Todavía no hay autenticación, base de datos ni IA conectadas. La única ruta
funcional es la página provisional y `GET /api/health`.

## Requisitos

- Node.js ≥ 22.12
- npm 10

## Uso

```bash
npm install
cp .env.example .env.local   # completar cuando cada fase lo requiera
npm run dev                  # http://localhost:3000
npm run check                # lint + typecheck + pruebas
npm run build
```

## Documentación

- [Arquitectura y decisiones pendientes](docs/ARQUITECTURA.md)
- [Configuración que necesita el propietario](docs/CONFIGURACION.md)

## Stack

Next.js 16 (App Router) · React 19 · TypeScript estricto · Tailwind CSS 4 ·
Zod · Vitest. Próximas fases: Supabase (Postgres + RLS + Storage), Auth.js,
proveedor de IA desde el servidor.
