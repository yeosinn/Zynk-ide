import { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  CheckCircle2,
  Cloud,
  Sparkles,
  X,
} from 'lucide-react';
import type { AiTutorConfig } from '@zynkide/shared';
import { GitHubIcon } from './GitHubIcon';
import { checkServerHealth } from '../core/apiClient';
import { isTauriEnvironment } from '../core/bridge';
import { useZynkStore } from '../core/store';

export function SettingsModal() {
  const {
    settingsOpen,
    serverUrl,
    aiConfig,
    iconStyle,
    pureCodeMode,
    gitIdentity,
    githubUser,
    appInfo,
    updateAvailable,
    updateDownloading,
    setSettingsOpen,
    setIconStyle,
    setPureCodeMode,
    saveAiConfig,
    saveGitIdentity,
    connectGithubPat,
    disconnectGithubPat,
    checkForAppUpdates,
    installAppUpdate,
    pushToast,
  } = useZynkStore();

  const [aiForm, setAiForm] = useState<AiTutorConfig>(aiConfig);
  const [gitName, setGitName] = useState(gitIdentity.name);
  const [gitEmail, setGitEmail] = useState(gitIdentity.email);
  const [patInput, setPatInput] = useState('');
  const [connectingGh, setConnectingGh] = useState(false);
  const [healthText, setHealthText] = useState<string | null>(null);

  useEffect(() => {
    if (settingsOpen) {
      setAiForm(aiConfig);
      setGitName(gitIdentity.name);
      setGitEmail(gitIdentity.email);
    }
  }, [settingsOpen, aiConfig, gitIdentity]);

  if (!settingsOpen) return null;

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
    const presets: Record<AiTutorConfig['provider'], { baseUrl: string; model: string }> = {
      none: { baseUrl: '', model: '' },
      ollama: { baseUrl: 'http://localhost:11434', model: 'qwen2.5-coder:7b' },
      gemini: { baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash' },
      claude: { baseUrl: 'https://api.anthropic.com', model: 'claude-3-5-sonnet-latest' },
      openai_compatible: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    };
    setAiForm((prev) => ({
      ...prev,
      provider,
      baseUrl: presets[provider].baseUrl,
      model: presets[provider].model,
    }));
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

  const handleSave = async () => {
    await saveAiConfig(aiForm);
    if (gitName.trim() && gitEmail.trim() && (gitName !== gitIdentity.name || gitEmail !== gitIdentity.email)) {
      await saveGitIdentity(gitName, gitEmail).catch(() => {});
    }
    setSettingsOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-lg border p-5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Ajustes de ZynkIDE</h2>
          <button
            onClick={() => setSettingsOpen(false)}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 text-xs">
          {/* Single Cloud Server Status */}
          <div className="flex items-center justify-between rounded-md border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-emerald-400" />
              <div>
                <div className="font-medium text-[var(--text-primary)]">Zynk Cloud Oficial</div>
                <div className="font-mono text-[10.5px] text-[var(--text-muted)]">
                  {healthText ?? 'Social, Marketplace y Live Share en un servidor único'}
                </div>
              </div>
            </div>
            <button
              onClick={() => void testCloud()}
              className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Verificar
            </button>
          </div>

          {/* GitHub Account + Git Identity */}
          <div className="space-y-2.5 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <GitHubIcon className="h-3.5 w-3.5 text-indigo-400" />
                Cuenta GitHub & Identidad Git (Commits / Push)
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
              <div className="flex items-center gap-2.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-300">
                <img src={githubUser.avatarUrl} alt={githubUser.login} className="h-6 w-6 rounded-full" />
                <span>
                  GitHub conectado como <strong>@{githubUser.login}</strong> (listo para clonar privados, Pull y Push)
                </span>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={patInput}
                  onChange={(e) => setPatInput(e.target.value)}
                  placeholder="GitHub Personal Access Token (ghp_...)"
                  className="flex-1 rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
                <button
                  disabled={!patInput.trim() || connectingGh}
                  onClick={() => void handleConnectGithub()}
                  className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  {connectingGh ? 'Verificando...' : 'Conectar'}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                value={gitName}
                onChange={(e) => setGitName(e.target.value)}
                placeholder="git user.name (ej. Jordi)"
                className="rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
              <input
                value={gitEmail}
                onChange={(e) => setGitEmail(e.target.value)}
                placeholder="git user.email (tu@email.com)"
                className="rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
            </div>
          </div>

          {/* Multi-AI Config */}
          <div className="space-y-2.5 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
            <label className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              Motor Multi-IA (Multimodal + Tutor)
            </label>

            <select
              value={aiForm.provider}
              onChange={(e) => handleProviderChange(e.target.value as AiTutorConfig['provider'])}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="none">Desactivado (solo pistas curadas)</option>
              <option value="ollama">Ollama Local (Gratis, offline)</option>
              <option value="gemini">Google Gemini (Soporta capturas)</option>
              <option value="claude">Anthropic Claude (Soporta capturas)</option>
              <option value="openai_compatible">OpenAI / OpenRouter / Groq</option>
            </select>

            {aiForm.provider !== 'none' && (
              <div className="space-y-2">
                {(aiForm.provider === 'ollama' || aiForm.provider === 'openai_compatible') && (
                  <input
                    value={aiForm.baseUrl}
                    onChange={(e) => setAiForm({ ...aiForm, baseUrl: e.target.value })}
                    placeholder="Base URL"
                    className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  />
                )}
                <input
                  value={aiForm.model}
                  onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                  placeholder="Modelo (ej. gemini-2.5-flash, claude-3-5-sonnet-latest)"
                  className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
                {aiForm.provider !== 'ollama' && (
                  <input
                    type="password"
                    value={aiForm.apiKey}
                    onChange={(e) => setAiForm({ ...aiForm, apiKey: e.target.value })}
                    placeholder="API Key (guardada en SQLite local)"
                    className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  />
                )}
              </div>
            )}
          </div>

          {/* Icon Style + Pure Code Mode */}
          <div className="grid grid-cols-2 gap-3 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                Iconos de archivos
              </label>
              <select
                value={iconStyle}
                onChange={(e) => setIconStyle(e.target.value as 'colored' | 'mono')}
                className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              >
                <option value="colored">A color (por lenguaje)</option>
                <option value="mono">Monocromo minimalista</option>
              </select>
            </div>

            <div className="flex flex-col justify-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={pureCodeMode}
                  onChange={(e) => setPureCodeMode(e.target.checked)}
                  className="accent-indigo-500"
                />
                Modo Puro Código (sin IA)
              </label>
            </div>
          </div>

          {/* Auto-Updater */}
          <div
            className="flex items-center justify-between border-t pt-3 font-mono text-[11px] text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span>
              {appInfo?.runtime ?? 'local'} · v{appInfo?.version ?? '0.1.0'}
            </span>
            {isTauriEnvironment() && (
              updateAvailable ? (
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
              )
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={() => setSettingsOpen(false)}
            className="rounded-md border px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Cancelar
          </button>
          <button
            onClick={() => void handleSave()}
            className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            Guardar ajustes
          </button>
        </div>
      </div>
    </div>
  );
}
