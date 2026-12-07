# ZynkIDE — Super Mega Mega Plan (v3 · IDE-Principal Edition)

> **Nueva dirección del producto:** **ZynkIDE** deja de ser "una academia con editor" y pasa a ser **un IDE principal moderno, rápido y minimalista** (estilo Zed / Linear / Antigravity / Cursor), con un **apartado dedicado para Aprender (Academia interactiva)** y un módulo **Social & Colaboración en tiempo real** integrados sin estorbar al flujo profesional de código.

---

## 1. Visión y Filosofía de Producto

1. **IDE primero (`Editor` al arrancar):** Al abrir ZynkIDE entras directamente en tu espacio de desarrollo: barra de título minimalista sin bordes nativos (`decorations: false`), Activity Rail lateral limpia, Explorador, Búsqueda global, Control Git con Diff, **Monaco Editor** con IntelliSense multi-archivo, **Terminal PTY interactiva real**, y **Agente IA multi-proveedor + MCP**.
2. **Aprender como apartado integrado (`Aprender`):** Un clic en la barra lateral o en el selector superior (`IDE` · `Aprender` · `Social`) abre el apartado de rutas guiadas, teoría concisa, X-Ray Flow (diagrama de flujo en vivo) y tests automáticos ejecutados en tu runtime local. Lo que aprendes lo aplicas inmediatamente en el IDE principal.
3. **Minimalismo obsesivo:** Cada vista muestra solo la información útil del momento, usando tokens CSS sincronizados al 100% con los temas de Monaco y xterm.js (sin contrastes rotos ni paneles recargados).
4. **Híbrido Desktop + Web real:**
   - **Desktop (`Tauri v2` + `Rust` + `SQLite`):** Acceso completo al disco, PTY shell real (`PowerShell`/`bash`/`zsh`), servidores MCP por `stdio`, Git nativo, Checkpoints IA locales y ejecución Node/Bun/Deno/Rust.
   - **Web (`https://ide.zynkapp.es`):** Mismo frontend conectado al backend (`https://apide.zynkapp.es`), con **Workspace Virtual interactivo** en navegador para probar proyectos completos, colaborar por Yjs, usar los temas y explorar el apartado Aprender sin instalar nada.
5. **Honestidad técnica total:** No vendemos compatibilidad falsa con binarios propietarios de VS Code (`vscode.*` Extension Host de Electron/Node), pero **sí** soportamos de forma real los estándares abiertos que comparten Antigravity, Cursor, Zed y VS Code: `SKILL.md`, `AGENTS.md`, servidores **MCP (`stdio`)**, temas **JSON de VS Code** y **`.code-snippets`**.

---

## 2. Arquitectura del Sistema ("Acabar el programa de 1")

```mermaid
flowchart LR
  UI["ZynkIDE UI (React 19 + Tailwind v4)"] --> IDE["IDE Principal (Monaco + Explorer + Search + Git + Terminal PTY)"]
  UI --> LEARN["Apartado Aprender (Rutas, Misiones, Tests, X-Ray Flow)"]
  UI --> EXT["Motor IA, Skills, Temas & MCP"]
  UI --> SOC["Social & Live Collab (Yjs CRDT + WebSocket)"]

  IDE <--> BR["Tauri IPC Bridge / Web Virtual FS"]
  BR <--> RUST["Rust Core (portable-pty + rusqlite + MCP stdio + Git/FS)"]
  EXT <--> AI["OpenAI / Anthropic / Gemini / Ollama / OpenRouter"]
  SOC <--> API["apide.zynkapp.es (Fastify 5 + PostgreSQL 17 + WS)"]
```

### Mapa de Vistas y Navegación

