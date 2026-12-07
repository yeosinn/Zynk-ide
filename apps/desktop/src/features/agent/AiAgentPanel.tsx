import { useRef, useState } from 'react';
import type { WorkspaceTreeEntry } from '@zynkide/shared';
import { Check, EyeOff, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react';
import { runUnifiedAi, type AiChatMessage } from '../../core/aiEngine';
import { useZynkStore } from '../../core/store';
import { ZynkDiffViewer } from '../../components/ZynkMonacoEditor';

function flattenWorkspacePaths(entries: WorkspaceTreeEntry[], acc: string[] = []): string[] {
  for (const e of entries) {
    if (e.isDir) flattenWorkspacePaths(e.children, acc);
    else acc.push(e.path);
  }
  return acc;
}

export function AiAgentPanel() {
  const {
    aiConfig,
    aiPanelWidth,
    editorRightOpen,
    pureCodeMode,
    workspaceTree,
    workspaceActiveFile,
    workspaceFileContents,
    consoleEntries,
    workspaceExtensions,
    activeSkillNames,
    lastAiRollback,
    setSettingsOpen,
    setAiPanelWidth,
    toggleEditorRightPanel,
    setPureCodeMode,
    applyAiPatchToWorkspace,
    rollbackLastAiPatch,
    pushToast,
  } = useZynkStore();

  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [pendingPatch, setPendingPatch] = useState<{
    filename: string;
    original: string;
    modified: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (pureCodeMode || !editorRightOpen) return null;

  const activeSkills =
    workspaceExtensions?.skills.filter((s) => activeSkillNames.includes(s.name)) ?? [];

  const startResize = (startEvt: React.MouseEvent) => {
    startEvt.preventDefault();
    const startX = startEvt.clientX;
    const initialW = aiPanelWidth;

    const onMove = (moveEvt: MouseEvent) => {
      const delta = startX - moveEvt.clientX;
      setAiPanelWidth(initialW + delta);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleSend = async () => {
    const q = prompt.trim();
    if (!q || busy) return;

    if (!workspaceActiveFile) {
      pushToast('info', 'Abre un archivo primero para que el Agente lo analice');
      return;
    }

    const code = workspaceFileContents[workspaceActiveFile] ?? '';
    const lastError =
      [...consoleEntries]
        .reverse()
        .find((e) => e.level === 'stderr' || e.level === 'fail')?.text ?? '';

    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setPrompt('');
    setBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const reply = await runUnifiedAi({
        mode: 'agent',
        config: aiConfig,
        filename: workspaceActiveFile.split(/[/\\]/).pop() ?? workspaceActiveFile,
        code,
        lastError,
        workspacePaths: flattenWorkspacePaths(workspaceTree),
        activeSkills,
        question: q,
        signal: ctrl.signal,
      });

      setMessages((prev) => [...prev, reply]);
      if (reply.proposedCode) {
        setPendingPatch({
          filename: workspaceActiveFile,
          original: code,
          modified: reply.proposedCode,
        });
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: err instanceof Error ? err.message : String(err) },
      ]);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  return (
    <aside
      className="relative flex shrink-0 flex-col border-l"
      style={{
        width: `${aiPanelWidth}px`,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Drag Resize Handle */}
      <div
        onMouseDown={startResize}
        className="absolute -left-[2px] top-0 z-20 h-full w-1 cursor-col-resize transition hover:bg-indigo-500/60"
        title="Arrastrar para redimensionar"
      />

      <div
        className="flex h-9 shrink-0 items-center justify-between border-b px-3"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          Zynk Agent
        </span>
        <div className="flex items-center gap-2">
          {lastAiRollback && (
            <button
              onClick={() => void rollbackLastAiPatch()}
              className="flex items-center gap-1 text-[10.5px] text-amber-400 hover:underline"
              title="Revertir último cambio aplicado por la IA"
            >
              <RotateCcw className="h-3 w-3" />
              Deshacer
            </button>
          )}
          <button
            onClick={() => setSettingsOpen(true)}
            className="text-[10.5px] text-indigo-400 hover:underline"
          >
            {aiConfig.provider === 'none' ? 'Conectar' : aiConfig.provider}
          </button>
          <button
            onClick={() => setPureCodeMode(true)}
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Activar Modo Puro Código (sin IA)"
          >
            <EyeOff className="h-3 w-3" />
          </button>
          <button
            onClick={toggleEditorRightPanel}
            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Esconder panel IA (Ctrl+I)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {activeSkills.length > 0 && (
        <div
          className="flex flex-wrap gap-1 border-b px-3 py-1.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {activeSkills.map((s) => (
            <span
              key={s.name}
              className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-400"
            >
              skill:{s.name}
            </span>
          ))}
        </div>
      )}

      {/* Diff Review Preview */}
      {pendingPatch && (
        <div
          className="flex h-64 shrink-0 flex-col border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div
            className="flex items-center justify-between px-3 py-1.5 text-[11px]"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <span className="font-medium text-[var(--text-primary)]">Revisión Diff</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={async () => {
                  await applyAiPatchToWorkspace(pendingPatch.modified);
                  setPendingPatch(null);
                }}
                className="flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-emerald-500"
              >
                <Check className="h-3 w-3" />
                Aplicar
              </button>
              <button
                onClick={() => setPendingPatch(null)}
                className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]"
              >
                <X className="h-3 w-3" />
                Descartar
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <ZynkDiffViewer
              filename={pendingPatch.filename}
              original={pendingPatch.original}
              modified={pendingPatch.modified}
            />
          </div>
        </div>
      )}

      {/* Chat Log */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
            <p>
              Pídele al Agente que explique una función, refactorice el archivo actual o encuentre un bug.
            </p>
            <p className="text-[11px]">
              Pulsa <kbd className="font-mono text-[10px]">Ctrl+I</kbd> cuando quieras esconder o mostrar este panel.
            </p>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`whitespace-pre-wrap rounded-md px-2.5 py-2 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-indigo-500/15 text-[var(--text-primary)]'
                  : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
              }`}
            >
              {m.content}
            </div>
          ))
        )}
      </div>

      {/* Input */}
      <div className="border-t p-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div
          className="flex items-center gap-1.5 rounded-md border px-2.5 py-1.5"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSend();
            }}
            placeholder="Pide un cambio o pregunta..."
            className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
          />
          {busy ? (
            <button
              onClick={() => abortRef.current?.abort()}
              className="rounded p-1 text-red-400 hover:bg-red-500/10"
              title="Detener respuesta"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              onClick={() => void handleSend()}
              className="rounded p-1 text-indigo-400 hover:bg-indigo-500/15"
              title="Enviar"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
