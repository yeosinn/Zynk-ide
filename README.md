# ZynkIDE

Mini-IDE minimalista (*Local-First* + Social) construido con **Tauri v2 + Rust + React + TypeScript + Tailwind CSS** y un backend en **Docker + PostgreSQL** para conectar mediante **Cloudflare Tunnel**.

## Qué incluye

- **Interfaz minimalista sin bordes ("Zynk Obsidian"):** Titlebar personalizada, Activity Rail, paleta `Ctrl+K`, Modo Zen (`Ctrl+\`), tema Oscuro/Claro y consola acoplada (`Ctrl+J`).
- **Academia Interactiva (4 Tracks · 14 Misiones):** *Lógica Visual*, *JS/TS Moderno*, *Web/APIs* y *Bots*, con preguntas *Predice la Salida*, retos *Bug Hunt*, *Audita a la IA* y validación real en Node/Bun (`node:assert/strict`).
- **Flujo Rayos X (`@xyflow/react`):** Visualización interactiva de nodos de flujo y generación de código en el Track visual.
- **Tutor Socrático IA + Notas:** Pistas progresivas curadas + chat socrático opcional con **Ollama local** o APIs compatibles OpenAI, más notas por misión guardadas en **SQLite local**.
- **Editor de Proyectos Locales:** Abre cualquier carpeta (`Ctrl+O`), crea archivos/carpetas o genera plantillas (*CLI*, *Mini API HTTP*, *Bot Discord*), ejecuta scripts y procesos en segundo plano (`Start/Stop`), usa la terminal Shell y haz commits locales con Git.
- **Social y Pair Programming:** Registro/Login, amigos por `@username` o código `ZYNK-XXXX`, presencia en vivo por WebSocket (`/ws`), logros, snapshots compartidos en modo lectura, comparación de soluciones y edición colaborativa en tiempo real con **Yjs** (`/collab/:roomId`).

## Estructura del Proyecto

- `apps/desktop/` — App de escritorio (Tauri v2 + Rust + SQLite + React + CodeMirror 6 + React Flow + Yjs).
- `apps/server/` — API Fastify + PostgreSQL + WebSockets (`/ws` y `/collab/:roomId`) en Docker.
- `packages/shared/` — Tipos compartidos entre desktop y server.
- `docs/` — [SUPER_PLAN.md](./docs/SUPER_PLAN.md).

## Arrancar en local

```bash
npm install
npm run dev:desktop
```

## Despliegue del servidor en VPS (Docker + Cloudflare Tunnel)

`apps/server/docker-compose.yml` expone el servicio API/WebSocket **únicamente en loopback** en el puerto `47291` (`127.0.0.1:47291 -> 4000`):

```bash
cd apps/server
cp .env.example .env
# Configura POSTGRES_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET y CORS_ORIGIN
docker compose up -d --build
```

En Cloudflare Zero Trust, apunta tu *Public Hostname* a:

```text
Service Type: HTTP
URL: http://127.0.0.1:47291
```
