import { useEffect, useState, type MouseEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleX,
  ExternalLink,
  Lightbulb,
  RotateCw,
  Server,
  Sparkles,
  Terminal as TerminalIcon,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { isTauriEnvironment } from '../../core/bridge';
import { useT } from '../../core/i18n';
import { useZynkStore } from '../../core/store';
import { InteractiveTerminal } from './InteractiveTerminal';

interface TerminalDrawerProps {
  showTestTab?: boolean;
  showTerminalInput?: boolean;
}

export function TerminalDrawer({
  showTestTab = false,
  showTerminalInput = false,
}: TerminalDrawerProps) {
  const {
    consoleOpen,
    consoleExpanded,
    consoleTab,
    consoleEntries,
    terminalHeight,
    workspaceRoot,
    sshConnected,
    activeSshProfileId,
    sshProfiles,
    sshCurrentFolder,
    sshTerminalTrigger,
    testResultsByMission,
    activeMissionId,
    lastErrorDiagnosis,
    setTerminalHeight,
    toggleConsole,
    toggleConsoleExpanded,
    setConsoleTab,
    clearConsole,
    applyErrorDoctorFix,
    triggerAiErrorRepair,
    dismissErrorDoctor,
    analyzeErrorForDoctor,
  } = useZynkStore();
  const t = useT();

  const [ptyRestartToken, setPtyRestartToken] = useState(0);
  const [ptyMode, setPtyMode] = useState<'local' | 'ssh'>('local');

  useEffect(() => {
    if (sshTerminalTrigger > 0) {
      setPtyMode('ssh');
    }
  }, [sshTerminalTrigger]);

  if (!consoleOpen) return null;

  const testResults = testResultsByMission[activeMissionId] ?? [];
  const activeSshProfile = sshProfiles.find((p) => p.id === activeSshProfileId) ?? null;
  const isSshMode = ptyMode === 'ssh' && Boolean(activeSshProfile);

  const startHeightDrag = (startEvt: MouseEvent) => {
    startEvt.preventDefault();
    const startY = startEvt.clientY;
    const initialH = consoleExpanded ? 320 : terminalHeight;
    const onMove = (moveEvt: globalThis.MouseEvent) => {
      setTerminalHeight(initialH + (startY - moveEvt.clientY));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className="relative flex shrink-0 flex-col border-t"
      style={{
        height: consoleExpanded ? '340px' : `${terminalHeight}px`,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Top Drag Resizer Handle */}
      <div
        onMouseDown={startHeightDrag}
        className="h-1 w-full cursor-row-resize bg-transparent transition hover:bg-indigo-500/40"
        title="Arrastra para ajustar la altura del panel inferior"
      />
      <div
        className="flex h-8 shrink-0 items-center justify-between border-b px-3 text-[11px]"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={() => setConsoleTab('output')}
            className={`border-b py-1.5 text-[11px] font-medium transition ${
              consoleTab === 'output'
                ? 'border-indigo-500 text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            {t.tabOutput}
          </button>

          {showTerminalInput && (
            <button
              onClick={() => setConsoleTab('terminal')}
              className={`border-b py-1.5 text-[11px] font-medium transition ${
                consoleTab === 'terminal'
                  ? 'border-indigo-500 text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {isTauriEnvironment() ? t.tabTerminal : t.tabWebShell}
            </button>
          )}

          {showTestTab && (
            <button
              onClick={() => setConsoleTab('tests')}
              className={`flex items-center gap-1.5 border-b py-1.5 text-[11px] font-medium transition ${
                consoleTab === 'tests'
                  ? 'border-indigo-500 text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              Tests
              {testResults.length > 0 && (
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {testResults.filter((t) => t.passed).length}/{testResults.length}
                </span>
              )}
            </button>
          )}

          <span
            className="hidden max-w-[260px] truncate rounded border px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] sm:inline"
            style={{ borderColor: 'var(--border-hairline)' }}
            title={
              isSshMode && activeSshProfile
                ? `${activeSshProfile.username}@${activeSshProfile.host}:${sshCurrentFolder}`
                : workspaceRoot ?? 'Sin carpeta abierta'
            }
          >
            {isSshMode && activeSshProfile
              ? `ssh://${activeSshProfile.username}@${activeSshProfile.host}:${sshCurrentFolder}`
              : workspaceRoot ?? '~'}
          </span>

          {showTerminalInput && consoleTab === 'terminal' && sshConnected && activeSshProfile && (
            <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] p-0.5 text-[10px]">
              <button
                onClick={() => {
                  setPtyMode('local');
                  setPtyRestartToken((n) => n + 1);
                }}
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
                  !isSshMode ? 'bg-indigo-600 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <TerminalIcon className="h-2.5 w-2.5" />
                {t.terminalLocal}
              </button>
              <button
                onClick={() => {
                  setPtyMode('ssh');
                  setPtyRestartToken((n) => n + 1);
                }}
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
                  isSshMode ? 'bg-emerald-600 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <Server className="h-2.5 w-2.5" />
                {t.terminalSsh}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 text-[var(--text-muted)]">
          {showTerminalInput && consoleTab === 'terminal' ? (
            <button
              onClick={() => setPtyRestartToken((n) => n + 1)}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              title="Reiniciar Shell en carpeta actual"
            >
              <RotateCw className="h-3 w-3" />
              Reiniciar
            </button>
          ) : (
            <div className="flex items-center gap-1">
              {consoleTab === 'output' &&
                consoleEntries.some((e) => e.level === 'stderr' || e.level === 'fail') &&
                !lastErrorDiagnosis && (
                  <button
                    onClick={() => analyzeErrorForDoctor()}
                    className="flex items-center gap-1 rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 text-[10.5px] text-red-300 transition hover:bg-red-500/20"
                    title={t.doctorExplain}
                  >
                    <Wrench className="h-3 w-3" />
                    {t.doctorExplain}
                  </button>
                )}
              <button
                onClick={clearConsole}
                className="rounded p-1 transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                title="Limpiar salida"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            onClick={toggleConsoleExpanded}
            className="rounded p-1 transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
            title={consoleExpanded ? 'Contraer' : 'Expandir'}
          >
            {consoleExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={toggleConsole}
            className="rounded p-1 transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
            title="Ocultar (Ctrl+J)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Keep InteractiveTerminal mounted across tab switches when showTerminalInput is enabled */}
      {showTerminalInput && (
        <div className={consoleTab === 'terminal' ? 'min-h-0 flex-1' : 'hidden'}>
          <InteractiveTerminal
            key={isSshMode ? `ssh-${activeSshProfile?.id ?? 'none'}` : 'local'}
            restartToken={ptyRestartToken}
            sshProfile={isSshMode ? activeSshProfile : null}
          />
        </div>
      )}

      {consoleTab !== 'terminal' && (
        <div className="selectable-text flex-1 overflow-y-auto px-3 py-2 font-mono text-xs">
          {consoleTab === 'output' && lastErrorDiagnosis && (() => {
            const isTip = lastErrorDiagnosis.severity === 'tip';
            return (
              <div
                className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 font-sans text-xs"
                style={{
                  backgroundColor: isTip ? 'rgba(245, 158, 11, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                  borderColor: isTip ? 'rgba(245, 158, 11, 0.35)' : 'rgba(239, 68, 68, 0.35)',
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className={`flex items-center gap-1.5 font-semibold ${isTip ? 'text-amber-300' : 'text-red-300'}`}>
                    {isTip ? <Lightbulb className="h-3.5 w-3.5 shrink-0" /> : <Wrench className="h-3.5 w-3.5 shrink-0" />}
                    <span>{isTip ? lastErrorDiagnosis.title : `${t.doctorTitle}: ${lastErrorDiagnosis.title}`}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {lastErrorDiagnosis.explanation}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {lastErrorDiagnosis.externalUrl && (
                    <a
                      href={lastErrorDiagnosis.externalUrl.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-amber-500"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {lastErrorDiagnosis.externalUrl.label}
                    </a>
                  )}
                  {lastErrorDiagnosis.autoFix && (
                    <button
                      onClick={() => void applyErrorDoctorFix()}
                      className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-emerald-500"
                    >
                      <Wrench className="h-3 w-3" />
                      {lastErrorDiagnosis.autoFixLabel ?? t.doctorFixAuto}
                    </button>
                  )}
                  {!isTip && (
                    <button
                      onClick={() => triggerAiErrorRepair(lastErrorDiagnosis.rawError)}
                      className="flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-indigo-500"
                    >
                      <Sparkles className="h-3 w-3" />
                      {t.doctorFixAi}
                    </button>
                  )}
                  <button
                    onClick={dismissErrorDoctor}
                    className="rounded p-1 text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                    title="Descartar"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
          {consoleTab === 'tests' && showTestTab ? (
            testResults.length === 0 ? (
              <div className="text-[var(--text-muted)]">Pulsa Test para ejecutar la suite.</div>
            ) : (
              <div className="space-y-1.5">
                {testResults.map((t) => (
                  <div key={t.id} className="flex items-start gap-2 text-xs">
                    {t.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <CircleX className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                    )}
                    <div>
                      <div className={t.passed ? 'text-[var(--text-primary)]' : 'text-red-400'}>
                        {t.label}
                      </div>
                      {t.error && (
                        <div className="text-[11px] text-[var(--text-muted)]">{t.error}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : consoleEntries.length === 0 ? (
            <div className="text-[var(--text-muted)]">Sin salida todavía.</div>
          ) : (
            <div className="space-y-1">
              {consoleEntries.map((entry) => {
                const colorClass =
                  entry.level === 'stderr' || entry.level === 'fail'
                    ? 'text-red-400'
                    : entry.level === 'pass'
                      ? 'text-emerald-400'
                      : entry.level === 'system'
                        ? 'text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]';

                return (
                  <div key={entry.id} className={`whitespace-pre-wrap leading-relaxed ${colorClass}`}>
                    {entry.text}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
