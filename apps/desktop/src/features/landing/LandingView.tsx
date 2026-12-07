import {
  ArrowRight,
  Blocks,
  BookOpen,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  GitBranch,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import { GitHubIcon } from '../../components/GitHubIcon';
import { useZynkStore } from '../../core/store';

export function LandingView() {
  const { enterIdeFromLanding, openDemoWorkspace, setView } = useZynkStore();

  const features = [
    {
      icon: Code2,
      color: 'text-indigo-400',
      title: 'Monaco Multi-Archivo + Snippets',
      desc: 'Web Workers locales sin CDN, IntelliSense cruzado entre módulos TypeScript/JS, Quick Open (Ctrl+P) y vista dividida.',
    },
    {
      icon: Terminal,
      color: 'text-emerald-400',
      title: 'Terminal PTY Nativa en Rust',
      desc: 'Shell real PowerShell/bash/zsh conectado con xterm.js directamente en la carpeta del proyecto + detección de scripts npm/Cargo.',
    },
    {
      icon: Sparkles,
      color: 'text-sky-400',
      title: 'Agente IA Multimodal & Ocultable',
      desc: 'Pega capturas de pantalla (Ctrl+V), adjunta múltiples archivos, usa Ollama, Gemini, Claude u OpenAI o activa el Modo Puro Código.',
    },
    {
      icon: Blocks,
      color: 'text-purple-400',
      title: 'SDK de Extensiones & Marketplace',
      desc: 'Crea extensiones en JS con API zynk.*, publica al Marketplace abierto o usa Skills de Antigravity (SKILL.md) y servidores MCP.',
    },
    {
      icon: GitBranch,
      color: 'text-amber-400',
      title: 'GitHub Integrado & Time Machine',
      desc: 'Clona repos, haz commits, Pull y Push con tu cuenta GitHub, revisa Diffs visuales y recupera versiones locales sin depender de Git.',
    },
    {
      icon: BookOpen,
      color: 'text-rose-400',
      title: 'Apartado Aprender & Social Yjs',
      desc: 'Rutas guiadas con tests reales en tu runtime + comunidad de desarrolladores con Live Share en tiempo real sobre CRDT Yjs.',
    },
  ];

  return (
    <div className="h-full overflow-y-auto px-6 py-12">
      <div className="mx-auto max-w-5xl space-y-16">
        {/* Hero */}
        <section className="space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-mono text-[11px] text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Open Source (Licencia MIT) · Rust + Tauri v2 + TypeScript
          </div>

          <h1 className="mx-auto max-w-3xl text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Un IDE minimalista, rápido y tuyo de principio a fin.
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            <strong>ZynkIDE</strong> combina velocidad nativa en Rust con edición profesional en Monaco, terminal PTY real, ecosistema propio de extensiones extensible por la comunidad, colaboración en vivo y apartado integrado para aprender programando.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={enterIdeFromLanding}
              className="flex items-center gap-2 rounded-md bg-indigo-600 px-5 py-2.5 text-xs font-medium text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500"
            >
              <span>Entrar al IDE</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => void openDemoWorkspace()}
              className="flex items-center gap-2 rounded-md border px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-indigo-500/40"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              <span>Abrir Proyecto Demo</span>
            </button>

            <a
              href="https://github.com/yeosinn/Zynk-ide/releases/latest"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descargar Instalador Desktop</span>
            </a>

            <a
              href="https://github.com/yeosinn/Zynk-ide"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 rounded-md border px-4 py-2.5 text-xs text-[var(--text-secondary)] transition hover:border-white/20 hover:text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span>Código Fuente en GitHub</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          </div>
        </section>

        {/* Sleek Code Window Preview Mockup */}
        <section
          className="overflow-hidden rounded-xl border shadow-2xl"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div
            className="flex h-8 items-center justify-between border-b px-4 font-mono text-[11px] text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span>ZynkIDE · workspace / src / extension.js</span>
            <span>MIT Open Source</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3">
            <div
              className="space-y-1.5 border-b p-4 font-mono text-[11px] text-[var(--text-secondary)] md:border-b-0 md:border-r"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="mb-2 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Explorador
              </div>
              <div className="text-indigo-400">▸ src/</div>
              <div className="pl-4 text-[var(--text-primary)]">TS index.ts</div>
              <div className="pl-4">TS extension.ts</div>
              <div>▸ .zynk/skills/</div>
              <div>BR zynk-extension.json</div>
            </div>
            <div
              className="col-span-2 p-5 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              <div className="text-[var(--text-muted)]">// Crea tu propia extensión para ZynkIDE en segundos</div>
              <div>
                <span className="text-indigo-400">export function</span>{' '}
                <span className="text-sky-400">activate</span>(zynk) {'{'}
              </div>
              <div className="pl-4">
                zynk.commands.<span className="text-sky-400">register</span>({'{'}
              </div>
              <div className="pl-8">
                id: <span className="text-emerald-400">'mi-equipo.limpiar'</span>,
              </div>
              <div className="pl-8">
                title: <span className="text-emerald-400">'Limpiar archivo y notificar'</span>,
              </div>
              <div className="pl-8">
                run: () =&gt; zynk.ui.<span className="text-sky-400">showToast</span>(
                <span className="text-emerald-400">'success'</span>,{' '}
                <span className="text-emerald-400">'Proyecto listo!'</span>)
              </div>
              <div className="pl-4">{'}'});</div>
              <div>{'}'}</div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="space-y-2 rounded-lg border p-5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <Icon className={`h-5 w-5 ${f.color}`} />
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">{f.title}</h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{f.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Architecture & Community Bar */}
        <section
          className="grid grid-cols-1 gap-6 rounded-xl border p-6 md:grid-cols-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Cpu className="h-4 w-4 text-emerald-400" />
              Desktop Nativo + Auto-Updater vs Web
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Usa ZynkIDE directamente en tu navegador para probar repos de GitHub, extensiones o aprender; y descarga la app Desktop (Tauri v2 + Rust) para acceso completo a disco, PTY shell nativo, MCP por <code>stdio</code>, LSP y actualizaciones automáticas firmadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-start gap-2.5 md:justify-end">
            <button
              onClick={() => setView('extensions')}
              className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-indigo-500/40"
            >
              <Layers className="h-3.5 w-3.5 text-indigo-400" />
              Ver Marketplace
            </button>
            <button
              onClick={() => setView('social')}
              className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-sky-500/40"
            >
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Comunidad Dev
            </button>
          </div>
        </section>

        <footer
          className="flex flex-wrap items-center justify-between gap-4 border-t pb-8 pt-6 text-[11px] text-[var(--text-muted)]"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span>ZynkIDE · Proyecto Open Source bajo licencia MIT</span>
          <a
            href="https://github.com/yeosinn/Zynk-ide"
            target="_blank"
            rel="noreferrer"
            className="font-mono hover:text-[var(--text-primary)]"
          >
            github.com/yeosinn/Zynk-ide
          </a>
        </footer>
      </div>
    </div>
  );
}
