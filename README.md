<div align="center">

# ZynkIDE

**IDE minimalista Open Source para programar, conectar servidores SSH, construir extensiones y aprender código real.**

[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-6366f1.svg)](./LICENSE)
[![Tauri v2](https://img.shields.io/badge/Desktop-Tauri%20v2%20%2B%20Rust-f97316.svg)](https://tauri.app)
[![TypeScript](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Monaco-3178c6.svg)](https://www.typescriptlang.org)
[![Web IDE](https://img.shields.io/badge/Web%20Live-ide.zynkapp.es-10b981.svg)](https://ide.zynkapp.es)

[Probar en Web (`ide.zynkapp.es`)](https://ide.zynkapp.es) · [Descargar Instalador Windows (.exe)](https://ide.zynkapp.es/downloads/ZynkIDE_0.1.0_x64-setup.exe) · [GitHub Releases](https://github.com/yeosinn/Zynk-ide/releases) · [Contribuir](./CONTRIBUTING.md)

</div>

---

## Características principales

| Capacidad | Qué incluye |
| :--- | :--- |
| **Editor Dual Monaco** | Dos paneles editables paralelos (abrir **encima** o **a la derecha Split**), pestañas arrastrables/fijables, iconos por lenguaje, minimapa y menús flotantes estilizados. |
| **Drag & Drop Nativo** | Arrastra archivos/carpetas dentro del Explorador, suelta archivos directamente sobre la mitad izquierda/derecha del Editor o sobre el panel del **Agente IA** para adjuntar contexto. |
| **SSH Remoto Integrado** | Explorador **SSH Remoto** anclado debajo del árbol local con carpeta configurable, edición/guardado directo en tu VPS/servidor y Terminal PTY SSH interactiva. |
| **Live HTML/CSS/JS Preview** | Servidor HTTP local embebido en Rust (Desktop) y bundler de recursos relativos en Web + vista responsive (Desktop / Tablet / Móvil), Markdown, SVG y consola capturada. |
| **Agente IA Multimodal** | Soporta **Ollama local**, **Gemini**, **Claude** y **OpenAI-compatible**, pegado de capturas (`Ctrl+V`), múltiples archivos, Skills (`SKILL.md` / `AGENTS.md`), inspector **MCP (`stdio`)** y Modo Puro Código (`eye-off`). |
| **GitHub Workbench** | Clona repos públicos/privados (PAT), crea y publica nuevos repos en GitHub en 1 clic, Stage/Unstage/Descartar, Diff Viewer en vivo, ramas y log de commits. |
| **SDK Extensiones v3 + `.vsix`** | Marketplace abierto en Zynk Cloud, SDK JavaScript (`zynk.commands`, `zynk.editor`, `zynk.statusBar`, `zynk.menus`), consola de logs e importador directo de archivos `.vsix` de VS Code. |
| **Auto-Guardado Estilo VS Code** | Ajustes categorizados (`Ctrl+,`) con `files.autoSave` (`afterDelay`, `onWindowChange`, `onFocusChange`, `off`), fuente, tabs, formato al guardar y preferencias de Terminal. |
| **Apartado Aprender & Social** | Misiones interactivas con tests reales + diagrama **X-Ray Flow (`@xyflow/react`)**, notas SQLite locales, Live Share con **CRDT Yjs** y Feed de Snippets. |
| **Auto-Updater Firmado** | Actualización automática nativa en Desktop mediante `tauri-plugin-updater` y firma Ed25519 desde GitHub Releases. |

---

## Arquitectura del Monorepo

```text
zynkide/
├── apps/desktop/              # App Desktop Tauri v2 + Rust + React + Monaco + xterm.js
│   ├── src/core/              # Store Zustand, Runner TS multi-archivo, Extension Host v3, VSIX, Bundler HTML
│   ├── src/features/          # Editor dual + SSH Explorer, Live Preview, GitHub Panel, AI Agent, Learn, Social
│   └── src-tauri/src/         # Rust: workspace CRUD, SSH/SFTP OpenSSH, HTTP preview server, PTY, SQLite, GitHub/Git, LSP, MCP
├── apps/server/               # API Fastify 5 + PostgreSQL 17 + WebSockets (/ws & /collab Yjs)
├── packages/shared/           # Contratos TypeScript compartidos
└── .github/workflows/         # Release automático Windows/macOS/Linux con binarios NSIS/MSI firmados
```

---

## Instalación y Desarrollo

### Usar ya sin instalar
Abre la versión web instantánea en **[https://ide.zynkapp.es](https://ide.zynkapp.es)** (con compilador/runner TypeScript multi-archivo en el navegador, temas, extensiones y Live Preview HTML).

### Descargar Instalador Desktop
Descarga el último instalador `.exe` (NSIS) o `.msi` desde **[GitHub Releases](https://github.com/yeosinn/Zynk-ide/releases/latest)**.

### Compilar en local

```bash
git clone https://github.com/yeosinn/Zynk-ide.git
cd Zynk-ide
npm install

# Modo desarrollo web + Tauri Desktop (requiere Rust toolchain)
npm run dev:desktop

# Generar instalador Windows (.exe NSIS / .msi)
npm run build:installer
```

## Licencia

Distribuido bajo la **Licencia MIT**. Consulta [CONTRIBUTING.md](./CONTRIBUTING.md) para colaborar con Pull Requests o crear nuevas extensiones.
