# Contribuir a ZynkIDE

¡Gracias por ayudar a construir **ZynkIDE**!

## Estructura del repositorio

- `apps/desktop/` — App de escritorio (Tauri v2 + Rust + React + TypeScript + Tailwind v4).
- `apps/server/` — API ligera y WebSocket para funciones sociales y sincronización.
- `packages/shared/` — Tipos compartidos.
- `curriculum/` — Tracks y retos educativos.

## Requisitos locales

- Node.js 22+ (recomendado Node 24+)
- Rust + Cargo (`rustup`)
- En Linux: dependencias de sistema de Tauri (`libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`).

## Cómo empezar

```bash
npm install
npm run dev:desktop
```

## Cómo añadir o mejorar retos

1. Cada reto incluye micro-teoría directa, código inicial limpio, pistas progresivas y tests unitarios reales.
2. Asegúrate de ejecutar `npm --workspace=apps/desktop run build` y `cargo check` dentro de `apps/desktop/src-tauri` antes de abrir un Pull Request.
3. Nunca incluyas credenciales, tokens ni archivos `.env` reales en tus commits.
