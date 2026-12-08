import { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  CheckCircle2,
  Cloud,
  Code2,
  FolderCog,
  Palette,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { AiTutorConfig, AutoSaveMode, LanguageCode } from '@zynkide/shared';
import { checkServerHealth } from '../core/apiClient';
import {
  AI_PROVIDER_DEFAULTS,
  detectOllamaModels,
  detectProviderModels,
  GROQ_RECOMMENDED_MODELS,
  sanitizeAiConfig,
  testAiConnection,
} from '../core/aiEngine';
import { isTauriEnvironment } from '../core/bridge';
import { LANGUAGE_LABELS, useT } from '../core/i18n';
import { DEFAULT_IDE_SETTINGS, useZynkStore } from '../core/store';
import { GitHubIcon } from './GitHubIcon';

type SettingsSection = 'files' | 'editor' | 'terminal' | 'github' | 'ai' | 'appearance';

export function SettingsModal() {
  const {
    settingsOpen,
    settingsSection,
    language,
    serverUrl,
    aiConfig,
    ideSettings,
    iconStyle,
    pureCodeMode,
    gitIdentity,
    githubPat,
    githubUser,
    appInfo,
    winContextMenuStatus,
    updateAvailable,
    updateDownloading,
    setSettingsOpen,
    setLanguage,
    setIconStyle,
    setPureCodeMode,
    updateIdeSettings,
    toggleWindowsContextMenu,
    saveAiConfig,
    saveGitIdentity,
    connectGithubPat,
    disconnectGithubPat,
    checkForAppUpdates,
    installAppUpdate,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const [section, setSection] = useState<SettingsSection>('files');
  const [searchQuery, setSearchQuery] = useState('');
  const [aiForm, setAiForm] = useState<AiTutorConfig>(aiConfig);
  const [gitName, setGitName] = useState(gitIdentity.name);
  const [gitEmail, setGitEmail] = useState(gitIdentity.email);
  const [patInput, setPatInput] = useState('');
  const [connectingGh, setConnectingGh] = useState(false);
  const [healthText, setHealthText] = useState<string | null>(null);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [providerModels, setProviderModels] = useState<string[]>([]);
  const [checkingModels, setCheckingModels] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestStatus, setAiTestStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (settingsOpen) {
      setAiForm(sanitizeAiConfig(aiConfig));
      setProviderModels([]);
      setAiTestStatus(null);
      setGitName(gitIdentity.name);
      setGitEmail(gitIdentity.email);
      setSection(settingsSection);
    }
  }, [settingsOpen, aiConfig, gitIdentity, settingsSection]);

  if (!settingsOpen) return null;

  const q = searchQuery.trim().toLowerCase();
  const matches = (keywords: string) => !q || keywords.toLowerCase().includes(q);
  const showSection = (id: SettingsSection, keywords: string) =>
    q ? matches(keywords) : section === id;

  const testCloud = async () => {
    setHealthText('Comprobando...');
    try {
      const res = await checkServerHealth(serverUrl);
      setHealthText(`OK · Zynk Cloud (${res.db})`);
    } catch (err) {
      setHealthText(err instanceof Error ? err.message : String(err));
    }
  };

  const handleProviderChange = (provider: AiTutorConfig['provider']) => {
    const preset = AI_PROVIDER_DEFAULTS[provider] ?? AI_PROVIDER_DEFAULTS.none;
    setAiTestStatus(null);
    setProviderModels([]);
    setAiForm((prev) => ({
      ...prev,
      provider,
      baseUrl: preset.baseUrl,
      model: preset.model,
    }));
    if (provider === 'ollama') {
      void handleScanOllama(preset.baseUrl);
    }
  };

  const handleScanProviderModels = async () => {
    setCheckingModels(true);
    try {
      const cleaned = sanitizeAiConfig(aiForm);
      const list = await detectProviderModels(cleaned, githubPat);
      setProviderModels(list);
      if (list.length > 0 && !list.includes(cleaned.model)) {
        setAiForm((prev) => ({ ...prev, model: list[0] }));
      }
      pushToast(
        list.length > 0 ? 'success' : 'info',
        list.length > 0
          ? `${list.length} modelo(s) activos detectados en ${cleaned.provider}`
          : 'Pega tu API Key primero o comprueba que tenga permisos de modelos'
      );
    } finally {
      setCheckingModels(false);
    }
  };

  const handleTestAi = async () => {
    const cleaned = sanitizeAiConfig(aiForm);
    setAiForm(cleaned);
    setTestingAi(true);
    setAiTestStatus(null);
    try {
      await saveAiConfig(cleaned);
      const res = await testAiConnection(cleaned, githubPat);
      if (res.model && res.model !== cleaned.model) {
        const updated = { ...cleaned, model: res.model };
        setAiForm(updated);
        await saveAiConfig(updated);
      }
      setAiTestStatus({
        ok: true,
        text: `Conectado (${res.model}) · Respuesta: ${res.reply.slice(0, 60)}`,
      });
      pushToast('success', `IA conectada (${res.model})`);
    } catch (err) {
      const list = await detectProviderModels(cleaned, githubPat);
      if (list.length > 0) setProviderModels(list);
      const msg = err instanceof Error ? err.message : String(err);
      setAiTestStatus({ ok: false, text: msg });
      pushToast('error', msg);
    } finally {
      setTestingAi(false);
    }
  };

  const handleScanOllama = async (url = aiForm.baseUrl) => {
    setCheckingOllama(true);
    try {
      const list = await detectOllamaModels(url || 'http://localhost:11434');
      setOllamaModels(list);
      if (list.length > 0 && !list.includes(aiForm.model)) {
        setAiForm((prev) => ({ ...prev, model: list[0] }));
      }
      pushToast(list.length > 0 ? 'success' : 'info', list.length > 0 ? `${list.length} modelo(s) Ollama detectados` : 'No se detectó Ollama ejecutándose en localhost:11434');
    } finally {
      setCheckingOllama(false);
    }
  };

  const handleConnectGithub = async () => {
    if (!patInput.trim() || connectingGh) return;
    setConnectingGh(true);
    try {
      await connectGithubPat(patInput.trim());
      setPatInput('');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err));
    } finally {
      setConnectingGh(false);
    }
  };

  const handleSaveAndClose = async () => {
    const cleaned = sanitizeAiConfig(aiForm);
    setAiForm(cleaned);
    await saveAiConfig(cleaned);
    if (gitName.trim() && gitEmail.trim() && (gitName !== gitIdentity.name || gitEmail !== gitIdentity.email)) {
      await saveGitIdentity(gitName, gitEmail).catch(() => {});
    }
    setSettingsOpen(false);
  };

  const navItems: { id: SettingsSection; label: string; icon: typeof FolderCog }[] = [
    { id: 'files', label: 'Archivos y AutoSave', icon: FolderCog },
    { id: 'editor', label: 'Editor Monaco', icon: Code2 },
    { id: 'terminal', label: 'Terminal PTY', icon: Terminal },
    { id: 'github', label: 'GitHub & Git', icon: Sparkles },
    { id: 'ai', label: 'Agente IA', icon: Sparkles },
    { id: 'appearance', label: 'Apariencia y Cloud', icon: Palette },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="flex h-[82vh] max-h-[680px] w-full max-w-3xl flex-col overflow-hidden rounded-xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar + Search */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {t.settingsTitle}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              AutoSave, Editor, Terminal & Language apply immediately.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ajuste (autosave, font, tab...)"
                className="w-52 bg-transparent outline-none placeholder:text-[var(--text-muted)]"
              />
            </div>

            <button
              onClick={() => setSettingsOpen(false)}
              className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Category Nav + Right Settings Scroll Area */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {!q && (
            <nav
              className="w-48 shrink-0 space-y-1 border-r p-2.5 text-xs"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
            >
              {navItems.map((item) => {
                const active = section === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => setSection(item.id)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left transition ${
                      active
                        ? 'bg-indigo-600/20 font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                    }`}
                  >
                    {item.id === 'github' ? (
                      <GitHubIcon className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Icon className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-4">
                <button
                  onClick={() => {
                    updateIdeSettings(DEFAULT_IDE_SETTINGS);
                    pushToast('info', 'Ajustes del editor restablecidos');
                  }}
                  className="flex w-full items-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restablecer defecto
                </button>
              </div>
            </nav>
          )}

          <div className="flex-1 space-y-6 overflow-y-auto p-5 text-xs">
            {/* FILES & AUTO-SAVE */}
            {showSection('files', 'files autoSave autoguardado ventana foco delay whitespace split abrir') && (
              <section className="space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                  Archivos y Auto-Guardado (Estilo VS Code)
                </div>

                <div className="space-y-1.5">
                  <label className="font-medium text-[var(--text-primary)]">
                    Modo de Auto-Guardado (<code>files.autoSave</code>)
                  </label>
                  <select
                    value={ideSettings.autoSave}
                    onChange={(e) => updateIdeSettings({ autoSave: e.target.value as AutoSaveMode })}
                    className="w-full rounded-md border px-2.5 py-1.5 outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="afterDelay">afterDelay — Guardar automáticamente todo el rato tras pausa</option>
                    <option value="onWindowChange">onWindowChange — Guardar al cambiar de ventana (Alt+Tab)</option>
                    <option value="onFocusChange">onFocusChange — Guardar al cambiar de archivo o perder foco</option>
                    <option value="off">off — Guardado manual únicamente (Ctrl+S)</option>
                  </select>
                </div>

                {ideSettings.autoSave === 'afterDelay' && (
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span>Retardo de Auto-Guardado (ms)</span>
                      <span className="font-mono text-[var(--text-primary)]">{ideSettings.autoSaveDelayMs} ms</span>
                    </label>
                    <input
                      type="range"
                      min={250}
                      max={3000}
                      step={50}
                      value={ideSettings.autoSaveDelayMs}
                      onChange={(e) => updateIdeSettings({ autoSaveDelayMs: Number(e.target.value) })}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="font-medium text-[var(--text-primary)]">
                    Comportamiento al hacer clic en un archivo
                  </label>
                  <select
                    value={ideSettings.defaultFileOpenTarget}
                    onChange={(e) =>
                      updateIdeSettings({
                        defaultFileOpenTarget: e.target.value as 'active' | 'splitRight',
                      })
                    }
                    className="w-full rounded-md border px-2.5 py-1.5 outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="active">Abrir en pestaña actual / encima (grupo con foco)</option>
                    <option value="splitRight">Abrir siempre a la derecha (Split View)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2.5 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={ideSettings.keepTabsOpen}
                      onChange={(e) => updateIdeSettings({ keepTabsOpen: e.target.checked })}
                      className="accent-indigo-500"
                    />
                    <span>Mantener todos los archivos abiertos en pestañas (desactivar modo vista previa)</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2.5">
                    <input
                      type="checkbox"
                      checked={ideSettings.trimTrailingWhitespace}
                      onChange={(e) => updateIdeSettings({ trimTrailingWhitespace: e.target.checked })}
                      className="accent-indigo-500"
                    />
                    <span>Recortar espacios al final de línea</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2.5">
                    <input
                      type="checkbox"
                      checked={ideSettings.insertFinalNewline}
                      onChange={(e) => updateIdeSettings({ insertFinalNewline: e.target.checked })}
                      className="accent-indigo-500"
                    />
                    <span>Insertar salto de línea al guardar</span>
                  </label>
                </div>
              </section>
            )}

            {/* EDITOR MONACO */}
            {showSection('editor', 'editor monaco fuente fontSize tabSize wordWrap minimap lineNumbers formatOnSave cursor bracket') && (
              <section className="space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                  Editor Monaco
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Tamaño fuente ({ideSettings.fontSize}px)</label>
                    <input
                      type="range"
                      min={11}
                      max={22}
                      step={0.5}
                      value={ideSettings.fontSize}
                      onChange={(e) => updateIdeSettings({ fontSize: Number(e.target.value) })}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Tabulación (espacios)</label>
                    <select
                      value={ideSettings.tabSize}
                      onChange={(e) => updateIdeSettings({ tabSize: Number(e.target.value) })}
                      className="w-full rounded border px-2 py-1.5 outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <option value={2}>2 espacios</option>
                      <option value={4}>4 espacios</option>
                      <option value={8}>8 espacios</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Números de línea</label>
                    <select
                      value={ideSettings.lineNumbers}
                      onChange={(e) =>
                        updateIdeSettings({ lineNumbers: e.target.value as 'on' | 'off' | 'relative' })
                      }
                      className="w-full rounded border px-2 py-1.5 outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <option value="on">Normales (on)</option>
                      <option value="relative">Relativos (Vim)</option>
                      <option value="off">Ocultos (off)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Animación cursor</label>
                    <select
                      value={ideSettings.cursorBlinking}
                      onChange={(e) =>
                        updateIdeSettings({
                          cursorBlinking: e.target.value as 'blink' | 'smooth' | 'phase' | 'expand' | 'solid',
                        })
                      }
                      className="w-full rounded border px-2 py-1.5 outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <option value="smooth">Suave (smooth)</option>
                      <option value="blink">Clásico (blink)</option>
                      <option value="phase">Pulso (phase)</option>
                      <option value="solid">Fijo (solid)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2">
                    <input
                      type="checkbox"
                      checked={ideSettings.wordWrap === 'on'}
                      onChange={(e) => updateIdeSettings({ wordWrap: e.target.checked ? 'on' : 'off' })}
                      className="accent-indigo-500"
                    />
                    <span>Ajuste de línea (Word Wrap)</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2">
                    <input
                      type="checkbox"
                      checked={ideSettings.minimap}
                      onChange={(e) => updateIdeSettings({ minimap: e.target.checked })}
                      className="accent-indigo-500"
                    />
                    <span>Mostrar Minimapa</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2">
                    <input
                      type="checkbox"
                      checked={ideSettings.formatOnSave}
                      onChange={(e) => updateIdeSettings({ formatOnSave: e.target.checked })}
                      className="accent-indigo-500"
                    />
                    <span>Formatear al guardar (Ctrl+S)</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-hairline)] p-2">
                    <input
                      type="checkbox"
                      checked={ideSettings.bracketPairColorization}
                      onChange={(e) => updateIdeSettings({ bracketPairColorization: e.target.checked })}
                      className="accent-indigo-500"
                    />
                    <span>Colorear pares de llaves</span>
                  </label>
                </div>
              </section>
            )}

            {/* TERMINAL */}
            {showSection('terminal', 'terminal pty shell powershell cmd bash fontSize cursor') && (
              <section className="space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                  Terminal PTY Integrada
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Fuente ({ideSettings.terminalFontSize}px)</label>
                    <input
                      type="range"
                      min={10}
                      max={18}
                      step={0.5}
                      value={ideSettings.terminalFontSize}
                      onChange={(e) => updateIdeSettings({ terminalFontSize: Number(e.target.value) })}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Estilo cursor</label>
                    <select
                      value={ideSettings.terminalCursorStyle}
                      onChange={(e) =>
                        updateIdeSettings({
                          terminalCursorStyle: e.target.value as 'block' | 'underline' | 'bar',
                        })
                      }
                      className="w-full rounded border px-2 py-1.5 outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <option value="block">Bloque</option>
                      <option value="bar">Barra vertical</option>
                      <option value="underline">Subrayado</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[var(--text-secondary)]">Shell predeterminada</label>
                    <select
                      value={ideSettings.terminalShell}
                      onChange={(e) =>
                        updateIdeSettings({
                          terminalShell: e.target.value as 'auto' | 'powershell' | 'cmd' | 'git-bash',
                        })
                      }
                      className="w-full rounded border px-2 py-1.5 outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <option value="auto">Automática</option>
                      <option value="powershell">Windows PowerShell</option>
                      <option value="cmd">Símbolo del sistema (CMD)</option>
                      <option value="git-bash">Git Bash</option>
                    </select>
                  </div>
                </div>
              </section>
            )}

            {/* GITHUB & GIT */}
            {showSection('github', 'github pat git commit push pull nombre email identidad') && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                    <GitHubIcon className="h-3.5 w-3.5" />
                    Cuenta GitHub & Identidad Git
                  </span>
                  {githubUser && (
                    <button
                      onClick={() => void disconnectGithubPat()}
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Desconectar @{githubUser.login}
                    </button>
                  )}
                </div>

                {githubUser ? (
                  <div
                    className="flex items-center gap-2.5 rounded-md border p-2.5"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <img src={githubUser.avatarUrl} alt={githubUser.login} className="h-7 w-7 rounded-full" />
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      GitHub conectado como <strong className="text-[var(--text-primary)]">@{githubUser.login}</strong> (listo para clonar privados, crear repos, Pull y Push).
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-1.5">
                    <input
                      type="password"
                      value={patInput}
                      onChange={(e) => setPatInput(e.target.value)}
                      placeholder="GitHub Personal Access Token (ghp_...)"
                      className="min-w-0 flex-1 rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    />
                    <button
                      disabled={connectingGh || !patInput.trim()}
                      onClick={() => void handleConnectGithub()}
                      className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                    >
                      {connectingGh ? '...' : 'Conectar'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={gitName}
                    onChange={(e) => setGitName(e.target.value)}
                    placeholder="git config user.name"
                    className="rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  />
                  <input
                    value={gitEmail}
                    onChange={(e) => setGitEmail(e.target.value)}
                    placeholder="git config user.email"
                    className="rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  />
                </div>
              </section>
            )}

            {/* AI AGENT */}
            {showSection('ai', 'ia agente ollama gemini claude openai modelo key puro codigo') && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    Agente IA Multimodal
                  </span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={pureCodeMode}
                      onChange={(e) => setPureCodeMode(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    Modo Puro Código (ocultar IA)
                  </label>
                </div>

                <div
                  className="space-y-2 rounded-lg border p-3 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="font-semibold text-indigo-300">{t.aiFreeTitle}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'groq', label: 'Groq Free (GPT-OSS 120B)', url: 'https://console.groq.com/keys' },
                      { id: 'gemini', label: 'Gemini Free (Flash + Imágenes)', url: 'https://aistudio.google.com/apikey' },
                      { id: 'github_models', label: 'GitHub Models (con GitHub PAT)' },
                      { id: 'ollama', label: 'Ollama Local (100% gratis)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleProviderChange(opt.id as AiTutorConfig['provider'])}
                        className={`rounded-md border px-2 py-1 text-[10.5px] transition ${
                          aiForm.provider === opt.id
                            ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {aiForm.provider === 'groq' && (
                    <p className="text-[var(--text-muted)]">
                      Obtén tu key gratuita en <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="text-indigo-400 underline">console.groq.com/keys</a>. Ultra rápido para código.
                    </p>
                  )}
                  {aiForm.provider === 'gemini' && (
                    <p className="text-[var(--text-muted)]">
                      Key gratuita multimodal (soporta capturas) en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-indigo-400 underline">aistudio.google.com/apikey</a>.
                    </p>
                  )}
                  {aiForm.provider === 'github_models' && (
                    <p className="text-[var(--text-muted)]">
                      Usa automáticamente tu Token de GitHub si ya conectaste GitHub PAT, o pega otro token abajo.
                    </p>
                  )}
                </div>

                <select
                  value={aiForm.provider}
                  onChange={(e) => handleProviderChange(e.target.value as AiTutorConfig['provider'])}
                  className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="none">Desactivado</option>
                  <option value="groq">Groq Free API (GPT-OSS 120B · gratis)</option>
                  <option value="gemini">Google Gemini (capa gratuita + capturas)</option>
                  <option value="github_models">GitHub Models (gratis con GitHub PAT)</option>
                  <option value="ollama">Ollama Local (100% gratis sin API key)</option>
                  <option value="claude">Anthropic Claude</option>
                  <option value="openai_compatible">OpenAI / Compatible</option>
                </select>

                {aiForm.provider !== 'none' && (
                  <div className="space-y-2">
                    <input
                      value={aiForm.baseUrl}
                      onChange={(e) => setAiForm({ ...aiForm, baseUrl: e.target.value })}
                      placeholder="Base URL"
                      className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    />
                    <div className="flex gap-2">
                      <input
                        value={aiForm.model}
                        onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                        placeholder="Modelo (ej. openai/gpt-oss-120b, gemini-2.5-flash)"
                        className="min-w-0 flex-1 rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                      {aiForm.provider === 'ollama' ? (
                        <button
                          type="button"
                          onClick={() => void handleScanOllama()}
                          disabled={checkingOllama}
                          className="shrink-0 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-indigo-300 hover:bg-white/[0.04]"
                        >
                          {checkingOllama ? '...' : t.aiDetectOllama}
                        </button>
                      ) : ['groq', 'github_models', 'openai_compatible'].includes(aiForm.provider) ? (
                        <button
                          type="button"
                          onClick={() => void handleScanProviderModels()}
                          disabled={checkingModels}
                          className="shrink-0 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-indigo-300 hover:bg-white/[0.04]"
                        >
                          {checkingModels ? '...' : 'Detectar modelos'}
                        </button>
                      ) : null}
                    </div>
                    {aiForm.provider === 'ollama' && ollamaModels.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {ollamaModels.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setAiForm({ ...aiForm, model: m })}
                            className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                              aiForm.model === m
                                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                                : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                    {(aiForm.provider === 'groq' || providerModels.length > 0) &&
                      aiForm.provider !== 'ollama' && (
                        <div className="flex flex-wrap gap-1">
                          {(providerModels.length > 0
                            ? providerModels.slice(0, 8)
                            : GROQ_RECOMMENDED_MODELS
                          ).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setAiForm({ ...aiForm, model: m })}
                              className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                                aiForm.model === m
                                  ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-300'
                                  : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      )}
                    {aiForm.provider !== 'ollama' && (
                      <input
                        type="password"
                        value={aiForm.apiKey}
                        onChange={(e) => setAiForm({ ...aiForm, apiKey: e.target.value })}
                        placeholder={
                          aiForm.provider === 'github_models'
                            ? 'Opcional si ya vinculaste GitHub PAT'
                            : 'API Key (guardada localmente)'
                        }
                        className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleTestAi()}
                        disabled={testingAi}
                        className="flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-50"
                      >
                        <Sparkles className="h-3 w-3" />
                        {testingAi ? 'Probando conexión...' : 'Guardar y probar conexión IA'}
                      </button>
                      {aiTestStatus && (
                        <span
                          className={`text-[11px] ${
                            aiTestStatus.ok ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {aiTestStatus.text}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* APPEARANCE, CLOUD & UPDATES */}
            {showSection('appearance', 'apariencia iconos idioma language español english cloud servidor updater actualizar version windows explorer menu contextual abrir con') && (
              <section className="space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                  Apariencia, Idioma, Zynk Cloud y Actualizaciones
                </div>

                <div className="space-y-1.5">
                  <label className="text-[var(--text-secondary)]">{t.languageLabel}</label>
                  <select
                    value={language}
                    onChange={(e) => {
                      const next = e.target.value as LanguageCode;
                      setLanguage(next);
                      pushToast('info', `${LANGUAGE_LABELS[next]}`);
                    }}
                    className="w-full rounded-md border px-2.5 py-1.5 outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    {(Object.entries(LANGUAGE_LABELS) as [LanguageCode, string][]).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[var(--text-secondary)]">Iconos de archivos en el Explorador</label>
                  <select
                    value={iconStyle}
                    onChange={(e) => setIconStyle(e.target.value as 'colored' | 'mono')}
                    className="w-full rounded-md border px-2.5 py-1.5 outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="colored">A color (por lenguaje)</option>
                    <option value="mono">Monocromo minimalista</option>
                  </select>
                </div>

                <div
                  className="flex items-center justify-between rounded-md border p-3"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-emerald-400" />
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">Zynk Cloud Oficial</div>
                      <div className="font-mono text-[10.5px] text-[var(--text-muted)]">
                        {healthText ?? 'Servidor único apide.zynkapp.es (Social, Marketplace, Yjs)'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => void testCloud()}
                    className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Comprobar
                  </button>
                </div>

                {isTauriEnvironment() && winContextMenuStatus?.supported && (
                  <div
                    className="flex items-center justify-between gap-3 rounded-md border p-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">
                        Menú contextual de Windows ("Abrir con ZynkIDE")
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Añade la opción con su icono al hacer clic derecho sobre archivos, carpetas o el fondo del Explorador.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleWindowsContextMenu(!winContextMenuStatus.enabled)}
                      className={`shrink-0 rounded border px-2.5 py-1 text-[11px] font-medium transition ${
                        winContextMenuStatus.enabled
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          : 'border-[var(--border-hairline)] bg-white/[0.04] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {winContextMenuStatus.enabled ? 'Activado (Quitar)' : 'Activar'}
                    </button>
                  </div>
                )}

                <div
                  className="flex items-center justify-between rounded-md border p-3 font-mono text-[11px] text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <span>
                    {appInfo?.runtime ?? 'local'} · v{appInfo?.version ?? '0.8.1'}
                  </span>
                  {isTauriEnvironment() &&
                    (updateAvailable ? (
                      <button
                        disabled={updateDownloading}
                        onClick={() => void installAppUpdate()}
                        className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-sans text-[11px] font-medium text-white"
                      >
                        <ArrowDownCircle className="h-3 w-3" />
                        {updateDownloading ? 'Instalando...' : `Actualizar a v${updateAvailable.version}`}
                      </button>
                    ) : (
                      <button
                        onClick={() => void checkForAppUpdates(false)}
                        className="flex items-center gap-1 text-indigo-400 hover:underline"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Buscar actualizaciones
                      </button>
                    ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
        >
          <button
            onClick={() => setSettingsOpen(false)}
            className="rounded-md border px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Cerrar
          </button>
          <button
            onClick={() => void handleSaveAndClose()}
            className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            Guardar IA/Git y cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
