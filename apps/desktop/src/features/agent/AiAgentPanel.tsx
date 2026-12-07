import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent } from 'react';
import type { AiImageAttachment, WorkspaceTreeEntry } from '@zynkide/shared';
import { Check, EyeOff, ImagePlus, Paperclip, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react';
import { runUnifiedAi, type AiChatMessage } from '../../core/aiEngine';
import { readWorkspaceFile } from '../../core/bridge';
import { useT } from '../../core/i18n';
import { useZynkStore } from '../../core/store';
import { ZynkDiffViewer } from '../../components/ZynkMonacoEditor';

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

export function AiAgentPanel() {
  const {
    aiConfig,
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
    setSettingsOpen,
    setAiPanelWidth,
    toggleEditorRightPanel,
    setPureCodeMode,
    applyAiPatchToWorkspace,
    rollbackLastAiPatch,
    clearAiRepairRequest,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<AiImageAttachment[]>([]);
  const [attachedPaths, setAttachedPaths] = useState<string[]>([]);
  const [filePickerOpen, setFilePickerOpen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [attachedInlineExtras, setAttachedInlineExtras] = useState<{ name: string; content: string }[]>([]);
  const [pendingPatch, setPendingPatch] = useState<{
    filename: string;
    original: string;
    modified: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!aiRepairRequest) return;
    setPrompt(aiRepairRequest.prompt);
    clearAiRepairRequest();
    pushToast('info', `${t.doctorFixAi}: listo para enviar en el panel IA`);
  }, [aiRepairRequest, clearAiRepairRequest, pushToast, t.doctorFixAi]);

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

  const handleSend = async () => {
    const q = prompt.trim();
    if ((!q && images.length === 0) || busy) return;

    const activeName = workspaceActiveFile
      ? workspaceActiveFile.split(/[/\\]/).pop() ?? workspaceActiveFile
      : 'contexto-sin-archivo.txt';
    const code = workspaceActiveFile ? (workspaceFileContents[workspaceActiveFile] ?? '') : '';
    const lastError =
      [...consoleEntries]
        .reverse()
        .find((e) => e.level === 'stderr' || e.level === 'fail')?.text ?? '';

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

    const snapImages = [...images];
    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        content: q || '(Captura de pantalla enviada)',
        imagePreviews: snapImages.map((img) => img.previewUrl),
        attachedNames: loadedExtras.map((f) => f.name),
      },
    ]);
    setPrompt('');
    setImages([]);
    setAttachedInlineExtras([]);
    setBusy(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const reply = await runUnifiedAi({
        mode: 'agent',
        config: aiConfig,
        filename: activeName,
        code,
        lastError,
        workspacePaths: allProjectFiles,
        attachedFiles: loadedExtras,
        images: snapImages,
        activeSkills,
        question: q || 'Analiza esta captura de pantalla y dime qué error o mejora ves.',
        signal: ctrl.signal,
      });

      setMessages((prev) => [...prev, reply]);
      if (reply.proposedCode && workspaceActiveFile) {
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

      {/* Chat Log (selectable-text allowed here!) */}
      <div className="selectable-text flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
            <p>
              Pídele al Agente que explique código, arregle bugs o refactorice archivos.
            </p>
            <p className="text-[11px]">
              Puedes pegar capturas de pantalla directo con <kbd className="font-mono text-[10px]">Ctrl+V</kbd>, arrastrar imágenes o adjuntar más archivos del proyecto.
            </p>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={`space-y-1.5 whitespace-pre-wrap rounded-md px-2.5 py-2 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-indigo-500/15 text-[var(--text-primary)]'
                  : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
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
              <div>{m.content}</div>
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

      {/* Composer with Attachments & Screenshots */}
      <div className="space-y-2 border-t p-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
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

        <div
          className="flex items-center gap-1 rounded-md border px-2 py-1.5"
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

          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSend();
            }}
            placeholder="Pregunta, @archivo o pega captura (Ctrl+V)..."
            className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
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
