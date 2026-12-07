# Super Mega Plan — ZynkIDE (IDE Completo, Resiliente y Modular)

> **La regla de oro para cumplir este sueño en meses sin que se rompa:** Un IDE profesional no es un bloque gigante de código; es un **núcleo estable pequeño (Editor + Filesystem + PTY + LSP + IPC)** rodeado de capacidades desacopladas (Agente IA, Skills, MCP, Temas, Academia, Social). Si cada capa está aislada con contratos estrictos y fallbacks, **ningún bug en un plugin o respuesta rara de una IA podrá tumbar el editor.**

---

## 1. Arquitectura General "Que No Se Rompa" (6 Capas Aisladas)

```mermaid
flowchart TD
    subgraph UI["Capa 1: Interfaz Minimalista (React + Tailwind + Monaco Editor)"]
        TB["TitleBar Sin Bordes (36px)"]
        AR["Activity Rail (44px)"]
        MN["Monaco Editor (IntelliSense + Diff + Multi-Tema)"]
        TR["Terminal PTY + Consola Tests"]
        AIUI["Panel Agente IA + Diff Review"]
        SB["Status Bar (24px: Git, Errores, Linea:Col, Tema, Cloud)"]
    end

    subgraph Core["Capa 2: Cerebro en Frontend (Hooks + Zustand + Context Budgeter)"]
        AIO["Orquestador Multi-IA (Ollama, Gemini, Claude, OpenAI, Groq)"]
        EXT["Extensiones, Themes, Antigravity Skills y MCP Registry"]
        LSPB["Bridge LSP y Diagnósticos"]
    end

    subgraph Rust["Capa 3: Core Nativo en Rust (Tauri v2)"]
        FS["Workspace FS + File Watcher + Checkpoints (.zynk/checkpoints)"]
        PTY["ConPTY / Portable-PTY Terminal Real"]
        LSPM["Gestor de Servidores LSP (rust-analyzer, pyright, tsserver)"]
        MCPH["Host MCP (stdio / HTTP)"]
        SQL["SQLite Local (Historial, Progreso, Notas, Ajustes)"]
    end

    subgraph Cloud["Capa 4: Tu VPS en Docker + Cloudflare Tunnel"]
        WEB["ide.zynkapp.es (127.0.0.1:4242) -> ZynkIDE Web"]
        API["apide.zynkapp.es (127.0.0.1:4343) -> Fastify API + WS + Yjs"]
        PG["PostgreSQL 17 (Red Interna)"]
        WEB --- API
        API --- PG
    end

    UI <--> Core
    Core <--> Rust
    Core <-->|"HTTPS / WSS"| Cloud
```

---

## 2. El Corazón del Editor: Monaco Pro + Multi-Tema Sincronizado

- **IntelliSense real al instante:** Autocompletado completo de TypeScript/JavaScript, parámetros de funciones, documentación JSDoc y diagnósticos en vivo.
- **Diff Editor nativo:** Para revisar cambios de la IA antes de escribirlos en disco.
- **6 Temas integrados + Importador VS Code JSON:** *Zynk Obsidian*, *Zynk Midnight*, *Tokyo Night*, *Catppuccin Mocha*, *Nord Minimal* y *Zynk Paper*.

---

## 3. Orquestador Multi-IA Resiliente

- **Proveedores unificados:** Ollama local, Google Gemini, Anthropic Claude y OpenAI / Groq / OpenRouter / DeepSeek.
- **Zero-Trust con `.env` y secretos:** El Context Builder excluye `.env`, claves privadas, `.git/` y `node_modules/`.
- **Checkpoints y Diff Review:** Antes de aplicar parches de IA se muestra el diff y se guarda copia previa para revertir en 1 clic.
- **Modo Dual:** Agente de código en el Editor Local y Tutor Socrático en la Academia.

---

## 4. Compatibilidad Antigravity y VS Code (Transparente)

- **Nativo 100 %:** Antigravity Skills (`SKILL.md`), Rules (`AGENTS.md` / `.zynk/rules.md`), servidores **MCP** (`stdio` / `HTTP`), servidores **LSP** estándar (`pyright`, `rust-analyzer`, `gopls`), temas JSON y snippets de VS Code.
- **Limitación transparente:** Las extensiones `.vsix` binarias que dependen de la API propietaria `vscode.*` no corren nativamente en un shell React/Tauri sin embeber un Extension Host tipo `OpenVSCode-Server` (evaluado para Fase 5).

---

## 5. Infraestructura VPS (`/home/moon/Escritorio/Proyectos/ZynkIDE`)

- `ide.zynkapp.es` -> `http://localhost:4242` (`zynkide-web`, frontend web completo con Monaco).
- `apide.zynkapp.es` -> `http://localhost:4343` (`zynkide-api`, Fastify REST + WS + Yjs + PostgreSQL 17).

---

## 6. Roadmap de 6 Meses

- **Mes 1:** Monaco Editor + IntelliSense + 6 temas + Motor Multi-IA con Diff + Panel Extensiones/Skills + Status Bar + VPS (`4242`/`4343`).
- **Mes 2:** Terminal PTY real (`portable-pty` + `xterm.js`), File Watcher (`notify`) y checkpoints persistentes en disco.
- **Mes 3:** Host MCP completo en Rust (`stdio`/`SSE`) + ejecutor de Skills + importador gráfico de temas VS Code.
- **Mes 4:** LSP multi-lenguaje (Python, Rust, Go) conectado a Monaco.
- **Mes 5:** Git visual completo + `Yjs` multi-archivo en proyectos reales.
- **Mes 6:** Releases automáticos con `tauri-action` y registro comunitario de Temas, Skills y Packs de Misiones.
