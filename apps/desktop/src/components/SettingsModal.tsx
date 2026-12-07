import { useState } from 'react';
import { CheckCircle2, Server, Sparkles, X } from 'lucide-react';
import type { AiTutorConfig } from '@zynkide/shared';
import { checkServerHealth } from '../core/apiClient';
import { useZynkStore } from '../core/store';

export function SettingsModal() {
  const {
    settingsOpen,
    serverUrl,
    aiConfig,
    iconStyle,
    pureCodeMode,
    appInfo,
    setSettingsOpen,
    setIconStyle,
    setPureCodeMode,
    saveServerUrl,
    saveAiConfig,
    pushToast,
  } = useZynkStore();

  const [urlInput, setUrlInput] = useState(serverUrl);
  const [aiForm, setAiForm] = useState<AiTutorConfig>(aiConfig);
  const [healthText, setHealthText] = useState<string | null>(null);

  if (!settingsOpen) return null;

  const testHealth = async () => {
    setHealthText('Probando...');
    try {
      const res = await checkServerHealth(urlInput);
      setHealthText(`OK · ${res.service} (db: ${res.db})`);
      pushToast('success', 'Servidor conectado correctamente');
    } catch (err) {
      setHealthText(err instanceof Error ? err.message : String(err));
      pushToast('error', 'No se pudo conectar con el servidor');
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

  const handleSave = async () => {
    await saveServerUrl(urlInput);
    await saveAiConfig(aiForm);
    setSettingsOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-lg border p-5"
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
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Server className="h-3.5 w-3.5 text-indigo-400" />
              Servidor Social (apide.zynkapp.es)
            </label>
            <div className="flex gap-2">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://apide.zynkapp.es"
                className="flex-1 rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
              <button
                onClick={() => void testHealth()}
                className="rounded-md border px-3 py-1.5 text-xs text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Probar
              </button>
            </div>
            {healthText && (
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                {healthText}
              </div>
            )}
          </div>

          <div
            className="space-y-2.5 border-t pt-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <label className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              Motor Multi-IA (Agente + Tutor Socrático)
            </label>

            <select
              value={aiForm.provider}
              onChange={(e) => handleProviderChange(e.target.value as AiTutorConfig['provider'])}
              className="w-full rounded-md border px-2.5 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <option value="none">Desactivado (solo pistas curadas)</option>
              <option value="ollama">Ollama Local (Gratis, offline)</option>
              <option value="gemini">Google Gemini (API Key)</option>
              <option value="claude">Anthropic Claude (API Key)</option>
              <option value="openai_compatible">OpenAI / Groq / OpenRouter / DeepSeek</option>
            </select>

            {aiForm.provider !== 'none' && (
              <div className="space-y-2">
                {(aiForm.provider === 'ollama' || aiForm.provider === 'openai_compatible') && (
                  <input
                    value={aiForm.baseUrl}
                    onChange={(e) => setAiForm({ ...aiForm, baseUrl: e.target.value })}
                    placeholder="Base URL"
                    className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                )}
                <input
                  value={aiForm.model}
                  onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                  placeholder="Modelo (ej. gemini-2.5-flash, claude-3-5-sonnet-latest)"
                  className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                {aiForm.provider !== 'ollama' && (
                  <input
                    type="password"
                    value={aiForm.apiKey}
                    onChange={(e) => setAiForm({ ...aiForm, apiKey: e.target.value })}
                    placeholder="API Key (guardada en SQLite local)"
                    className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                )}
              </div>
            )}
          </div>

          <div
            className="grid grid-cols-2 gap-3 border-t pt-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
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

          <div
            className="flex items-center justify-between border-t pt-3 font-mono text-[11px] text-[var(--text-muted)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span>Runtime: {appInfo?.runtime ?? 'detectando'}</span>
            <span>v{appInfo?.version ?? '0.1.0'}</span>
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
