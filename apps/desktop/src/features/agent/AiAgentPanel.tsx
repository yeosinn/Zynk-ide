import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent } from 'react';
import type { AiImageAttachment, WorkspaceTreeEntry } from '@zynkide/shared';
import { Activity, Check, ChevronDown, ChevronUp, EyeOff, FileCode2, ImagePlus, Maximize2, MessageSquarePlus, Paperclip, RotateCcw, Send, Sparkles, Square, Trash2, X } from 'lucide-react';
import {
  applySearchReplaceHunks,
  buildThreadTitle,
  createDefaultChatThread,
  runUnifiedAi,
  type AiChatMessage,
  type ProjectAiChatStore,
} from '../../core/aiEngine';

function formatTokensShort(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}k`;
  return String(tokens);
}
import { readWorkspaceFile } from '../../core/bridge';
import { useT } from '../../core/i18n';
import { useZynkStore, type PendingAiPatch } from '../../core/store';
import { MarkdownContent } from '../../components/MarkdownContent';
import { ZynkDiffViewer } from '../../components/ZynkMonacoEditor';

function countDiffStats(original: string, modified: string): { added: number; removed: number } {
  const a = original.split(/\r?\n/);
  const b = modified.split(/\r?\n/);
  const countsA = new Map<string, number>();
  for (const l of a) countsA.set(l, (countsA.get(l) ?? 0) + 1);
  let common = 0;
  for (const l of b) {
    const c = countsA.get(l) ?? 0;
    if (c > 0) {
      common++;
      countsA.set(l, c - 1);
    }
  }
  return { added: Math.max(0, b.length - common), removed: Math.max(0, a.length - common) };
}

function flattenWorkspacePaths(entries: WorkspaceTreeEntry[], acc: string[] = []): string[] {
  for (const e of entries) {
    if (e.isDir) flattenWorkspacePaths(e.children, acc);
    else acc.push(e.path);
  }
  return acc;
}

async function fileToAttachment(file: File): Promise<AiImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || 'captura.png',
        mimeType: file.type || 'image/png',
        dataBase64: base64,
        previewUrl: dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(file);
  });
}

function resolvePatchTargetPath(
  hintPath: string | undefined,
  activeFile: string | null,
  workspaceRoot: string | null,
  workspacePaths: string[]
): string | null {
  if (!hintPath) return activeFile;
  const cleanHint = hintPath.replace(/\\/g, '/').replace(/^\.\//, '');
  const matched = workspacePaths.find((p) => {
    const norm = p.replace(/\\/g, '/');
    return norm === cleanHint || norm.endsWith(`/${cleanHint}`);
  });
  if (matched) return matched;
  if (activeFile && activeFile.replace(/\\/g, '/').endsWith(`/${cleanHint}`)) {
    return activeFile;
  }
  if (workspaceRoot && !workspaceRoot.startsWith('virtual://')) {
    const sep = workspaceRoot.includes('\\') ? '\\' : '/';
    return `${workspaceRoot.replace(/[/\\]+$/, '')}${sep}${cleanHint.replace(/\//g, sep)}`;
  }
  return cleanHint;
}

