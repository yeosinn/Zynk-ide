import { useState } from 'react';
import {
  ArrowRight,
  Blocks,
  BookOpen,
  Columns2,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Globe,
  Layers,
  MousePointerClick,
  Play,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import { GitHubIcon } from '../../components/GitHubIcon';
import { useZynkStore } from '../../core/store';

type ShowcaseTab = 'dual-ssh' | 'html-preview' | 'ai-ext';

const INSTALLER_DIRECT_URL =
  'https://ide.zynkapp.es/downloads/ZynkIDE_0.1.0_x64-setup.exe';
const GITHUB_RELEASES_URL = 'https://github.com/yeosinn/Zynk-ide/releases';

export function LandingView() {
  const { enterIdeFromLanding, openDemoWorkspace, setView } = useZynkStore();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('dual-ssh');

  return (
    <div
      className="relative h-full overflow-y-auto"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Atmospheric subtle radial spotlight & grid */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 65% 40% at 50% -8%, rgba(99, 102, 241, 0.22), transparent 70%), radial-gradient(circle at 82% 18%, rgba(16, 185, 129, 0.08), transparent 45%)',
        }}
      />

      {/* Sticky Minimal Top Nav */}
      <nav
        className="sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(9, 10, 13, 0.78)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600/20 font-mono text-xs font-bold text-indigo-400 ring-1 ring-indigo-500/40">
              Z
            </span>
            <span className="text-xs font-semibold tracking-tight text-[var(--text-primary)]">
              ZynkIDE
            </span>
            <span className="hidden rounded-full border border-[var(--border-hairline)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">
              v0.1.0 · MIT Open Source
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <button
              onClick={() => void openDemoWorkspace()}
              className="hidden rounded-md px-2.5 py-1.5 text-[var(--text-secondary)] transition hover:bg-white/[0.05] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              Demo TS
            </button>
            <button
              onClick={() => setView('extensions')}
              className="hidden rounded-md px-2.5 py-1.5 text-[var(--text-secondary)] transition hover:bg-white/[0.05] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              Extensiones
            </button>
            <button
              onClick={() => setView('social')}
              className="hidden rounded-md px-2.5 py-1.5 text-[var(--text-secondary)] transition hover:bg-white/[0.05] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              Comunidad
            </button>
            <a
              href="https://github.com/yeosinn/Zynk-ide"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[var(--text-secondary)] transition hover:bg-white/[0.05] hover:text-[var(--text-primary)]"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">GitHub</span>
            </a>
            <button
              onClick={enterIdeFromLanding}
              className="ml-1 inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              Abrir IDE
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </nav>

      <div className="relative z-10 mx-auto max-w-6xl space-y-20 px-5 py-14">
        {/* HERO */}
        <section className="mx-auto max-w-3xl space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-[11px] text-indigo-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            Desktop Nativo en Rust + Web Instantáneo · Licencia MIT
          </div>

          <h1 className="bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-6xl">
            Tu IDE rápido, limpio y extensible de verdad.
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Editor dual Monaco, Drag &amp; Drop hacia la IA, explorador SSH remoto integrado, Live Preview HTML en vivo, extensiones propias + <code>.vsix</code> y apartado para aprender. Todo sin bloat ni telemetría.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={enterIdeFromLanding}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              <span>Entrar al IDE</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <a
              href={INSTALLER_DIRECT_URL}
              download="ZynkIDE_0.1.0_x64-setup.exe"
              className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descargar Windows (.exe · 7.9 MB)</span>
            </a>

            <button
              onClick={() => void openDemoWorkspace()}
              className="flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-indigo-500/40"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <Play className="h-3.5 w-3.5 text-indigo-400" />
              <span>Probar Demo en vivo</span>
            </button>

            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs text-[var(--text-secondary)] transition hover:border-white/20 hover:text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span>Releases</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          </div>
        </section>

        {/* INTERACTIVE SHOWCASE STAGE */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(
              [
                { id: 'dual-ssh', label: 'Editor Dual + SSH Remoto', icon: Columns2 },
                { id: 'html-preview', label: 'Live Preview HTML/CSS + Consola', icon: Globe },
                { id: 'ai-ext', label: 'Agente IA Multimodal + Extensiones', icon: Sparkles },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition ${
                    active
                      ? 'border-indigo-500/60 bg-indigo-500/15 font-medium text-white'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-indigo-400" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Interactive IDE Frame */}
          <div
            className="overflow-hidden rounded-2xl border shadow-[0_28px_80px_rgba(0,0,0,0.65)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'rgba(255,255,255,0.1)',
            }}
          >
            {/* Window Top Bar */}
            <div
              className="flex h-9 items-center justify-between border-b px-4 font-mono text-[11px] text-[var(--text-muted)]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/75" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500/75" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/75" />
                <span className="ml-2 text-[var(--text-secondary)]">
                  ZynkIDE —{' '}
                  {activeTab === 'dual-ssh'
                    ? 'Workspace Local + SSH VPS'
                    : activeTab === 'html-preview'
                      ? 'index.html · Live Server 127.0.0.1'
                      : 'Agente IA + SDK v3'}
                </span>
              </div>
              <span className="hidden rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] sm:inline">
                AutoSave: Ventana
              </span>
            </div>

            {/* Frame Body */}
            {activeTab === 'dual-ssh' && (
              <div className="grid min-h-[300px] grid-cols-1 md:grid-cols-12">
                {/* Left Sidebar showing Local + SSH Split */}
                <div
                  className="flex flex-col justify-between border-b p-3 font-mono text-[11px] md:col-span-3 md:border-b-0 md:border-r"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="space-y-1">
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Proyecto Local
                    </div>
                    <div className="text-indigo-400">▾ src/</div>
                    <div className="rounded bg-indigo-500/15 px-2 py-0.5 text-white">TS index.ts</div>
                    <div className="px-2 py-0.5 text-[var(--text-secondary)]">TS math.ts</div>
                    <div className="px-2 py-0.5 text-[var(--text-secondary)]">BR package.json</div>
                  </div>

                  <div
                    className="mt-4 space-y-1 border-t pt-2.5"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                      <Server className="h-3 w-3" />
                      SSH Remoto · vps
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      /home/moon/ZynkIDE
                    </div>
                    <div className="pl-2 text-[var(--text-secondary)]">▾ apps/server/</div>
                    <div className="pl-2 text-[var(--text-secondary)]">⚙ docker-compose.yml</div>
                  </div>
                </div>

                {/* Split Monaco Dual Editors */}
                <div
                  className="relative grid grid-cols-1 md:col-span-9 md:grid-cols-2"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div
                    className="space-y-1 border-b p-4 font-mono text-[11.5px] md:border-b-0 md:border-r"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="mb-2 flex items-center justify-between text-[10px] text-indigo-300">
                      <span>index.ts (Grupo Izquierdo)</span>
                      <span>Editable</span>
                    </div>
                    <div>
                      <span className="text-indigo-400">import</span> {'{ buildScoreReport }'}{' '}
                      <span className="text-indigo-400">from</span>{' '}
                      <span className="text-emerald-400">'./math'</span>;
                    </div>
                    <div className="pt-1">
                      <span className="text-sky-400">const</span> r ={' '}
                      <span className="text-amber-300">buildScoreReport</span>(240, 4);
                    </div>
                    <div>
                      console.<span className="text-sky-400">log</span>(r.label, r.total);
                    </div>
                    <div className="mt-4 rounded border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-[10.5px] text-emerald-300">
                      $ zynk-ts-runner index.ts (4ms)
                      <br />
                      Racha activa (4d) 300
                    </div>
                  </div>

                  <div className="space-y-1 p-4 font-mono text-[11.5px]">
                    <div className="mb-2 flex items-center justify-between text-[10px] text-emerald-300">
                      <span>math.ts (Split Derecha)</span>
                      <span>⇄ Editable</span>
                    </div>
                    <div>
                      <span className="text-indigo-400">export function</span>{' '}
                      <span className="text-amber-300">buildScoreReport</span>(pts: number) {'{'}
                    </div>
                    <div className="pl-3 text-[var(--text-secondary)]">
                      return {'{ total: pts + 60, label: ... }'};
                    </div>
                    <div>{'}'}</div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'html-preview' && (
              <div className="grid min-h-[300px] grid-cols-1 md:grid-cols-2" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                <div
                  className="space-y-1 border-b p-5 font-mono text-[11.5px] md:border-b-0 md:border-r"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="mb-2 text-[10px] text-indigo-300">index.html + style.css</div>
                  <div>&lt;div class=&quot;hero-card&quot;&gt;</div>
                  <div className="pl-3">&lt;h2&gt;Vista en vivo 127.0.0.1&lt;/h2&gt;</div>
                  <div className="pl-3">&lt;button onclick=&quot;ping()&quot;&gt;Test&lt;/button&gt;</div>
                  <div>&lt;/div&gt;</div>
                  <div className="mt-5 rounded border border-[var(--border-hairline)] p-2 text-[10.5px] text-[var(--text-muted)]">
                    Consola iframe: <span className="text-emerald-400">&gt; Click recibido (OK)</span>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center bg-[#07090d] p-6">
                  <div className="w-full max-w-xs space-y-3 rounded-xl border border-white/10 bg-[#111520] p-5 text-left shadow-xl">
                    <div className="text-xs font-semibold text-white">Vista en vivo 127.0.0.1</div>
                    <p className="text-[11px] text-zinc-400">
                      Edita HTML, CSS, JS o Markdown y recarga instantánea Desktop/Tablet/Móvil.
                    </p>
                    <span className="inline-block rounded-md bg-indigo-600 px-3 py-1 text-[11px] font-medium text-white">
                      Test interactivo
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'ai-ext' && (
              <div className="grid min-h-[300px] grid-cols-1 md:grid-cols-2" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                <div
                  className="space-y-3 border-b p-5 md:border-b-0 md:border-r"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Agente IA con Drag &amp; Drop + Capturas Ctrl+V
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-indigo-200">@src/Editor.tsx</span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-200">captura-ui.png</span>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#0e1017] p-3 font-mono text-[11px] text-emerald-300">
                    + Aplicado parche en 1 clic con rollback seguro
                  </div>
                </div>

                <div className="space-y-3 p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-purple-300">
                    <Blocks className="h-3.5 w-3.5" />
                    SDK v3 + Importador VS Code (.vsix)
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#0e1017] p-3 font-mono text-[11px] text-zinc-300">
                    zynk.statusBar.setBadge({'{'} label: &apos;Scan TODOs&apos; {'}'});
                    <br />
                    zynk.menus.registerEditorAction(...);
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Arrastra cualquier <code>.vsix</code> para importar temas y snippets de VS Code al instante.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ASYMMETRIC BENTO GRID */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Todo lo que usas cada día, sin configuraciones eternas
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Construido desde cero con Tauri v2, Rust, Monaco y React 19.
              </p>
            </div>
            <button
              onClick={enterIdeFromLanding}
              className="text-xs font-medium text-indigo-400 hover:underline"
            >
              Empezar en el navegador →
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            {/* Tile 1 Wide */}
            <div
              className="space-y-3 rounded-xl border p-5 md:col-span-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <MousePointerClick className="h-4 w-4 text-indigo-400" />
                Drag &amp; Drop total + Dos Grupos Editables
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Mueve archivos entre carpetas, arrastra pestañas para abrir Split editable a la derecha, redimensiona cada panel con tiradores y suelta cualquier archivo del árbol directamente sobre la IA.
              </p>
              <div className="flex flex-wrap gap-2 font-mono text-[10px] text-[var(--text-muted)]">
                <span className="rounded border border-[var(--border-hairline)] px-2 py-0.5">Clic → Encima / Derecha</span>
                <span className="rounded border border-[var(--border-hairline)] px-2 py-0.5">Menú Monaco Glass</span>
                <span className="rounded border border-[var(--border-hairline)] px-2 py-0.5">Runner TS Multi-Archivo</span>
              </div>
            </div>

            {/* Tile 2 */}
            <div
              className="space-y-3 rounded-xl border p-5 md:col-span-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Server className="h-4 w-4 text-emerald-400" />
                SSH Remoto + Terminal PTY
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Conecta tu VPS por SSH en el panel lateral izquierdo, fija tu carpeta remota, edita con Ctrl+S y abre shell SSH interactivo.
              </p>
            </div>

            {/* Tile 3 */}
            <div
              className="space-y-2.5 rounded-xl border p-5 md:col-span-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Save className="h-4 w-4 text-sky-400" />
                Auto-Save y Ajustes VSC
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Guardado automático al cambiar de ventana (Alt+Tab) o por retardo, fuente, minimapa, Word Wrap y tabulación en vivo.
              </p>
            </div>

            {/* Tile 4 */}
            <div
              className="space-y-2.5 rounded-xl border p-5 md:col-span-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <GitBranch className="h-4 w-4 text-amber-400" />
                GitHub Workbench + Time Machine
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Conecta tu token PAT, clona privados, crea y publica repos en 1 clic, inspecciona commits e historial de versiones local.
              </p>
            </div>

            {/* Tile 5 */}
            <div
              className="space-y-2.5 rounded-xl border p-5 md:col-span-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <BookOpen className="h-4 w-4 text-rose-400" />
                Aprender, Live Share &amp; .vsix
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Misiones con tests automáticos, diagramas interactivos, salas colaborativas Yjs e importador de paquetes VS Code.
              </p>
            </div>
          </div>
        </section>

        {/* QUICK LAUNCH / INSTALL CTA BAND */}
        <section
          className="flex flex-col justify-between gap-6 rounded-2xl border p-7 md:flex-row md:items-center"
          style={{
            background:
              'linear-gradient(120deg, rgba(99,102,241,0.12), rgba(16,185,129,0.06))',
            borderColor: 'rgba(99,102,241,0.28)',
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Listo en Windows Desktop o directamente en Web
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Instalador NSIS de 7.9 MB con actualización automática firmada (Ed25519) o entorno completo instantáneo en el navegador.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={INSTALLER_DIRECT_URL}
              download="ZynkIDE_0.1.0_x64-setup.exe"
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              Instalar Windows (.exe)
            </a>
            <button
              onClick={() => setView('extensions')}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] hover:border-indigo-500/40"
            >
              <Layers className="h-3.5 w-3.5 text-indigo-400" />
              Marketplace
            </button>
            <button
              onClick={() => setView('social')}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] hover:border-sky-500/40"
            >
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Comunidad
            </button>
          </div>
        </section>

        <footer
          className="flex flex-wrap items-center justify-between gap-4 border-t pb-8 pt-6 text-[11px] text-[var(--text-muted)]"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" />
            ZynkIDE · Código abierto bajo Licencia MIT
          </span>
          <div className="flex items-center gap-4 font-mono">
            <button
              onClick={() => setView('editor')}
              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
            >
              <FolderOpen className="h-3 w-3" />
              Ir al Workspace
            </button>
            <a
              href="https://github.com/yeosinn/Zynk-ide"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--text-primary)]"
            >
              github.com/yeosinn/Zynk-ide
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
