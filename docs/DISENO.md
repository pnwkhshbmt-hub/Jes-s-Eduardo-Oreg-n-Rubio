# Sistema visual — ORÉGON Intelligence

## Marcas
- **ORÉGON Intelligence** (`OregonMark`): anillo abierto —la infraestructura—
  con un punto dorado en la apertura: la orden del propietario entrando al sistema.
- **RUBIO ASSISTANT** (`RubioMark`): núcleo dorado dentro de una órbita tenue con
  un arco activo: el operador que escucha y ejecuta.
- Ambas en retícula 48×48, mismo radio y trazo. Código: `src/components/brand/marks.tsx`.
  Favicon: `src/app/icon.svg`.

## Color (tokens Tailwind en `globals.css`)
| Token | Hex | Uso |
|---|---|---|
| `ink` | #101113 | Fondo |
| `ink-soft` | #191919 | Superficies |
| `gold` | #C5A46D | Acento, acción primaria, estado activo — con moderación |
| `ivory` | #E8E1D5 | Texto principal |
| `mist` | #929292 | Texto secundario, iconos inactivos |

## Tipografía
- Titulares: Cormorant Garamond 300 (`font-display`) — tono ejecutivo.
- Interfaz: Geist. Etiquetas en versalitas con tracking amplio (0.3em).
- Campos de texto a 16 px para evitar el zoom automático de Safari.

## Iconografía
Lineal propia, trazo 1.5, retícula 24×24 (`src/components/ui/icons.tsx`).

## Navegación
Solo las cuatro acciones. iPhone: barra inferior con zona segura.
iPad / ≥768 px: riel lateral. El logotipo lleva al inicio.

## Estados
`StateView` (sin información · error · éxito · sin conexión), `Skeleton`
(cargando, `loading.tsx`), `error.tsx`, `not-found.tsx`, indicador de conexión
en la cabecera (solo visible sin red).

## Movimiento
Entrada `animate-rise` (600 ms, ease-out, escalonada). Se desactiva con
`prefers-reduced-motion`.
