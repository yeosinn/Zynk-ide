import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Cpu,
  EyeOff,
  GitBranch,
  Globe,
  Lightbulb,
  Palette,
  RefreshCw,
  Save,
  Server,
  Shapes,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type { LanguageCode } from '@zynkide/shared';
import { isTauriEnvironment } from '../core/bridge';
import { LANGUAGE_LABELS, useT } from '../core/i18n';
import { languageFromFilename } from '../core/monacoSetup';
import { useZynkStore } from '../core/store';
import { insertAtActiveMonacoCursor } from './ZynkMonacoEditor';

const LANG_ORDER: LanguageCode[] = ['es', 'en', 'fr', 'pt', 'de'];

export function StatusBar() {
  const {
    view,
    language,
    learnSubView,
    iconStyle,
    pureCodeMode,
    lspServers,
    gitSummary,
    diagnostics,
    cursorPosition,
    workspaceActiveFile,
    activeTab,
    loadedSnippetsCount,
    loadedSnippetsList,
    lastErrorDiagnosis,
    appInfo,
    currentUser,
    aiConfig,
    ideSettings,
    sshConnected,
    sshCurrentFolder,
    extensionCommands,
    extensionStatusBadges,
    getActiveTheme,
    cycleTheme,
    setLanguage,
    setIconStyle,
    setPureCodeMode,
    setIdeSidebarTab,
    setConsoleTab,
    setSettingsOpen,
    setView,
    probeLspServers,
    triggerAiErrorRepair,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const [inspector, setInspector] = useState<'lsp' | 'snippets' | null>(null);
  const [probingLsp, setProbingLsp] = useState(false);

  const theme = getActiveTheme();
  const inLearnStudio = view === 'learn' && learnSubView === 'studio';
  const activeFilename =
    view === 'editor' ? workspaceActiveFile : inLearnStudio ? activeTab : null;
  const lang = activeFilename ? languageFromFilename(activeFilename) : null;
  const availableLspCount = lspServers.filter((l) => l.available).length;

  const handleCycleLanguage = () => {
    const idx = LANG_ORDER.indexOf(language);
    const next = LANG_ORDER[(idx + 1) % LANG_ORDER.length];
    setLanguage(next);
    pushToast('info', `${LANGUAGE_LABELS[next]}`);
  };

  const handleReprobeLsp = async () => {
    setProbingLsp(true);
    try {
      await probeLspServers();
    } finally {
      setProbingLsp(false);
    }
  };

  return (
    <footer
      className="relative flex h-6 shrink-0 items-center justify-between border-t px-3 font-mono text-[10.5px]"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--text-muted)',
      }}
    >
      {/* Inspector Popover: LSP or Snippets */}
      {inspector && (
        <div
          className="fixed bottom-7 left-3 z-50 w-[380px] max-w-[92vw] rounded-xl border p-3 font-sans text-xs shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="mb-2 flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center gap-1.5 font-semibold">
              {inspector === 'lsp' ? (
                <>
                  <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{t.lspInspectorTitle} ({availableLspCount}/{lspServers.length})</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  <span>{t.snippetsInspectorTitle} ({loadedSnippetsCount})</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1">
              {inspector === 'lsp' && (
                <button
                  onClick={() => void handleReprobeLsp()}
                  disabled={probingLsp}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                  title="Volver a escanear LSP"
                >
                  <RefreshCw className={`h-3 w-3 ${probingLsp ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                onClick={() => setInspector(null)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {inspector === 'lsp' ? (
              lspServers.length === 0 ? (
                <div className="py-3 text-center text-[11px] text-[var(--text-muted)]">
                  Sin servidores LSP detectados.
                </div>
              ) : (
                lspServers.map((srv) => (
                  <div
                    key={srv.id}
                    className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            srv.available ? 'bg-emerald-400' : 'bg-zinc-600'
                          }`}
                        />
                        <span className="truncate">{srv.language}</span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          ({srv.command})
                        </span>
                      </div>
                      <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                        {srv.available ? `Activo · ${srv.command}` : 'No instalado en PATH'}
                      </div>
                    </div>
                    {srv.available && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                  </div>
                ))
              )
            ) : loadedSnippetsList.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-[var(--text-muted)]">
                Sin snippets activos en este workspace.
              </div>
            ) : (
              loadedSnippetsList.map((sn, i) => (
                <div
                  key={`${sn.prefix}-${i}`}
                  className="flex items-start justify-between gap-2 rounded-md border px-2.5 py-2"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-indigo-300">
                        {sn.prefix}
                      </span>
                      <span className="truncate text-[10px] text-[var(--text-muted)]">
                        {sn.scopes.slice(0, 3).join(', ')}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
                      {sn.description}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const ok = insertAtActiveMonacoCursor(sn.body.replace(/\$\{\d+:?([^}]*)\}/g, '$1'));
                      if (ok) {
                        pushToast('success', `Snippet "${sn.prefix}" insertado`);
                        setInspector(null);
                      } else {
                        pushToast('error', 'Abre un editor primero para insertar el snippet');
                      }
                    }}
                    className="shrink-0 rounded bg-indigo-600/80 px-2 py-1 text-[10px] font-medium text-white hover:bg-indigo-500"
                  >
                    {t.insertSnippet}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3.5">
        {view === 'editor' && gitSummary?.isRepo && (
          <button
            onClick={() => setIdeSidebarTab('git')}
            className="flex items-center gap-1 text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            title="Ver cambios Git"
          >
            <GitBranch className="h-3 w-3 text-indigo-400" />
            {gitSummary.branch}
            {gitSummary.changedFiles > 0 && ` (${gitSummary.changedFiles})`}
          </button>
        )}

        {(inLearnStudio || view === 'editor') && (
          <button
            onClick={() => setConsoleTab('problems')}
            className="flex items-center gap-2 rounded px-1 py-0.5 transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
            title="Abrir pestaña Problemas"
          >
            <span className="flex items-center gap-1">
              <AlertCircle className={`h-3 w-3 ${diagnostics.errors > 0 ? 'text-red-400' : ''}`} />
              {diagnostics.errors}
            </span>
            <span className="flex items-center gap-1">
              <AlertTriangle className={`h-3 w-3 ${diagnostics.warnings > 0 ? 'text-amber-400' : ''}`} />
              {diagnostics.warnings}
            </span>
          </button>
        )}

        {(lastErrorDiagnosis || diagnostics.errors > 0) && view === 'editor' && (
          <button
            onClick={() => triggerAiErrorRepair(lastErrorDiagnosis?.rawError)}
            className="flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-300 transition hover:bg-red-500/25"
            title={t.doctorTitle}
          >
            <Wrench className="h-2.5 w-2.5" />
            {t.doctorFixAi}
          </button>
        )}

        <div className="flex items-center gap-1">
          <button
            onClick={() => setSettingsOpen(true, 'ai')}
            className="flex items-center gap-1 transition hover:text-[var(--text-primary)]"
            title="Configurar proveedor o modelo de IA"
          >
            <Sparkles className="h-3 w-3 text-indigo-400" />
            IA: {aiConfig.provider === 'none' ? 'Sin configurar' : `${aiConfig.provider}${aiConfig.model ? ` · ${aiConfig.model}` : ''}`}
          </button>
          <button
            onClick={() => setPureCodeMode(!pureCodeMode)}
            className={`rounded px-1 py-0.5 transition hover:bg-white/[0.06] ${
              pureCodeMode ? 'text-amber-400' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
            title="Alternar Modo Puro Código (sin IA)"
          >
            <EyeOff className="h-2.5 w-2.5" />
          </button>
        </div>

        <button
          onClick={() => setIconStyle(iconStyle === 'colored' ? 'mono' : 'colored')}
          className="hidden items-center gap-1 transition hover:text-[var(--text-primary)] sm:flex"
          title="Cambiar estilo de iconos de archivo"
        >
          <Shapes className="h-3 w-3" />
          Iconos: {iconStyle === 'colored' ? 'Color' : 'Mono'}
        </button>

        {lspServers.length > 0 && (
          <button
            onClick={() => setInspector((v) => (v === 'lsp' ? null : 'lsp'))}
            className={`hidden items-center gap-1 rounded px-1 py-0.5 transition hover:bg-white/[0.06] hover:text-[var(--text-primary)] md:flex ${
              inspector === 'lsp' ? 'bg-white/[0.08] text-[var(--text-primary)]' : ''
            }`}
            title={t.lspInspectorTitle}
          >
            <Cpu className={`h-3 w-3 ${availableLspCount > 0 ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`} />
            LSP ({availableLspCount})
          </button>
        )}

        {loadedSnippetsCount > 0 && view === 'editor' && (
          <button
            onClick={() => setInspector((v) => (v === 'snippets' ? null : 'snippets'))}
            className={`hidden items-center gap-1 rounded px-1 py-0.5 transition hover:bg-white/[0.06] hover:text-[var(--text-primary)] lg:flex ${
              inspector === 'snippets' ? 'bg-white/[0.08] text-[var(--text-primary)]' : ''
            }`}
            title={t.snippetsInspectorTitle}
          >
            {loadedSnippetsCount} snippets
          </button>
        )}

        {extensionStatusBadges.map((badge, idx) => (
          <button
            key={`${badge.extId}-${badge.commandId ?? idx}`}
            onClick={() => {
              const cmd = extensionCommands.find((c) => c.id === badge.commandId);
              if (cmd) void cmd.run();
            }}
            className="flex items-center gap-1 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300 hover:bg-indigo-500/25"
            title={badge.tooltip ?? badge.label}
          >
            {badge.label}
          </button>
        ))}

        {sshConnected && (
          <button
            onClick={() => setIdeSidebarTab('explorer')}
            className="flex items-center gap-1 text-emerald-400 hover:underline"
            title={`SSH activo en ${sshCurrentFolder}`}
          >
            <Server className="h-3 w-3" />
            SSH
          </button>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={() => setSettingsOpen(true, 'files')}
          className="hidden items-center gap-1 transition hover:text-[var(--text-primary)] md:flex"
          title="Modo de Auto-Guardado (clic para configurar)"
        >
          <Save className={`h-3 w-3 ${ideSettings.autoSave !== 'off' ? 'text-emerald-400' : ''}`} />
          {ideSettings.autoSave === 'off'
            ? 'Manual'
            : ideSettings.autoSave === 'afterDelay'
              ? 'AutoSave'
              : ideSettings.autoSave === 'onWindowChange'
                ? 'Auto (Win)'
                : 'Auto (Focus)'}
        </button>

        {activeFilename && (
          <>
            <span>
              Ln {cursorPosition.line}, Col {cursorPosition.column}
            </span>
            <span className="uppercase">{lang}</span>
            <span>UTF-8</span>
          </>
        )}

        <button
          onClick={handleCycleLanguage}
          className="flex items-center gap-1 uppercase transition hover:text-[var(--text-primary)]"
          title={`${t.languageLabel}: ${LANGUAGE_LABELS[language]}`}
        >
          <Globe className="h-3 w-3" />
          {language}
        </button>

        <button
          onClick={cycleTheme}
          className="flex items-center gap-1 transition hover:text-[var(--text-primary)]"
          title="Cambiar tema rápido"
        >
          <Palette className="h-3 w-3" />
          {theme.name}
        </button>

        {isTauriEnvironment() && appInfo && !appInfo.runtime ? (
          <a
            href="https://nodejs.org/es/download"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 text-amber-300 hover:underline sm:flex"
            title="Tip: Instala Node.js (nodejs.org) para ejecutar scripts y librerías npm"
          >
            <Lightbulb className="h-3 w-3" />
            Tip: Sin Node.js
          </a>
        ) : (
          <span className="hidden items-center gap-1 sm:flex">
            <Terminal className="h-3 w-3" />
            {appInfo?.runtime ?? 'local'}
          </span>
        )}

        <button
          onClick={() => setView('social')}
          className="flex items-center gap-1 transition hover:text-[var(--text-primary)]"
        >
          <Cloud className={`h-3 w-3 ${currentUser ? 'text-emerald-400' : ''}`} />
          {currentUser ? `@${currentUser.username}` : 'Offline'}
        </button>
      </div>
    </footer>
  );
}