| Zona | Modo | Contenido |
|---|---|---|
| **Principal (por defecto)** | **IDE (`editor`)** | Barra lateral con **Explorador**, **Buscar en archivos**, **Git + Diff**, **Terminal PTY real (`xterm.js`)**, Welcome screen con **Proyectos recientes**, Abrir carpeta (`Ctrl+O`), Plantillas rápidas y Proyecto Demo Web. |
| **Motor & Extensiones** | **IA, MCP & Temas (`extensions`)** | Galería de temas sincronizados (Obsidian, Light, Dracula, Nord, Monokai, Tokyo Night), importador de temas **VS Code JSON**, snippets `.code-snippets`, escáner de **`SKILL.md` / `AGENTS.md`** e **Inspector en vivo de herramientas MCP (`tools/list` y `tools/call`)**. |
| **Secundario inferior** | **Aprender (`learn`)** | Vista unificada de **Rutas y Misiones** (4 tracks · 14 misiones ejecutables) + Studio con instrucciones, X-Ray visual (`@xyflow/react`), pista guiada y test runner real. |
| **Secundario inferior** | **Social (`social`)** | Perfil + cuenta (`apide.zynkapp.es`), lista de amigos con presencia online en tiempo real, logros desbloqueados, snapshots compartidos y salas **Live Share / Yjs** en vivo. |

---

## 3. Bloques Técnicos Clave del IDE Completo

### A. Editor de Código e IntelliSense (`Monaco 0.58 + TS Language Service`)
- Web Workers locales empaquetados con Vite (`editor.worker`, `ts.worker`, `json.worker`, `css.worker`, `html.worker`) sin dependencia de CDN.
- **IntelliSense multi-archivo real:** Al abrir un proyecto local (o virtual), los archivos `.ts`, `.tsx`, `.js`, `.jsx`, `.json` se registran como modelos URI dentro de Monaco (`file:///...`) para que el autocompletado de funciones, tipos e imports entre archivos funcione de verdad.
- Carga dinámica de **VS Code `.code-snippets`** y autocompletado contextual de **Skills (`SKILL.md`)**.
- **Diff Viewer nativo (`ZynkDiffViewer`)** para revisar cambios propuestos por la IA o cambios de Git antes de aplicar/hacer commit.

### B. Terminal PTY Interactiva Real (`portable-pty` + `@xterm/xterm`)
- En **Tauri Desktop**, Rust levanta un pseudo-terminal real (`portable-pty`) conectado al shell nativo (`powershell.exe` / `pwsh` en Windows, `$SHELL` en Linux/macOS).
- Streaming bidireccional de entrada/salida (`pty_spawn`, `pty_write`, `pty_resize`, `pty_kill`) con ajuste automático de filas/columnas (`@xterm/addon-fit`) y paleta de colores sincronizada al tema activo.
- Soporta comandos interactivos reales (`npm run dev`, REPL de Node, `git`, `vim`, servidores locales con puerto).
- En modo **Web**, ofrece consola de ejecución conectada al entorno virtual / comandos disponibles con aviso claro de entorno sandboxed.

### C. Búsqueda Global, Git Visual y Proyectos Recientes
- **Proyectos Recientes (`recent_workspaces` en SQLite):** Recuerda tus últimas carpetas abiertas con fecha y nombre para reabrir en 1 clic desde la pantalla Welcome del IDE.
- **Búsqueda en el Workspace (`search_workspace_files` en Rust):** Recorre archivos de texto ignorando `node_modules`, `.git`, `target`, `dist`, devolviendo archivo, línea, columna y extracto para saltar directo en Monaco.
- **Panel Git integrado:** Estado de rama y archivos (`M`, `A`, `?`, `D`), inicializar repo, mensaje de commit y vista previa rápida.

### D. Agente IA + MCP Stdio + Checkpoints Seguros
- **Multi-proveedor real:** OpenAI, Anthropic, Google Gemini, OpenRouter y **Ollama local** (`localhost:11434`), configurable en Ajustes sin bloquear ninguna clave en el repo.
- **Contexto multi-archivo + herramientas:** El agente lee el árbol del workspace, el archivo abierto, errores de consola/terminal y skills activas (`SKILL.md` / `AGENTS.md`).
- **Cliente MCP real por `stdio` en Rust (`mcp.rs`):** Lee `.zynk/mcp.json` / `.mcp.json`, inicia el proceso servidor JSON-RPC 2.0 (`initialize` -> `tools/list` -> `tools/call`) y permite inspeccionar y ejecutar herramientas MCP reales desde el IDE o el Agente.
- **Checkpoints y Rollback en 1 clic:** Antes de aplicar código generado al archivo activo, Rust guarda copia de seguridad en `.zynk/checkpoints/` y la UI permite revertir al instante o ver Diff.

