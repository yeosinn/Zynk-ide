import { useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '@zynkide/shared';
import {
  ArrowRight,
  Blocks,
  Check,
  Code2,
  Cpu,
  Download,
  Globe,
  Layers,
  Play,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import { LANGUAGE_LABELS, useT } from '../../core/i18n';
import { useZynkStore } from '../../core/store';
import { GitHubIcon } from '../../components/GitHubIcon';

const DOWNLOAD_EXE_URL = 'https://ide.zynkapp.es/downloads/ZynkIDE_0.1.0_x64-setup.exe?v=2';
const GITHUB_REPO_URL = 'https://github.com/yeosinn/Zynk-ide';
const GITHUB_RELEASES_URL = 'https://github.com/yeosinn/Zynk-ide/releases';

function ParticleBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const mouse = { x: -9999, y: -9999 };

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      hue: string;
    }

    const hues = ['rgba(129, 140, 248, 0.72)', 'rgba(56, 189, 248, 0.65)', 'rgba(52, 211, 153, 0.55)'];
    const particles: Particle[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent?.clientWidth || window.innerWidth;
      height = parent?.clientHeight || 680;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (particles.length === 0) {
        const count = Math.min(54, Math.max(24, Math.floor(width / 28)));
        for (let i = 0; i < count; i++) {
          particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.36,
            vy: (Math.random() - 0.5) * 0.36,
            r: 1.2 + Math.random() * 1.4,
            hue: hues[i % hues.length],
          });
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > width) p.vx *= -1;
          if (p.y < 0 || p.y > height) p.vy *= -1;
        }

        const dxM = p.x - mouse.x;
        const dyM = p.y - mouse.y;
        const distM = Math.hypot(dxM, dyM);
        if (distM < 150 && distM > 1) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(129, 140, 248, ${(1 - distM / 150) * 0.25})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dist = Math.hypot(p.x - q.x, p.y - q.y);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(99, 102, 241, ${(1 - dist / 135) * 0.14})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.hue;
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };

    const onMouseLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseleave', onMouseLeave);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
      aria-hidden="true"
    />
  );
}