export function AiAgentPanel() {
  const {
    aiConfig,
    aiUsageStats,
    githubPat,
    aiPanelWidth,
    editorRightOpen,
    pureCodeMode,
    workspaceRoot,
    workspaceTree,
    workspaceActiveFile,
    workspaceFileContents,
    consoleEntries,
    workspaceExtensions,
    activeSkillNames,
    lastAiRollback,
    aiRepairRequest,
    pendingAiPatches,
    activeAiPatchIdx,
    aiDiffOpenInEditor,
    setSettingsOpen,
    setAiPanelWidth,
    toggleEditorRightPanel,
    setPureCodeMode,
    saveAiConfig,
    setPendingAiPatches,
    removePendingAiPatch,
    setActiveAiPatchIdx,
    setAiDiffOpenInEditor,
    acceptPendingAiPatches,
    rejectPendingAiPatches,
    rollbackLastAiPatch,
    loadProjectAiChatStore,
    saveProjectAiChatStore,
    recordAiUsage,
    resetAiUsageStats,
    clearAiRepairRequest,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const chatKey = workspaceRoot || 'global';
  const [prompt, setPrompt] = useState('');
  const [chatStore, setChatStore] = useState<ProjectAiChatStore>(() =>
    loadProjectAiChatStore(chatKey)
  );
  const [usagePopoverOpen, setUsagePopoverOpen] = useState(false);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<AiImageAttachment[]>([]);
  const [attachedPaths, setAttachedPaths] = useState<string[]>([]);
  const [attachedErrorSnippet, setAttachedErrorSnippet] = useState<string | null>(null);
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [attachedInlineExtras, setAttachedInlineExtras] = useState<{ name: string; content: string }[]>([]);
  const [diffExpanded, setDiffExpanded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const hydratedChatKeyRef = useRef<string>(chatKey);

  const activeThread =
    chatStore.threads.find((th) => th.id === chatStore.activeThreadId) ?? chatStore.threads[0];
  const messages = activeThread?.messages ?? [];

  useEffect(() => {
    if (hydratedChatKeyRef.current !== chatKey) {
      hydratedChatKeyRef.current = chatKey;
      setChatStore(loadProjectAiChatStore(chatKey));
      setEditingThreadId(null);
      setPendingAiPatches([], false);
      setDiffExpanded(false);
    }
  }, [chatKey, loadProjectAiChatStore, setPendingAiPatches]);

  useEffect(() => {
    if (hydratedChatKeyRef.current === chatKey) {
      saveProjectAiChatStore(chatKey, chatStore);
    }
  }, [chatKey, chatStore, saveProjectAiChatStore]);

  const appendMessageToThread = (
    threadId: string,
    msg: AiChatMessage,
    firstPromptTitle?: string
  ) => {
    setChatStore((prev) => ({
      ...prev,
      threads: prev.threads.map((th) => {
        if (th.id !== threadId) return th;
        const nextTitle =
          firstPromptTitle && th.messages.length === 0
            ? buildThreadTitle(firstPromptTitle, th.title)
            : th.title;
        return {
          ...th,
          title: nextTitle,
          updatedAt: Date.now(),
          messages: [...th.messages, msg],
        };
      }),
    }));
  };

  const handleCreateThread = () => {
    if (busy) return;
    const next = createDefaultChatThread(chatStore.threads.length + 1);
    setChatStore((prev) => ({
      threads: [...prev.threads, next],
      activeThreadId: next.id,
    }));
    setEditingThreadId(null);
    setPendingAiPatches([], false);
    setDiffExpanded(false);
  };

  const handleSelectThread = (id: string) => {
    if (busy || id === chatStore.activeThreadId) return;
    setChatStore((prev) => ({ ...prev, activeThreadId: id }));
    setEditingThreadId(null);
  };

  const handleDeleteThread = (id: string) => {
    if (busy) return;
    setChatStore((prev) => {
      if (prev.threads.length <= 1) {
        const fresh = createDefaultChatThread(1);
        return { threads: [fresh], activeThreadId: fresh.id };
      }
      const idx = prev.threads.findIndex((th) => th.id === id);
      const remaining = prev.threads.filter((th) => th.id !== id);
      const nextActive =
        prev.activeThreadId === id
          ? (remaining[Math.min(idx, remaining.length - 1)]?.id ?? remaining[0].id)
          : prev.activeThreadId;
      return { threads: remaining, activeThreadId: nextActive };
    });
    if (editingThreadId === id) setEditingThreadId(null);
  };

  const handleCommitThreadRename = () => {
    if (!editingThreadId) return;
    const cleanTitle = editingTitle.trim();
    if (cleanTitle) {
      setChatStore((prev) => ({
        ...prev,
        threads: prev.threads.map((th) =>
          th.id === editingThreadId ? { ...th, title: cleanTitle.slice(0, 48) } : th
        ),
      }));
    }
    setEditingThreadId(null);
  };

  const executePrompt = async (customPrompt?: string, customErr?: string) => {
    const q = (customPrompt ?? prompt).trim();
    const errCtx = customErr ?? attachedErrorSnippet ?? undefined;
    if ((!q && images.length === 0 && !errCtx) || busy) return;

    const targetFilePath = workspaceActiveFile;
    const activeName = targetFilePath
      ? targetFilePath.split(/[/\\]/).pop() ?? targetFilePath
      : 'contexto-sin-archivo.txt';
    const code = targetFilePath ? (workspaceFileContents[targetFilePath] ?? '') : '';
    const lastError =
      errCtx ||
      [...consoleEntries]
        .filter((e) => e.level === 'stderr' || e.level === 'fail')
        .slice(-8)
        .map((e) => e.text)
        .join('\n') ||
      '';

    const loadedExtras: { name: string; content: string }[] = [...attachedInlineExtras];
    if (workspaceRoot || attachedPaths.some((p) => p.startsWith('ssh://'))) {
      for (const path of attachedPaths) {
        try {
          const cached = workspaceFileContents[path];
          const text =
            cached ??
            (workspaceRoot && !path.startsWith('ssh://')
              ? await readWorkspaceFile(workspaceRoot, path)
              : '');
          if (text) {
            loadedExtras.push({ name: path.split(/[/\\]/).pop() ?? path, content: text });
          }
        } catch {
          // skip unreadable file
        }
      }
    }

    const targetThreadId = activeThread?.id ?? chatStore.activeThreadId;
    const priorHistory = messages;
    const snapImages = [...images];
    const displayUserPrompt = q || 'Analizar captura / error adjunto';
    appendMessageToThread(
      targetThreadId,
      {
        role: 'user',
        content: displayUserPrompt,
        imagePreviews: snapImages.map((img) => img.previewUrl),
        attachedNames: loadedExtras.map((f) => f.name),
        timestamp: Date.now(),
      },
      displayUserPrompt
    );
    if (!customPrompt) setPrompt('');
    setAttachedErrorSnippet(null);
    setImages([]);
    setAttachedInlineExtras([]);
    setPendingAiPatches([], false);
    setDiffExpanded(false);
    setBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const reply = await runUnifiedAi({
        mode: 'agent',
        config: aiConfig,
        githubPatFallback: githubPat,
        filename: activeName,
        code,
        lastError,
        workspacePaths: flattenWorkspacePaths(workspaceTree),
        attachedFiles: loadedExtras,
        images: snapImages,
        activeSkills: workspaceExtensions?.skills.filter((s) => activeSkillNames.includes(s.name)) ?? [],
        history: priorHistory,
        question: q || 'Analiza este error o captura de pantalla y corrígelo devolviendo el código listo para aplicar.',
        signal: ctrl.signal,
      });

      if (reply.resolvedModel && reply.resolvedModel !== aiConfig.model) {
        void saveAiConfig({ ...aiConfig, model: reply.resolvedModel });
      }
      if (reply.usage) {
        recordAiUsage(reply.usage);
      }
      appendMessageToThread(targetThreadId, reply);
      const rawList =
        reply.proposedPatches && reply.proposedPatches.length > 0
          ? reply.proposedPatches
          : reply.proposedCode
            ? [{ action: 'modify' as const, filePath: undefined, code: reply.proposedCode }]
            : [];
      if (rawList.length > 0) {
        const wsPaths = flattenWorkspacePaths(workspaceTree);
        const resolvedList: PendingAiPatch[] = [];
        for (const item of rawList) {
          const dest = resolvePatchTargetPath(item.filePath, targetFilePath, workspaceRoot, wsPaths);
          if (!dest) continue;
          let orig = workspaceFileContents[dest];
          let existsOnDisk = orig !== undefined;
          if (!existsOnDisk && workspaceRoot && !dest.startsWith('ssh://')) {
            try {
              orig = await readWorkspaceFile(workspaceRoot, dest);
              existsOnDisk = true;
            } catch {
              orig = '';
              existsOnDisk = false;
            }
          }
          orig = orig ?? '';

          if (item.action === 'delete') {
            resolvedList.push({
              action: 'delete',
              filename: dest,
              original: orig,
              modified: '',
            });
            continue;
          }

          if (item.action === 'move' && item.moveToPath) {
            const moveDest = resolvePatchTargetPath(item.moveToPath, null, workspaceRoot, wsPaths);
            if (!moveDest) continue;
            resolvedList.push({
              action: 'move',
              filename: dest,
              moveToFilename: moveDest,
              original: orig,
              modified: orig,
            });
            continue;
          }

          let nextCode = item.code ?? '';
          let warning: string | undefined;
          if (item.hunks && item.hunks.length > 0) {
            const applied = applySearchReplaceHunks(orig, item.hunks);
            nextCode = applied.result;
            if (!applied.ok) {
              warning = `${applied.failedSearches.length} bloque(s) no coincidieron exactamente`;
            }
          }

          const finalAction = !existsOnDisk || item.action === 'create' ? 'create' : 'modify';
          resolvedList.push({
            action: finalAction,
            filename: dest,
            original: orig,
            modified: nextCode,
            warning,
          });
        }
        if (resolvedList.length > 0) {
          setPendingAiPatches(resolvedList, true);
          setDiffExpanded(false);
        }
      }
    } catch (err) {
      appendMessageToThread(targetThreadId, {
        role: 'assistant',
        content: err instanceof Error ? err.message : String(err),
        timestamp: Date.now(),
      });
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!aiRepairRequest) return;
    const reqPrompt = aiRepairRequest.prompt;
    const reqErr = aiRepairRequest.errorSnippet;
    clearAiRepairRequest();
    const hasConfiguredAi = aiConfig.provider !== 'none' && (aiConfig.provider === 'ollama' || Boolean(aiConfig.apiKey) || (aiConfig.provider === 'github_models' && Boolean(githubPat)));
    if (hasConfiguredAi) {
      void executePrompt(reqPrompt, reqErr);
    } else {
      setPrompt(reqPrompt);
      setAttachedErrorSnippet(reqErr ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiRepairRequest]);

  if (pureCodeMode || !editorRightOpen) return null;

  const activeSkills =
    workspaceExtensions?.skills.filter((s) => activeSkillNames.includes(s.name)) ?? [];
  const allProjectFiles = flattenWorkspacePaths(workspaceTree);

  const startResize = (startEvt: React.MouseEvent) => {
    startEvt.preventDefault();
    const startX = startEvt.clientX;
    const initialW = aiPanelWidth;

    const onMove = (moveEvt: MouseEvent) => {
      setAiPanelWidth(initialW + (startX - moveEvt.clientX));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const addImageFiles = async (fileList: FileList | File[]) => {
    const items = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (items.length === 0) return;
    const converted = await Promise.all(items.slice(0, 4).map(fileToAttachment));
    setImages((prev) => [...prev, ...converted].slice(0, 5));
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData.items)) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void addImageFiles(files);
      pushToast('info', 'Captura añadida al prompt');
    }
  };

  const handleDrop = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    const zynkRaw = e.dataTransfer.getData('application/x-zynk-entry');
    if (zynkRaw) {
      try {
        const entry = JSON.parse(zynkRaw) as { path: string; name: string; isDir: boolean };
        if (entry.isDir) {
          const prefixSlash = `${entry.path.replace(/\\/g, '/')}/`;
          const inside = allProjectFiles
            .filter((p) => p.replace(/\\/g, '/').startsWith(prefixSlash))
            .slice(0, 5);
          if (inside.length > 0) {
            setAttachedPaths((prev) => Array.from(new Set([...prev, ...inside])).slice(0, 8));
            pushToast('info', `${inside.length} archivo(s) de "${entry.name}" adjuntados a la IA`);
          } else {
            pushToast('info', `La carpeta "${entry.name}" no tiene archivos legibles`);
          }
        } else {
          setAttachedPaths((prev) => Array.from(new Set([...prev, entry.path])).slice(0, 8));
          pushToast('info', `Archivo adjuntado a la IA: ${entry.name}`);
        }
        return;
      } catch {
        // ignore invalid payload
      }
    }

    if (e.dataTransfer.files?.length > 0) {
      const filesArr = Array.from(e.dataTransfer.files);
      const imgFiles = filesArr.filter((f) => f.type.startsWith('image/'));
      const textFiles = filesArr.filter((f) => !f.type.startsWith('image/') && f.size < 350_000);
      if (imgFiles.length > 0) {
        await addImageFiles(imgFiles);
        pushToast('info', `${imgFiles.length} imagen(es) añadida(s) al prompt`);
      }
      if (textFiles.length > 0) {
        const readTexts = await Promise.all(
          textFiles.slice(0, 4).map(async (f) => ({ name: f.name, content: await f.text() }))
        );
        setAttachedInlineExtras((prev) => [...prev, ...readTexts].slice(0, 6));
        pushToast('info', `${readTexts.length} archivo(s) externo(s) adjuntado(s)`);
      }
    }
  };

  const handleImageInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      void addImageFiles(e.target.files);
    }
    e.target.value = '';
  };

  const toggleAttachFile = (path: string) => {
    setAttachedPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path].slice(0, 8)
    );
  };

  const handleSend = () => executePrompt();

  return (
    <aside
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDragOver(false);
        }
      }}
      onDrop={(e) => void handleDrop(e)}
      className={`relative flex shrink-0 flex-col border-l transition ${
        isDragOver ? 'ring-2 ring-inset ring-indigo-500/70' : ''
      }`}
      style={{
        width: `${aiPanelWidth}px`,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {isDragOver && (
        <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-lg border-2 border-dashed border-indigo-400/70 bg-indigo-500/10 text-xs font-medium text-indigo-200 backdrop-blur-[1px]">
          Soltar archivo o captura para adjuntar a la IA
        </div>
      )}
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
        <div className="flex items-center gap-1.5">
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
            type="button"
            onClick={() => setUsagePopoverOpen((v) => !v)}
            className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] transition ${
              usagePopoverOpen
                ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
            title="Ver uso de tokens, peticiones y límites del proveedor IA"
          >
            <Activity className="h-2.5 w-2.5 text-emerald-400" />
            <span>{formatTokensShort(aiUsageStats.todayTokens)} tok</span>
          </button>
          <button
            onClick={() => setSettingsOpen(true, 'ai')}
            className="text-[10.5px] text-indigo-400 hover:underline"
            title="Configurar proveedor o modelo de IA"
          >
            {aiConfig.provider === 'none' ? 'Conectar IA' : aiConfig.provider}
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

      {/* Multi-chat thread tabs bar */}
      <div
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-2 py-1.5"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'rgba(255,255,255,0.01)' }}
      >
        {chatStore.threads.map((th) => {
          const isActive = th.id === activeThread?.id;
          const isEditing = editingThreadId === th.id;
          return (
            <div
              key={th.id}
              onClick={() => handleSelectThread(th.id)}
              onDoubleClick={() => {
                setEditingThreadId(th.id);
                setEditingTitle(th.title);
              }}
              className={`group flex max-w-[140px] shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition ${
                isActive
                  ? 'border-indigo-500/45 bg-indigo-500/15 text-[var(--text-primary)]'
                  : 'border-transparent bg-white/[0.03] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
              title={`${th.title} (${th.messages.length} msgs) · Doble clic para renombrar`}
            >
              {isEditing ? (
                <input
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onBlur={handleCommitThreadRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitThreadRename();
                    if (e.key === 'Escape') setEditingThreadId(null);
                  }}
                  autoFocus
                  className="w-24 bg-transparent text-[11px] text-[var(--text-primary)] outline-none"
                />
              ) : (
                <span className="truncate">{th.title}</span>
              )}
              {(chatStore.threads.length > 1 || th.messages.length > 0) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteThread(th.id);
                  }}
                  className="ml-0.5 rounded opacity-60 hover:text-red-400 hover:opacity-100"
                  title={chatStore.threads.length > 1 ? 'Cerrar este chat' : 'Vaciar conversación'}
                >
                  {chatStore.threads.length > 1 ? (
                    <X className="h-2.5 w-2.5" />
                  ) : (
                    <Trash2 className="h-2.5 w-2.5" />
                  )}
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleCreateThread}
          disabled={busy}
          className="ml-auto flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)] transition hover:border-indigo-500/40 hover:text-indigo-300 disabled:opacity-40"
          title="Nuevo chat independiente en este proyecto"
        >
          <MessageSquarePlus className="h-3 w-3" />
          <span>Nuevo</span>
        </button>
      </div>

      {/* Collapsible AI Usage Stats Panel */}
      {usagePopoverOpen && (
        <div
          className="space-y-1.5 border-b px-3 py-2 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text-primary)]">
              Uso de IA · {aiUsageStats.lastProvider || aiConfig.provider}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetAiUsageStats}
                className="text-[10px] text-[var(--text-muted)] hover:text-red-400"
              >
                Reiniciar
              </button>
              <button
                type="button"
                onClick={() => setUsagePopoverOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
            <div className="rounded border border-[var(--border-hairline)] px-2 py-1">
              <div className="text-[9.5px] text-[var(--text-muted)]">HOY</div>
              <div className="text-[var(--text-primary)]">
                {aiUsageStats.todayRequests} petic. · {formatTokensShort(aiUsageStats.todayTokens)} tok
              </div>
            </div>
            <div className="rounded border border-[var(--border-hairline)] px-2 py-1">
              <div className="text-[9.5px] text-[var(--text-muted)]">ACUMULADO</div>
              <div className="text-[var(--text-primary)]">
                {aiUsageStats.totalRequests} petic. · {formatTokensShort(aiUsageStats.totalTokens)} tok
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            <span>
              In: {formatTokensShort(aiUsageStats.totalPromptTokens)} · Out:{' '}
              {formatTokensShort(aiUsageStats.totalCompletionTokens)}
              {aiUsageStats.lastDurationMs
                ? ` · Última: ${(aiUsageStats.lastDurationMs / 1000).toFixed(1)}s`
                : ''}
            </span>
            {aiUsageStats.lastModel && (
              <span className="max-w-[160px] truncate font-mono text-indigo-300">
                {aiUsageStats.lastModel}
              </span>
            )}
          </div>
          {(aiUsageStats.rateLimitRemainingRequests || aiUsageStats.rateLimitRemainingTokens) && (
            <div className="rounded bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300">
              Cuota restante proveedor: {aiUsageStats.rateLimitRemainingRequests ?? '—'} petic. ·{' '}
              {aiUsageStats.rateLimitRemainingTokens ?? '—'} tok
            </div>
          )}
        </div>
      )}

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

      {/* Chat Log (selectable-text allowed here!) */}
      <div className="selectable-text flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="space-y-3 text-xs leading-relaxed text-[var(--text-muted)]">
            <p>
              Pídele al Agente que explique código, arregle bugs o refactorice archivos con Diff directo.
            </p>
            <p className="text-[11px]">
              Puedes pegar capturas de pantalla con <kbd className="font-mono text-[10px]">Ctrl+V</kbd>, arrastrar imágenes o adjuntar archivos.
            </p>
            {aiConfig.provider === 'none' && (
              <div
                className="space-y-2 rounded-lg border p-2.5 text-[11px]"
                style={{
                  backgroundColor: 'rgba(99, 102, 241, 0.08)',
                  borderColor: 'rgba(99, 102, 241, 0.3)',
                }}
              >
                <div className="font-semibold text-indigo-300">{t.aiFreeTitle}</div>
                <p className="text-[var(--text-secondary)]">
                  Conecta gratis en 30s <strong>Groq</strong>, <strong>Google Gemini</strong>, <strong>GitHub Models</strong> u <strong>Ollama local</strong>.
                </p>
                <button
                  onClick={() => setSettingsOpen(true, 'ai')}
                  className="w-full rounded bg-indigo-600 py-1.5 font-medium text-white transition hover:bg-indigo-500"
                >
                  Configurar IA gratis ahora
                </button>
              </div>
            )}
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`space-y-1.5 rounded-lg px-3 py-2 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'whitespace-pre-wrap bg-indigo-500/15 text-[var(--text-primary)]'
                  : 'border border-[var(--border-hairline)] bg-white/[0.015] text-[var(--text-secondary)]'
              }`}
            >
              {m.attachedNames && m.attachedNames.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {m.attachedNames.map((n) => (
                    <span key={n} className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px]">
                      @{n}
                    </span>
                  ))}
                </div>
              )}
              {m.imagePreviews && m.imagePreviews.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {m.imagePreviews.map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt="Captura"
                      className="max-h-24 rounded border border-white/15 object-cover"
                    />
                  ))}
                </div>
              )}
              {m.role === 'user' ? (
                <div>{m.content}</div>
              ) : (
                <>
                  <MarkdownContent
                    content={m.content}
                    canProposeChange={Boolean(workspaceActiveFile)}
                    onProposeCode={(nextCode) => {
                      if (!workspaceActiveFile) return;
                      setPendingAiPatches(
                        [
                          {
                            action: 'modify',
                            filename: workspaceActiveFile,
                            original: workspaceFileContents[workspaceActiveFile] ?? '',
                            modified: nextCode,
                          },
                        ],
                        true
                      );
                      setDiffExpanded(false);
                    }}
                  />
                  {(m.usage || m.resolvedModel || m.truncated) && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-1 font-mono text-[9.5px] text-[var(--text-muted)]">
                      {(m.usage?.model || m.resolvedModel) && (
                        <span className="max-w-[150px] truncate text-indigo-300/80">
                          {m.usage?.model || m.resolvedModel}
                        </span>
                      )}
                      {m.usage && (
                        <span>
                          {formatTokensShort(m.usage.totalTokens)} tok ·{' '}
                          {(m.usage.durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                      {m.truncated && (
                        <span className="rounded bg-amber-500/15 px-1 text-amber-300">
                          cortado
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </div>

      {/* File Context Selector Popover */}
      {filePickerOpen && (
        <div
          className="max-h-44 overflow-y-auto border-t p-2 text-xs"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-1 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
            <span>Adjuntar archivos del proyecto ({attachedPaths.length}/6)</span>
            <button onClick={() => setFilePickerOpen(false)}>Cerrar</button>
          </div>
          {allProjectFiles.slice(0, 40).map((fp) => {
            const selected = attachedPaths.includes(fp);
            const rel = workspaceRoot && !workspaceRoot.startsWith('virtual://')
              ? fp.replace(workspaceRoot, '').replace(/^[/\\]/, '')
              : fp;
            return (
              <button
                key={fp}
                onClick={() => toggleAttachFile(fp)}
                className={`flex w-full items-center justify-between rounded px-2 py-1 text-left font-mono text-[11px] ${
                  selected ? 'bg-indigo-500/20 text-indigo-300' : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                }`}
              >
                <span className="truncate">{rel}</span>
                {selected && <Check className="h-3 w-3 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Composer with Docked Pending Changes + Attachments & Screenshots */}
      <div className="space-y-2 border-t p-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        {pendingAiPatches.length > 0 && (() => {
          const safeIdx = Math.min(activeAiPatchIdx, pendingAiPatches.length - 1);
          const activePatch = pendingAiPatches[safeIdx];
          const totals = pendingAiPatches.reduce(
            (acc, p) => {
              const s = countDiffStats(p.original, p.modified);
              return { added: acc.added + s.added, removed: acc.removed + s.removed };
            },
            { added: 0, removed: 0 }
          );
          const activeName = activePatch.filename.split(/[/\\]/).pop() ?? activePatch.filename;
          const activeDestName = activePatch.moveToFilename
            ? activePatch.moveToFilename.split(/[/\\]/).pop() ?? activePatch.moveToFilename
            : '';
          const actionBadge =
            activePatch.action === 'create'
              ? { label: 'Nuevo', cls: 'bg-emerald-500/20 text-emerald-300' }
              : activePatch.action === 'delete'
                ? { label: 'Eliminar', cls: 'bg-red-500/20 text-red-300' }
                : activePatch.action === 'move'
                  ? { label: 'Mover', cls: 'bg-amber-500/20 text-amber-300' }
                  : null;
          return (
            <div
              className="overflow-hidden rounded-lg border shadow-md"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'rgba(99, 102, 241, 0.35)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  <span className="truncate font-mono font-medium text-[var(--text-primary)]">
                    {pendingAiPatches.length > 1
                      ? `${pendingAiPatches.length} cambios`
                      : activePatch.action === 'move'
                        ? `${activeName} → ${activeDestName}`
                        : activeName}
                  </span>
                  {pendingAiPatches.length === 1 && actionBadge && (
                    <span className={`rounded px-1 font-mono text-[9.5px] ${actionBadge.cls}`}>
                      {actionBadge.label}
                    </span>
                  )}
                  <span className="rounded bg-emerald-500/15 px-1 font-mono text-[10px] text-emerald-300">
                    +{totals.added}
                  </span>
                  <span className="rounded bg-red-500/15 px-1 font-mono text-[10px] text-red-300">
                    -{totals.removed}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDiffExpanded((v) => !v)}
                    className={`flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10.5px] transition ${
                      diffExpanded
                        ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title="Ver comparación compacta aquí"
                  >
                    {diffExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
                    Diff
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiDiffOpenInEditor(!aiDiffOpenInEditor)}
                    className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] transition ${
                      aiDiffOpenInEditor
                        ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title="Abrir o cerrar este Diff en el editor central"
                  >
                    <Maximize2 className="h-2.5 w-2.5" />
                    Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      rejectPendingAiPatches();
                      setDiffExpanded(false);
                    }}
                    className="flex items-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10.5px] font-medium text-red-300 transition hover:bg-red-500/20"
                  >
                    <X className="h-3 w-3" />
                    Rechazar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await acceptPendingAiPatches();
                      setDiffExpanded(false);
                    }}
                    className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-0.5 text-[10.5px] font-medium text-white transition hover:bg-emerald-500"
                  >
                    <Check className="h-3 w-3" />
                    {pendingAiPatches.length > 1 ? 'Aceptar todo' : 'Aceptar'}
                  </button>
                </div>
              </div>
              {activePatch.warning && (
                <div className="border-t border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-300">
                  Aviso: {activePatch.warning}. Revisa el Diff antes de aceptar.
                </div>
              )}

              {pendingAiPatches.length > 1 && (
                <div
                  className="flex flex-wrap gap-1 border-t px-2 py-1.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  {pendingAiPatches.map((item, idx) => {
                    const name = item.filename.split(/[/\\]/).pop() ?? item.filename;
                    const st = countDiffStats(item.original, item.modified);
                    const isSel = idx === safeIdx;
                    return (
                      <div
                        key={`${item.filename}-${idx}`}
                        onClick={() => {
                          setActiveAiPatchIdx(idx);
                          if (!aiDiffOpenInEditor) setDiffExpanded(true);
                        }}
                        className={`flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          isSel
                            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className="max-w-[120px] truncate">{name}</span>
                        <span className="text-emerald-400">+{st.added}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removePendingAiPatch(idx);
                          }}
                          className="ml-0.5 rounded hover:text-red-400"
                          title="Descartar solo este archivo"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {diffExpanded && (
                <div className="h-56 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <ZynkDiffViewer
                    compact
                    filename={activePatch.filename}
                    original={activePatch.original}
                    modified={activePatch.modified}
                  />
                </div>
              )}
            </div>
          );
        })()}

        {!busy && !prompt.trim() && workspaceActiveFile && (
          <div className="flex flex-wrap gap-1">
            {[
              { label: 'Explicar', text: 'Explica qué hace este archivo paso a paso.' },
              { label: 'Corregir', text: 'Busca errores de lógica o tipos en este archivo, corrígelos y devuelve la versión lista para aplicar.' },
              { label: 'Refactor', text: 'Mejora la claridad y estructura de este archivo sin cambiar su comportamiento.' },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setPrompt(chip.text)}
                className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] text-[var(--text-muted)] transition hover:border-indigo-500/40 hover:text-indigo-300"
              >
                /{chip.label.toLowerCase()}
              </button>
            ))}
          </div>
        )}
        {(images.length > 0 || attachedPaths.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {attachedPaths.map((p) => (
              <span
                key={p}
                className="flex items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300"
              >
                {p.split(/[/\\]/).pop()}
                <button onClick={() => toggleAttachFile(p)}>
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
            {images.map((img) => (
              <div key={img.id} className="relative">
                <img
                  src={img.previewUrl}
                  alt={img.name}
                  className="h-10 w-10 rounded border border-white/15 object-cover"
                />
                <button
                  onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                  className="absolute -right-1 -top-1 rounded-full bg-black/80 p-0.5 text-white"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {attachedErrorSnippet && (
          <div className="mb-2 flex items-start justify-between gap-2 rounded-md border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-red-300">Error adjunto</div>
              <div className="line-clamp-2 font-mono text-[10px] opacity-85">
                {attachedErrorSnippet}
              </div>
            </div>
            <button
              onClick={() => setAttachedErrorSnippet(null)}
              className="rounded p-0.5 text-red-300 hover:bg-red-500/20"
              title="Quitar error adjunto"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <div
          className="flex items-end gap-1 rounded-md border px-2 py-1.5"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <label
            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Adjuntar captura o imagen"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageInput}
              className="hidden"
            />
          </label>

          {workspaceRoot && (
            <button
              onClick={() => setFilePickerOpen((v) => !v)}
              className={`rounded p-1 hover:text-[var(--text-primary)] ${
                filePickerOpen || attachedPaths.length > 0 ? 'text-indigo-400' : 'text-[var(--text-muted)]'
              }`}
              title="Adjuntar archivos del proyecto"
            >
              <Paperclip className="h-3.5 w-3.5" />
            </button>
          )}

          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onPaste={(e) => handlePaste(e as unknown as ClipboardEvent<HTMLInputElement>)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Pregunta, pega captura (Ctrl+V) o describe qué reparar..."
            className="max-h-28 min-w-0 flex-1 resize-none bg-transparent text-xs leading-relaxed outline-none placeholder:text-[var(--text-muted)]"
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
