# Super Plan — ZynkIDE (Mini-IDE Minimalista & Academia Social)

> **La idea central:** Un Mini-IDE de escritorio **visualmente minimalista** (*Local-First*), donde se aprende programación general de verdad mediante práctica real, visualización de flujo y retos interactivos, conectado a una capa **social ligera** (amigos, presencia, logros, compartir código y *pair programming* en vivo) respaldada por un único backend Docker en tu VPS tras **Cloudflare Tunnel**.

---

## 1. Identidad Visual Minimalista (Sistema de Diseño)

El mayor salto de calidad visual respecto a interfaces recargadas (tarjetas con gradientes neón, sombras pesadas, widgets flotando encima del contenido) es adoptar un **minimalismo funcional** inspirado en **Zed, Linear y Raycast**.

### Principios Estéticos Innegociables
1. **El código es el protagonista:** 80 % del espacio visual pertenece al código, las instrucciones limpias y el output. Nada compite por tu atención.
2. **Cero ruido visual:** Sin gradientes arcoíris, sin *glows* neón, sin animaciones exageradas, sin `alert()` nativos. Todo feedback usa *toasts* discretos y estados de texto/borde sutiles.
3. **Bordes finos en lugar de sombras:** Jerarquía por contraste de fondos y bordes de `1px` (`border-white/[0.07]`), no por cajas flotando con `shadow-2xl`.
4. **Progressive Disclosure:** El Tutor Socrático, el Visualizador Rayos X y la lista de Amigos viven en un **panel lateral único alternable o en `Ctrl+K`**, ocultables al instante (`Modo Zen: Ctrl+\`).

### Paleta de Colores Exacta (Tokens Tailwind)

| Token | Dark Mode (Principal) | Light Mode (Opcional) | Uso |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B0C0F` | `#FAFAFA` | Fondo base de la ventana |
| `--bg-surface` | `#111318` | `#FFFFFF` | Paneles laterales, barra superior, pestañas |
| `--bg-elevated` | `#181B22` | `#F4F4F5` | Modales, paleta `Ctrl+K`, consola flotante |
| `--border-subtle` | `rgba(255,255,255,0.07)` | `rgba(0,0,0,0.08)` | Separadores de 1px |
| `--text-primary` | `#F3F4F6` | `#111827` | Títulos, código activo |
| `--text-secondary` | `#9CA3AF` | `#4B5563` | Descripciones, enunciados |
| `--text-muted` | `#6B7280` | `#9CA3AF` | Breadcrumbs, atajos, metadatos |
| `--accent` | `#6366F1` (Indigo sobrio) | `#4F46E5` | Botón Run/Test, foco activo |
| `--state-pass` | `#10B981` | `#059669` | Test superado, online |
| `--state-fail` | `#EF4444` | `#DC2626` | Error de compilación/test |
| `--state-warn` | `#F59E0B` | `#D97706` | Pista, en espera |

### Tipografía y Ritmo
- **UI y Enunciados:** `Geist` o `Inter` (`13px`–`14px` base, interlineado amplio `1.6` en explicaciones).
- **Código y Consola:** `JetBrains Mono` o `Geist Mono` (`13px`–`14px`, ligaduras opcionales).
- **Iconografía:** `lucide-react` con trazo fino (`strokeWidth={1.5}`), monocromáticos salvo indicadores de estado.

---

## 2. Wireframes de las 4 Pantallas Principales

### Pantalla A: Command Home (Inicio sin distracciones)
Al abrir la app no ves banners de ventas ni 20 tarjetas chillonas; ves tu progreso real y un punto de entrada directo:

```text
+------------------------------------------------------------------------------+
|  ZynkIDE            [ Buscar reto o abrir proyecto...  Ctrl+K ]    [Jordi o] |
+------------------------------------------------------------------------------+
|                                                                              |
|   Continuar donde lo dejaste                                                 |
|   +----------------------------------------------------------------------+   |
|   |  Track 1 · JS/TS Moderno                                             |   |
|   |  04. Control de Acceso por Roles                    [ Seguir -> ]    |   |
|   |  ----------------------------------- 40% (4/10)      Racha: 5 dias   |   |
|   +----------------------------------------------------------------------+   |
|                                                                              |
|   Rutas de Aprendizaje                        Actividad de Amigos            |
|   +-----------------------------------+       +--------------------------+   |
|   | 00  Logica Visual       100%  [v] |       | • Alex completo JS-04    |   |
|   | 01  JS / TS Moderno      40%  [>] |       |   hace 12 min   [Ver]    |   |
|   | 02  Web, APIs y Datos     0%  [ ] |       | • Sara compartio snippet |   |
|   | 03  Bots y Automat.       0%  [ ] |       |   "Ping Bot v2"  [Abrir] |   |
|   +-----------------------------------+       | • Dani conectado (JS-02) |   |
|                                               +--------------------------+   |
+------------------------------------------------------------------------------+
```

### Pantalla B: Studio (El Mini-IDE de Trabajo — 3 Columnas + Consola Flotante)

```text
+------------------------------------------------------------------------------+
| <-  JS Moderno / 04. Condicionales   |  [> Run]  [v Test]  |  [Collab] [Zen] |
+--------------------+-------------------------------------+-------------------+
| MISION             | [solution.ts x] [test.spec.ts]      | [Flujo][Pistas][o]|
|                    |-------------------------------------|-------------------|
| Control de Acceso  |  1  export function getPerms(role) {|                   |
|                    |  2    if (role === 'admin') {       |  (Input: role)    |
| Micro-guia (2 min) |  3      return 'Todos';             |         |         |
| -----------------  |  4    }                             |   <role == admin?>|
| Evita el else      |  5    return 'Basicos';             |     /        \    |
| innecesario usando |  6  }                               |  [Si]        [No] |
| early returns.     |                                     |                   |
|                    |                                     |                   |
| Checklist Tests    | +---------------------------------+ |                   |
| [x] admin -> Todos | | Consola Flotante (Ctrl+J)   [x] | |                   |
| [ ] mod -> Silenc. | | $ bun test                      | |                   |
| [ ] guest -> Basic | | FAIL: expected 'Silenciar'...   | |                   |
|                    | +---------------------------------+ |                   |
| [Ver Pista 1/3]    |                                     |                   |
+--------------------+-------------------------------------+-------------------+
```

### Pantalla C: Playground & Proyectos Reales
- Explorador lateral minimalista de archivos reales en disco (`src/`, `package.json`, `.env`).
- Plantillas listas con 1 clic: *Script CLI*, *Mini API HTTP*, *App React*, *Bot Discord Local*.
- Botones limpios: `Start / Stop`, `Compartir Snapshot`, `Exportar a GitHub`.

### Pantalla D: Perfil & Amigos Minimalista
- Avatar limpio + bio corta + estadísticas reales (misiones completadas, *Bug Hunts* resueltos, proyectos publicados, racha actual).
- **Logros en estilo monocromo/duotono minimalista**.
- **Lista de amigos con presencia:** ves qué están practicando ahora mismo y puedes abrir sus snapshots compartidos o unirte a una sesión de *Pair Programming*.

---

## 3. Arquitectura Técnica Completa

El sistema se divide en dos piezas muy claras:
1. **Desktop App (Tauri v2):** Hace el 100 % del trabajo pesado (editar, guardar archivos, ejecutar código y tests en local, trazado Rayos X, SQLite offline).
2. **Backend Social en Docker (VPS + Cloudflare Tunnel):** Solo guarda identidad, amigos, logros sincronizados, snapshots compartidos y salas WebSocket para presencia y *pair programming*.

```mermaid
flowchart TD
    subgraph Desktop["App Escritorio (Tauri v2 + React + Tailwind)"]
        UI["React UI Minimalista + CodeMirror 6 + @xyflow/react"]
        Bridge["Tauri IPC Bridge (src/core/bridge.ts)"]
        Rust["Rust Core (Sandboxes, Timeout Guard, SQLite, Git)"]
        Bun["Bun Sidecar Portátil (Run + Test + TypeScript)"]
        UI <--> Bridge
        Bridge <--> Rust
        Rust <--> Bun
    end

    subgraph Edge["Cloudflare Edge"]
        CF["Cloudflare Tunnel + SSL + Rate Limiting"]
    end

    subgraph VPS["Tu VPS (Docker Compose)"]
        API["zynkide-api (Fastify + REST + WS + Yjs) · 127.0.0.1:47291 -> 4000"]
        PG["PostgreSQL 17 (Red interna Docker, sin puerto público)"]
        API <--> PG
    end

    UI <-->|"HTTPS / WSS (Solo funciones sociales y sync)"| CF
    CF <-->|"http://127.0.0.1:47291"| API
```

---

## 4. Configuración del VPS + Docker + Cloudflare Tunnel

En `apps/server/docker-compose.yml` el contenedor de la API se ha configurado en el puerto **`47291`** vinculado **exclusivamente a `127.0.0.1`** (`127.0.0.1:47291:4000`).

### Por qué esta configuración es ideal
- **Puerto cerrado al exterior:** Nadie en internet puede atacar `TU_IP_VPS:47291` saltándose Cloudflare.
- **Un único puerto para todo:** Tanto la API REST (`/api/*`) como los WebSockets (`/ws` de presencia y `/collab/*` de *pair programming*) salen por el mismo puerto `4000` -> `47291`.
- **PostgreSQL invisible:** La base de datos vive solo en la red privada `zynkide-internal`.

### Qué configurar en Cloudflare Zero Trust (cuando despliegues la Fase 4)
1. En tu túnel de `cloudflared` en la VPS, crea **un Public Hostname**:
   - **Subdomain / Domain:** `api.zynkide.tudominio.com` (o el dominio que uses)
   - **Service Type:** `HTTP`
   - **URL:** `127.0.0.1:47291`
2. Verifica que WebSockets está habilitado en el túnel.
3. En el VPS, copia `.env.example` a `.env` y genera secretos reales (`openssl rand -hex 32`).

---

## 5. Flujo de Ejecución Segura (Local-First)

```mermaid
sequenceDiagram
    participant U as Alumno
    participant CM as CodeMirror 6 (React)
    participant RS as Rust Sandbox (Tauri)
    participant BUN as Bun Sidecar

    U->>CM: Pulsa "Run" o "Test" (Ctrl+Enter)
    CM->>RS: invoke("run_mission_tests", { missionId, files })
    RS->>RS: Escribe archivos en app_data/sandboxes/missionId
    RS->>BUN: Ejecuta "bun test" con timeout (5s) y límite stdout (64KB)
    BUN-->>RS: Stream de stdout/stderr + JSON de resultados
    RS-->>CM: Emite eventos en vivo a la Consola Flotante
    CM->>U: Actualiza checklist en verde/rojo y guarda progreso en SQLite
```

### Protecciones obligatorias en el Runner (Rust)
- **Cero configuración previa:** Si el usuario no tiene Bun/Node en su sistema, Tauri utiliza el binario portátil de Bun incluido o descargado en `app_data/bin/`.
- **Anti-cuelgues:** Si un alumno escribe un bucle infinito (`while (true) {}`), Rust mata el subproceso a los **5 segundos** y muestra un mensaje claro.
- **Seguridad al abrir código de amigos (*Snapshots*):** Cuando abres un enlace/código compartido de un amigo, **NUNCA se auto-ejecuta**. Primero se abre en modo lectura y solo corre cuando pulsas **Ejecutar**.

---

## 6. Sistema Pedagógico + Currículum

### Los 4 Formatos por Cada Tema
1. **Micro-concepto (2 min):** Markdown conciso, directo al porqué.
2. **Predice la Salida (*Mental Trace*):** Pregunta rápida antes del código para obligar a razonar qué imprime o devuelve un bloque.
3. **Modo Rayos X (`@xyflow/react`):** Vista dual flujo ↔ código y traza visual paso a paso.
4. **Retos Prácticos Reales:** *Coding Challenge* con `bun test`, *Bug Hunt* y *Audita a la IA*.

### Tutor Socrático (Sin Spoilers)
- **Nivel 1 (Offline / Gratis):** Pistas progresivas curadas por el autor dentro de cada `mission.json`.
- **Nivel 2 (Opcional con Ollama local o BYOK):** Conectar API key propia o modelo local en Ollama sin dar la solución completa directa.

### Los 4 Tracks del Currículum

| Track | Objetivo | Qué construye al final |
| :--- | :--- | :--- |
| **0. Lógica Visual** | Pensar como programador usando flujo ↔ código | Simulador de reglas lógicas ejecutable |
| **1. JS / TS Moderno** | Dominar el lenguaje, arrays, objetos, errores y asincronía | CLI real en su PC (gestor de tareas/archivos) |
| **2. Web, APIs y Datos** | HTTP, servidores locales, `fetch`, JSON, SQLite y React | Mini-API REST + dashboard local |
| **3. Bots y Automatización** | Webhooks, eventos, comandos slash y bots de Discord en local | Bot modular propio listo para subir a GitHub |

---

## 7. Sistema Social & Colaborativo (Capas Limpias)

1. **Amigos sin ruido:** Añadir por `@username` o código corto (`ZYNK-XXXX`).
2. **Presencia discreta:** Ver qué amigos están conectados y en qué misión/proyecto están.
3. **Logros reales:** Desbloqueables verificados por hitos técnicos (`first_bug_hunt`, `streak_7`, `clean_pass_10`, `first_snapshot_shared`, `first_pair_session`, `local_bot_online`).
4. **Snapshots de código (1 clic):** Empaqueta los archivos de un reto/proyecto (máx. 500 KB) y genera un enlace para abrirlo en otro Mini-IDE.
5. **Comparar soluciones:** Solo cuando superas una misión se desbloquean las soluciones de amigos para esa misma misión.
6. **Pair Programming en tiempo real (`Yjs`):** Un botón **"Invitar a editar"** abre una sala temporal por WebSocket (`/collab/:roomId`) sobre CodeMirror 6.

---

## 8. Esquemas de Datos (SQLite Local + PostgreSQL VPS)

```mermaid
erDiagram
    USERS ||--o{ FRIENDSHIPS : has
    USERS ||--o{ SHARED_SNIPPETS : creates
    USERS ||--o{ USER_ACHIEVEMENTS : unlocks
    USERS ||--o{ MISSION_COMPLETIONS : completes

    USERS {
        uuid id PK
        string username UK
        string display_name
        string avatar_url
        string friend_code UK
        int xp
        int current_streak
        timestamp created_at
    }
    FRIENDSHIPS {
        uuid id PK
        uuid user_id FK
        uuid friend_id FK
        string status
        timestamp updated_at
    }
    SHARED_SNIPPETS {
        uuid id PK
        string slug UK
        uuid author_id FK
        string title
        string mission_id
        jsonb files_json
        int views
        timestamp created_at
    }
    USER_ACHIEVEMENTS {
        uuid id PK
        uuid user_id FK
        string achievement_key
        timestamp unlocked_at
    }
    MISSION_COMPLETIONS {
        uuid id PK
        uuid user_id FK
        string mission_id
        string best_code
        boolean is_public_to_friends
        timestamp completed_at
    }
```

La base de datos local **SQLite** guarda progreso offline (`user_local_state`, `mission_progress`, `mission_notes`, `local_projects`, `pending_sync_queue`, `settings`) y sincroniza cuando hay conexión.

---

## 9. Contrato de API y Tauri IPC (Minimalista)

### Comandos Tauri (Frontend -> Rust Local)
- `list_tracks()` / `load_mission(missionId)`
- `save_sandbox_file(missionId, path, content)`
- `run_code(missionId, entryFile)`
- `run_tests(missionId)`
- `start_long_process(projectId)` / `stop_long_process(projectId)`
- `export_project_github(projectId, repoName)`

### Endpoints Backend VPS (`/api` sobre `127.0.0.1:47291`)
- `GET /api/health`
- `POST /api/auth/discord` & `POST /api/auth/github` + `POST /api/auth/refresh`
- `GET /api/me` / `PATCH /api/me`
- `POST /api/sync/progress`
- `GET /api/friends` / `POST /api/friends/request` / `POST /api/friends/:id/accept` / `DELETE /api/friends/:id`
- `POST /api/snippets` / `GET /api/snippets/:slug`
- `GET /api/missions/:id/friend-solutions`
- `GET /api/achievements`
- **WebSocket `/ws`:** Presencia y notificaciones en vivo.
- **WebSocket `/collab/:roomId`:** Sincronización CRDT (`Yjs`) para *Pair Programming*.

---

## 10. Hoja de Ruta por Sprints

```mermaid
flowchart LR
    S0["Sprint 0: Repo + Docker VPS (Listo)"] --> S1["Sprint 1: Shell Minimalista + Editor"]
    S1 --> S2["Sprint 2: Runner Bun + SQLite + 5 Retos"]
    S2 --> S3["Sprint 3: Rayos X + Bug Hunt + Tutor"]
    S3 --> S4["Sprint 4: VPS Auth + Sync + Logros"]
    S4 --> S5["Sprint 5: Amigos + Snapshots"]
    S5 --> S6["Sprint 6: Pair Collab + Track Bots"]
```

- **Sprint 0 (Hecho hoy):** Estructura limpia en `zynkide` + `docker-compose.yml` con puerto `47291` para Cloudflare Tunnel.
- **Sprint 1 — El Lienzo Minimalista:** `apps/desktop` (Tauri v2 + React + Tailwind v4), tema oscuro minimalista, `Ctrl+K`, pestañas reales, CodeMirror 6 y consola flotante (`Ctrl+J`).
- **Sprint 2 — El Motor Local:** Bun sidecar en Rust con sandbox + timeout 5s, SQLite local y primeras 5–8 misiones JS/TS con `bun test`.
- **Sprint 3 — El Factor Diferenciador:** *Predice la Salida*, *Bug Hunt*, Modo Rayos X (`@xyflow/react`) y Tutor Socrático.
- **Sprint 4 — Subida a tu VPS:** Backend `apps/server` (Fastify + PostgreSQL), despliegue Docker (`127.0.0.1:47291`), Cloudflare Tunnel, Auth y sync de logros.
- **Sprint 5 — Social Útil:** Amigos, presencia en vivo, Snapshots compartidos y comparar soluciones.
- **Sprint 6 — Pair Programming + Track Bots:** Salas `Yjs` en vivo, procesos persistentes (`Start/Stop`) para bots de Discord y mini-APIs en local, y exportación a GitHub.
