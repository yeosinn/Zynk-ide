# ZynkIDE

IDE minimalista (**Desktop + Web + Social**) construido con **Tauri v2 + Rust + Monaco Editor + xterm.js + React 19 + TypeScript + Tailwind CSS**, junto a un backend **Fastify 5 + PostgreSQL 17 + WebSockets** desplegable en Docker + Cloudflare Tunnel.

## Qué incluye

- **IDE Principal Minimalista:** Barra de título personalizada sin bordes nativos (`decorations: false`), pantalla Welcome con **Proyectos recientes**, proyecto demo TypeScript interactivo, paleta de comandos `Ctrl+K`, Modo Zen (`Ctrl+\`), 6 temas integrados + importador JSON de VS Code.
- **Monaco IntelliSense Multi-Archivo + Snippets:** Web Workers locales empaquetados con Vite, autocompletado cruzado entre archivos `.ts`/`.tsx`/`.js`/`.json` y carga automática de **VS Code `.code-snippets`**.
- **Terminal PTY Interactiva Real:** Pseudo-terminal nativo en Rust (`portable-pty`) conectado a `@xterm/xterm` (`PowerShell`/`bash`/`zsh`) sincronizado al tema activo + consola Web interactiva para el proyecto demo en `ide.zynkapp.es`.
- **Explorador, Búsqueda Global & Git Visual:** Árbol de archivos con CRUD, búsqueda de texto con salto directo de línea/columna, panel Git con **Diff Viewer** vs `HEAD` y commits locales.
- **Agente IA + Checkpoints + MCP `stdio`:** Proveedores configurables (**Ollama local**, **Gemini**, **Claude**, **OpenAI-compatible**), revisión por Diff con rollback seguro en `.zynk/checkpoints/`, escáner de **`SKILL.md` / `AGENTS.md`** e **Inspector en vivo de herramientas MCP (`tools/list` y `tools/call`)** en `.zynk/mcp.json`.
- **Apartado Aprender (4 Tracks · 14 Misiones):** Sección integrada de rutas guiadas, *Predice la Salida*, *Bug Hunt*, *Audita a la IA*, diagrama **X-Ray Flow (`@xyflow/react`)**, notas SQLite locales y tests automáticos en runtime Node/Bun.
- **Social y Colaboración en Vivo:** Registro/Login, amigos por `@username` o código `ZYNK-XXXX`, presencia en vivo por WebSocket (`/ws`), logros, snapshots compartidos y edición colaborativa en tiempo real con **Yjs** (`/collab/:roomId`).

## Estructura del Proyecto

- `apps/desktop/` — App principal Tauri v2 + Rust (`portable-pty`, `rusqlite`, cliente MCP `stdio`) + React + Monaco + xterm.js + Yjs.
- `apps/server/` — API Fastify 5 + PostgreSQL 17 + WebSockets (`/ws` y `/collab/:roomId`).
- `packages/shared/` — Contratos y tipos TypeScript compartidos.
- `docs/` — [SUPER_MEGA_PLAN.md](./docs/SUPER_MEGA_PLAN.md).

## Arrancar en local

```bash
npm install
npm --workspace=apps/desktop run dev
```

## Despliegue en VPS (Docker + Cloudflare Tunnel)

El `docker-compose.yml` raíz levanta PostgreSQL 17, la API y el cliente Web en loopback (`127.0.0.1:4242` Web / `127.0.0.1:4343` API):

```bash
cp .env.example .env
# Configura POSTGRES_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGIN y VITE_API_URL
docker compose up -d --build
```