### E. Estándar de Extensiones Honesto (Antigravity & VS Code)

| Formato / Capacidad | Estado en ZynkIDE | Cómo funciona |
|---|---|---|
| Temas VS Code (`*.json`) | **Soportado** | Mapea `colors` y `tokenColors` a Monaco + variables CSS + xterm. |
| Snippets VS Code (`*.code-snippets`) | **Soportado** | Registra `CompletionItemProvider` en Monaco con `$1`, `${1:default}` y descripciones. |
| Skills Antigravity (`SKILL.md`, `AGENTS.md`) | **Soportado** | Escanea `.agents/skills`, `.zynk/skills` e inyecta instrucciones al Agente IA. |
| Servidores MCP (`stdio`) | **Soportado (Desktop)** | Cliente JSON-RPC 2.0 en Rust leyendo `.zynk/mcp.json`. |
| Binarios `.vsix` (`vscode.*` API) | **No nativo (Roadmap futuro)** | Requiere embeber un Extension Host Node/VS Code; documentado con transparencia. |

---

## 4. Plan de Finalización Inmediata ("Acabar el programa de 1")

1. **Backend Rust (`apps/desktop/src-tauri`):**
   - `Cargo.toml` + `src/pty.rs`: PTY interactiva con `portable-pty`.
   - `src/mcp.rs`: Cliente MCP `stdio` JSON-RPC 2.0 (`mcp_list_tools`, `mcp_call_tool`).
   - `src/workspace.rs`: `search_workspace_files` + soporte `.code-snippets`.
   - `src/db.rs`: Tabla `recent_workspaces` (`db_record_recent_workspace`, `db_list_recent_workspaces`).
2. **Frontend IDE (`apps/desktop/src`):**
   - `Terminal`: Componente `InteractiveTerminal.tsx` con `@xterm/xterm` + `@xterm/addon-fit` sincronizado al tema.
   - `Monaco`: Multi-file URI sync (`syncWorkspaceModelsToMonaco`) + cargador de `.code-snippets`.
   - `Workspace Virtual Web`: Proyecto demo editable en `ide.zynkapp.es` cuando no hay runtime Tauri.
   - `Pivot UI`: Arranque directo en **IDE (`editor`)** con barra lateral Explorador / Buscar / Git / Terminal integrado + selector limpio hacia **Aprender (`learn`)**, **IA & MCP (`extensions`)** y **Social (`social`)** + Command Palette (`Ctrl+K`) completo.
3. **Verificación & Despliegue Continuo:**
   - `npm --workspace=apps/desktop run build` (`tsc && vite build`), `cargo check` / `cargo test`, `npm --workspace=apps/server run build`.
   - Push limpio a `https://github.com/yeosinn/Zynk-ide.git` y despliegue Docker en VPS (`4242` web / `4343` API).

---

## 5. Hoja de Ruta Post-v1.0 (Evolución Continua)

- **LSP Genérico Multi-lenguaje:** Conexión directa a `rust-analyzer`, `pyright`, `gopls`, `clangd` vía `stdio` LSP para llevar autocompletado y go-to-definition nativo a Python, Rust, Go y C++.
- **Instalador Nativo & Auto-Updater:** Builds reproducibles con GitHub Actions (`.msi` Windows, `.AppImage`/`.deb` Linux, `.dmg` macOS) con firma Tauri Updater.
- **Market Comunitario de Skills y Temas:** Registro abierto en `apide.zynkapp.es` para compartir `SKILL.md`, temas y plantillas con amigos desde el propio IDE.