export function LandingView() {
  const { language, setLanguage, enterIdeFromLanding, openDemoWorkspace } = useZynkStore();
  const t = useT();
  const [showcaseMode, setShowcaseMode] = useState<'dual' | 'ssh' | 'doctor'>('dual');

  const heroLines = t.landingHeroTitle.split('\n');

  return (
    <div
      className="h-full overflow-y-auto scroll-smooth"
      style={{ backgroundColor: '#07090e', color: '#f3f4f6' }}
    >
      {/* Top Floating Navbar */}
      <nav
        className="sticky top-0 z-30 border-b backdrop-blur-xl"
        style={{
          backgroundColor: 'rgba(7, 9, 14, 0.78)',
          borderColor: 'rgba(255, 255, 255, 0.08)',
        }}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/35 bg-indigo-500/15">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" className="text-indigo-400">
                <rect x="2.5" y="2.5" width="19" height="19" rx="4" stroke="currentColor" strokeWidth="1.75" opacity="0.45" />
                <path d="M7.5 8H16.5L8 16H16.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span className="text-sm font-bold tracking-tight text-white">ZynkIDE</span>
            <span className="hidden font-mono text-[11px] text-zinc-400 sm:inline">
              · Open Source (MIT)
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <div className="hidden items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 md:flex">
              <Globe className="h-3.5 w-3.5 text-zinc-400" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-transparent text-xs text-zinc-200 outline-none"
                aria-label={t.languageLabel}
              >
                {(Object.entries(LANGUAGE_LABELS) as [LanguageCode, string][]).map(([code, label]) => (
                  <option key={code} value={code} className="bg-[#0e1015] text-zinc-100">
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-zinc-300 transition hover:border-white/25 hover:text-white sm:flex"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span>GitHub</span>
            </a>

            <button
              onClick={enterIdeFromLanding}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500"
            >
              <span>{t.landingBtnOpenWeb}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section with Interactive Antigravity-Style Constellation Canvas */}
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <ParticleBackdrop />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px]"
          style={{
            background:
              'radial-gradient(ellipse 68% 52% at 50% 18%, rgba(99, 102, 241, 0.20), transparent 72%)',
          }}
        />

        <div className="relative mx-auto max-w-5xl px-6 pb-16 pt-20 text-center">
          <h1 className="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-white sm:text-6xl sm:leading-[1.08]">
            {heroLines.map((line, idx) => (
              <span
                key={idx}
                className={`block ${
                  idx > 0
                    ? 'bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent'
                    : ''
                }`}
              >
                {line}
              </span>
            ))}
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            {t.landingHeroSubtitle}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a
              href={DOWNLOAD_EXE_URL}
              className="flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-semibold text-zinc-950 shadow-xl shadow-white/10 transition hover:bg-zinc-200 sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>{t.landingBtnDownload}</span>
            </a>

            <button
              onClick={enterIdeFromLanding}
              className="flex items-center gap-2 rounded-xl border border-indigo-500/45 bg-indigo-600/20 px-5 py-3 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-600/35 sm:text-sm"
            >
              <Code2 className="h-4 w-4 text-indigo-300" />
              <span>{t.landingBtnOpenWeb}</span>
            </button>

            <button
              onClick={() => void openDemoWorkspace()}
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-5 py-3 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.06] sm:text-sm"
            >
              <Play className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t.landingBtnDemo}</span>
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11.5px] text-zinc-400">
            <span>Windows 10/11 (x64 NSIS + Auto-Updater)</span>
            <span>·</span>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="text-indigo-300 hover:underline"
            >
              {t.landingBtnReleases} →
            </a>
          </div>
        </div>

        {/* Full-Bleed Workbench Showcase Frame (VS Code Style) */}
        <div className="relative mx-auto max-w-6xl px-6 pb-20">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0e16]/95 shadow-[0_32px_100px_-12px_rgba(79,70,229,0.28)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0f1320] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 font-mono text-[11px] text-zinc-400">
                  ZynkIDE · Rust Native + Monaco IntelliSense
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5 text-[11px]">
                <button
                  onClick={() => setShowcaseMode('dual')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    showcaseMode === 'dual' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Dual Split + LSP
                </button>
                <button
                  onClick={() => setShowcaseMode('ssh')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    showcaseMode === 'ssh' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  SSH Multiplexed
                </button>
                <button
                  onClick={() => setShowcaseMode('doctor')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    showcaseMode === 'doctor' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Error Doctor + IA
                </button>
              </div>
            </div>

            <div className="grid min-h-[340px] grid-cols-1 md:grid-cols-12">
              {/* Explorer Column */}
              <div className="border-b border-white/[0.06] bg-[#090b11] p-4 font-mono text-xs md:col-span-3 md:border-b-0 md:border-r">
                <div className="mb-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  <span>{showcaseMode === 'ssh' ? 'SSH: /home/moon/app' : 'EXPLORER · zynk-app'}</span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                </div>
                <div className="space-y-1.5 text-zinc-300">
                  <div className="rounded bg-indigo-500/15 px-2 py-1 text-indigo-200">
                    src/server.ts
                  </div>
                  <div className="px-2 py-1 text-zinc-400">src/errorDoctor.ts</div>
                  <div className="px-2 py-1 text-zinc-400">src/routes/api.ts</div>
                  <div className="px-2 py-1 text-zinc-500">package.json</div>
                  <div className="mt-4 border-t border-white/[0.06] pt-3 text-[10.5px] text-emerald-300">
                    LSP: TypeScript · Rust · Python
                  </div>
                </div>
              </div>

              {/* Editor + Console Body */}
              <div className="flex flex-col justify-between p-5 font-mono text-xs md:col-span-9">
                {showcaseMode === 'dual' && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-white/[0.07] bg-[#06080d] p-4">
                      <div className="mb-2 text-[10.5px] text-indigo-300">src/server.ts · Group Left</div>
                      <pre className="leading-relaxed text-zinc-200">
{`import { buildScoreReport } from './metrics';

export async function startApi() {
  const report = buildScoreReport(420, 7);
  console.log('Zynk Ready ->', report);
}`}
                      </pre>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#06080d] p-4">
                      <div className="mb-2 text-[10.5px] text-sky-300">src/metrics.ts · Split Right</div>
                      <pre className="leading-relaxed text-zinc-200">
{`export function buildScoreReport(xp: number, streak: number) {
  return {
    xp,
    streakDays: streak,
    tier: xp > 300 ? 'Pro' : 'Core',
  };
}`}
                      </pre>
                    </div>
                  </div>
                )}

                {showcaseMode === 'ssh' && (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/10 p-4">
                    <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
                      <Server className="h-3.5 w-3.5" />
                      Sesión SSH Persistente Multiplexada (~18ms por operación · Zero CMD popup)
                    </div>
                    <pre className="leading-relaxed text-zinc-300">
{`moon@10.226.80.251:/home/moon/ZynkIDE$ docker compose ps
NAME                 STATUS              PORTS
zynkide-api-1        Up 4 minutes        127.0.0.1:4343->4343/tcp
zynkide-web-1        Up 4 minutes        127.0.0.1:4242->80/tcp

✓ Abre archivos remotos directo como workspace principal
✓ Cambia entre Terminal Local PowerShell y SSH en 1 clic`}
                    </pre>
                  </div>
                )}

                {showcaseMode === 'doctor' && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-200">
                        <span className="flex items-center gap-1.5 font-sans font-semibold">
                          <Wrench className="h-3.5 w-3.5" />
                          Símbolo no importado: buildScoreReport
                        </span>
                        <span className="rounded bg-emerald-600 px-2 py-0.5 font-sans text-[11px] text-white">
                          Auto-reparar: import {'{ buildScoreReport }'} from './metrics'
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4 font-sans text-xs text-zinc-300">
                      Detecta errores en TypeScript, Rust, Node y terminal al instante. Aplica parches deterministas en 1 clic o envía el traceback completo al Agente IA con Diff revisable.
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#06080d] px-3.5 py-2 text-[11px] text-zinc-400">
                  <span className="text-emerald-400">✓ 0 ventanas CMD · Auto-Save configurable</span>
                  <span>Monaco Diff · Git Commit Files · Snippets · MCP</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Alternating Feature Rows (VS Code Style) */}
      <section className="mx-auto max-w-6xl space-y-24 px-6 py-20">
        {/* Row 1 */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Server className="h-4 w-4" />
              <span>SSH Remoto Sin Latencia</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Conecta directo a tu VPS sin abrir proyecto local
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              ZynkIDE mantiene un túnel SSH multiplexado silencioso en segundo plano para explorar directorios, editar código remoto y alternar al instante entre consola Local y SSH PTY en el mismo terminal.
            </p>
            <ul className="space-y-2 pt-1 text-xs text-zinc-300">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-400" />
                Zero ventanas negras `cmd.exe` emergentes en Windows
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-400" />
                Carga progresiva en 2 fases para repositorios grandes
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d111a] p-6 font-mono text-xs text-zinc-300">
            <div className="mb-3 flex items-center justify-between text-[11px] text-zinc-400">
              <span>SSH Workspace Explorer</span>
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">Conectado · 18ms</span>
            </div>
            <div className="space-y-2 rounded-lg border border-white/[0.06] bg-black/40 p-3.5">
              <div>/home/moon/ZynkIDE/</div>
              <div className="pl-4 text-indigo-300">├── apps/desktop/src-tauri/src/ssh_remote.rs</div>
              <div className="pl-4 text-sky-300">├── apps/server/src/index.ts</div>
              <div className="pl-4 text-zinc-400">└── docker-compose.yml</div>
            </div>
          </div>
        </div>

        {/* Row 2 */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
          <div className="order-2 rounded-2xl border border-white/10 bg-[#0d111a] p-6 lg:order-1">
            <div className="space-y-3 font-mono text-xs">
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-200">
                ReferenceError: buildScoreReport is not defined
              </div>
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-200">
                <span>Fix: import {'{ buildScoreReport }'} from './math'</span>
                <span className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                  1-Click Fix
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3 text-indigo-200">
                <span>AI Multimodal: pega capturas Ctrl+V o arrastra archivos</span>
                <Sparkles className="h-4 w-4 text-indigo-300" />
              </div>
            </div>
          </div>

          <div className="order-1 space-y-4 lg:order-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400">
              <Wrench className="h-4 w-4" />
              <span>Reparador Inteligente & IA Multimodal</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Detecta fallos al momento y aplícalos con Diff visual
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              Cada error en ejecución o consola pasa por nuestro motor de diagnóstico instantáneo. Si falta un import o paquete npm, repáralo en 1 clic; para bugs complejos, envíalo directo al Agente IA con Ollama, Gemini, Claude u OpenAI.
            </p>
          </div>
        </div>

        {/* Row 3 */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <Layers className="h-4 w-4" />
              <span>Git Visual · LSP · Extensiones .vsix</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Control Git por commit, Inspector LSP y Snippets vivos
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              Inicializa repositorios con `.gitignore` inteligente recomendado, inspecciona los archivos exactos tocados en cada commit anterior en Side-by-Side Diff, importa paquetes `.vsix` y haz clic en la barra inferior para inspeccionar tus LSP y snippets activos.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { icon: Cpu, title: 'LSP Inspector', desc: 'Rutas binarias y re-escaneo desde StatusBar' },
              { icon: Blocks, title: 'Extensiones & MCP', desc: 'Importa .vsix, temas VS Code y toolchains MCP' },
              { icon: Terminal, title: 'Local PTY & HTML Live', desc: 'PowerShell, Bash, SSH PTY y Live Browser Preview' },
              { icon: ShieldCheck, title: 'Multi-Idioma Real', desc: 'Español, English, Français, Português y Deutsch' },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-white/10 bg-[#0d111a] p-4"
              >
                <card.icon className="mb-2 h-4 w-4 text-indigo-400" />
                <div className="font-semibold text-white">{card.title}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Open Source Footer */}
      <footer className="border-t border-white/[0.07] py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">ZynkIDE</span>
            <span>·</span>
            <span>MIT Open Source</span>
          </div>
          <div className="flex items-center gap-4">
            <a href={DOWNLOAD_EXE_URL} className="text-zinc-200 hover:text-white">
              {t.landingBtnDownload}
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="text-zinc-200 hover:text-white"
            >
              github.com/yeosinn/Zynk-ide
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
