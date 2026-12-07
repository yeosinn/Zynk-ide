import { useEffect, useRef, useState } from 'react';
import Editor, { DiffEditor, type OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import {
  BookOpen,
  Clipboard,
  Copy,
  Edit3,
  FileSearch,
  Scissors,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react';
import { initMonacoEnvironment, languageFromFilename, monacoModelPath } from '../core/monacoSetup';
import type { WorkspaceProblemItem } from '@zynkide/shared';
import type { YjsCollabSession } from '../core/apiClient';
import { useT } from '../core/i18n';
import { useZynkStore } from '../core/store';
import { ContextMenu, type ContextMenuItem, type ContextMenuState } from './ContextMenu';

initMonacoEnvironment();

let activeEditorHandle: monaco.editor.IStandaloneCodeEditor | null = null;

export function getActiveMonacoSelection(): string {
  const ed = activeEditorHandle;
  if (!ed) return '';
  const sel = ed.getSelection();
  const model = ed.getModel();
  if (!sel || !model) return '';
  return model.getValueInRange(sel);
}

export function replaceActiveMonacoSelection(text: string): boolean {
  const ed = activeEditorHandle;
  if (!ed) return false;
  const sel = ed.getSelection();
  if (!sel) return false;
  ed.executeEdits('zynk-ext', [{ range: sel, text, forceMoveMarkers: true }]);
  return true;
}

export function insertAtActiveMonacoCursor(text: string): boolean {
  const ed = activeEditorHandle;
  if (!ed) return false;
  const pos = ed.getPosition();
  if (!pos) return false;
  ed.executeEdits('zynk-ext', [
    {
      range: {
        startLineNumber: pos.lineNumber,
        startColumn: pos.column,
        endLineNumber: pos.lineNumber,
        endColumn: pos.column,
      },
      text,
      forceMoveMarkers: true,
    },
  ]);
  return true;
}

interface ZynkMonacoEditorProps {
  filename: string;
  workspaceRoot?: string | null;
  value: string;
  readOnly?: boolean;
  onChange?: (val: string) => void;
  onFocusPane?: () => void;
  yjsSession?: YjsCollabSession | null;
}

export function ZynkMonacoEditor({
  filename,
  workspaceRoot = null,
  value,
  readOnly = false,
  onChange,
  onFocusPane,
  yjsSession,
}: ZynkMonacoEditorProps) {
  const themeId = useZynkStore((s) => s.themeId);
  const ideSettings = useZynkStore((s) => s.ideSettings);
  const extensionCommands = useZynkStore((s) => s.extensionCommands);
  const extensionEditorActions = useZynkStore((s) => s.extensionEditorActions);
  const pendingRevealLocation = useZynkStore((s) => s.pendingRevealLocation);
  const clearPendingRevealLocation = useZynkStore((s) => s.clearPendingRevealLocation);
  const setCursorPosition = useZynkStore((s) => s.setCursorPosition);
  const setWorkspaceProblems = useZynkStore((s) => s.setWorkspaceProblems);
  const saveFileByPath = useZynkStore((s) => s.saveFileByPath);
  const t = useT();
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const actionDisposablesRef = useRef<monaco.IDisposable[]>([]);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    activeEditorHandle = editor;

    editor.onDidFocusEditorText(() => {
      activeEditorHandle = editor;
      onFocusPane?.();
    });

    editor.onDidBlurEditorText(() => {
      const cfg = useZynkStore.getState().ideSettings;
      if (!readOnly && (cfg.autoSave === 'onFocusChange' || cfg.autoSave === 'onWindowChange')) {
        void useZynkStore.getState().saveFileByPath(filename, true);
      }
    });

    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS, () => {
      if (readOnly) return;
      const cfg = useZynkStore.getState().ideSettings;
      if (cfg.formatOnSave) {
        void editor.getAction('editor.action.formatDocument')?.run()?.finally(() => {
          void saveFileByPath(filename, false);
        });
      } else {
        void saveFileByPath(filename, false);
      }
    });

    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition(e.position.lineNumber, e.position.column);
    });

    const ctxSub = editor.onContextMenu((e) => {
      e.event.preventDefault();
      e.event.stopPropagation();
      const labels = tRef.current;
      const storeState = useZynkStore.getState();
      const sel = editor.getSelection();
      const model = editor.getModel();
      const selectedText = sel && model ? model.getValueInRange(sel) : '';

      const items: ContextMenuItem[] = [
        {
          id: 'ed-def',
          label: labels.ctxGoDef,
          hint: 'F12',
          icon: BookOpen,
          onClick: () => void editor.getAction('editor.action.revealDefinition')?.run(),
        },
        {
          id: 'ed-refs',
          label: labels.ctxRefs,
          hint: 'Shift+F12',
          icon: FileSearch,
          onClick: () => void editor.getAction('editor.action.goToReferences')?.run(),
        },
        {
          id: 'ed-rename',
          label: labels.ctxRename,
          hint: 'F2',
          icon: Edit3,
          onClick: () => void editor.getAction('editor.action.rename')?.run(),
        },
        ...(!readOnly
          ? [
              {
                id: 'ed-format',
                label: labels.ctxFormat,
                hint: 'Shift+Alt+F',
                icon: Wand2,
                onClick: () => void editor.getAction('editor.action.formatDocument')?.run(),
              },
            ]
          : []),
        ...(!readOnly
          ? [
              {
                id: 'ed-cut',
                label: labels.ctxCut,
                hint: 'Ctrl+X',
                icon: Scissors,
                onClick: () => {
                  if (selectedText && sel) {
                    void navigator.clipboard?.writeText(selectedText);
                    editor.executeEdits('zynk-cut', [{ range: sel, text: '', forceMoveMarkers: true }]);
                  }
                },
              },
            ]
          : []),
        {
          id: 'ed-copy',
          label: labels.ctxCopy,
          hint: 'Ctrl+C',
          icon: Copy,
          onClick: () => {
            if (selectedText) void navigator.clipboard?.writeText(selectedText);
          },
        },
        ...(!readOnly
          ? [
              {
                id: 'ed-paste',
                label: labels.ctxPaste,
                hint: 'Ctrl+V',
                icon: Clipboard,
                onClick: () => {
                  void navigator.clipboard?.readText().then((clip) => {
                    const targetSel = editor.getSelection();
                    if (clip && targetSel) {
                      editor.executeEdits('zynk-paste', [
                        { range: targetSel, text: clip, forceMoveMarkers: true },
                      ]);
                    }
                  });
                },
              },
            ]
          : []),
        {
          id: 'ed-ai',
          label: labels.ctxAskAi,
          icon: Sparkles,
          onClick: () => {
            const snippet = selectedText.trim();
            storeState.triggerAiErrorRepair(
              snippet
                ? `Analiza o mejora este fragmento seleccionado:\n${snippet}`
                : undefined
            );
          },
        },
        ...storeState.extensionEditorActions.slice(0, 6).map((act, idx) => ({
          id: `ed-ext-${act.commandId}-${idx}`,
          label: act.title,
          icon: Sparkles,
          onClick: () => {
            const cmd = storeState.extensionCommands.find((c) => c.id === act.commandId);
            if (cmd) void cmd.run();
          },
        })),
        {
          id: 'ed-palette',
          label: labels.ctxPalette,
          hint: 'Ctrl+K',
          icon: Terminal,
          onClick: () => storeState.setCommandPaletteOpen(true),
        },
      ];

      setCtxMenu({ x: e.event.posx, y: e.event.posy, items });
    });

    const markerDisposable = monacoInstance.editor.onDidChangeMarkers(() => {
      const allMarkers = monacoInstance.editor.getModelMarkers({});
      const root = useZynkStore.getState().workspaceRoot;
      const problems: WorkspaceProblemItem[] = [];
      for (const m of allMarkers) {
        if (
          m.severity !== monacoInstance.MarkerSeverity.Error &&
          m.severity !== monacoInstance.MarkerSeverity.Warning
        ) {
          continue;
        }
        const uriStr = m.resource.toString();
        if (uriStr.includes('zynk-') || uriStr.includes('/node_modules/')) continue;

        let rel = uriStr.replace(/^file:\/\/\/(?:workspace|mission)\//, '');
        if (rel === uriStr) rel = m.resource.path.replace(/^\/+/, '');
        let filePath = rel;
        if (root && !root.startsWith('virtual://')) {
          const sep = root.includes('\\') ? '\\' : '/';
          filePath = `${root.replace(/[/\\]+$/, '')}${sep}${rel.replace(/\//g, sep)}`;
        }
        const rawCode =
          typeof m.code === 'object' && m.code !== null
            ? String((m.code as { value?: string | number }).value ?? '')
            : m.code !== undefined
              ? String(m.code)
              : undefined;
        problems.push({
          id: `${uriStr}:${m.startLineNumber}:${m.startColumn}:${m.message}`,
          filePath,
          fileName: rel.split('/').pop() ?? rel,
          severity: m.severity === monacoInstance.MarkerSeverity.Error ? 'error' : 'warning',
          message: m.message,
          code: rawCode,
          line: m.startLineNumber,
          column: m.startColumn,
        });
      }
      setWorkspaceProblems(problems);
    });

    editor.onDidDispose(() => {
      ctxSub.dispose();
      markerDisposable.dispose();
      for (const d of actionDisposablesRef.current) d.dispose();
      actionDisposablesRef.current = [];
      if (activeEditorHandle === editor) activeEditorHandle = null;
    });
  };

  // Inject extension right-click menu actions dynamically inside Monaco context menu
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    for (const d of actionDisposablesRef.current) d.dispose();
    actionDisposablesRef.current = extensionEditorActions.map((act, idx) =>
      editor.addAction({
        id: `zynk.ctx.${act.commandId}.${idx}`,
        label: `Zynk: ${act.title}`,
        contextMenuGroupId: 'navigation',
        contextMenuOrder: 1.5 + idx * 0.01,
        run: () => {
          const found = extensionCommands.find((c) => c.id === act.commandId);
          if (found) void found.run();
        },
      })
    );
  }, [extensionEditorActions, extensionCommands]);

  // Jump to exact line/column when user clicks a search match
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !pendingRevealLocation) return;
    if (pendingRevealLocation.filePath === filename) {
      const { line, column } = pendingRevealLocation;
      editor.revealLineInCenter(line);
      editor.setPosition({ lineNumber: line, column });
      editor.focus();
      clearPendingRevealLocation();
    }
  }, [pendingRevealLocation, filename, clearPendingRevealLocation]);

  // Optional Yjs real-time collaboration binding over Monaco ITextModel
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !yjsSession || readOnly) return;
    const model = editor.getModel();
    if (!model) return;

    let applyingRemote = false;
    const ytext = yjsSession.ytext;

    if (ytext.length > 0 && model.getValue() !== ytext.toString()) {
      applyingRemote = true;
      model.setValue(ytext.toString());
      applyingRemote = false;
    }

    const yObserver = () => {
      const remoteText = ytext.toString();
      if (model.getValue() !== remoteText) {
        applyingRemote = true;
        const pos = editor.getPosition();
        model.setValue(remoteText);
        if (pos) editor.setPosition(pos);
        applyingRemote = false;
      }
    };

    const modelSub = model.onDidChangeContent(() => {
      if (applyingRemote) return;
      const localText = model.getValue();
      if (localText !== ytext.toString()) {
        yjsSession.doc.transact(() => {
          ytext.delete(0, ytext.length);
          ytext.insert(0, localText);
        }, 'local-monaco');
      }
    });

    ytext.observe(yObserver);
    return () => {
      ytext.unobserve(yObserver);
      modelSub.dispose();
    };
  }, [yjsSession, readOnly]);

  const lang = languageFromFilename(filename);
  const modelPath = monacoModelPath(workspaceRoot, filename);

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="h-full w-full"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <Editor
        path={modelPath}
        language={lang}
        value={value}
        theme={themeId}
        onMount={handleMount}
        onChange={(val) => onChange?.(val ?? '')}
        loading={
          <div
            className="flex h-full items-center justify-center font-mono text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
          >
            Cargando Monaco IntelliSense...
          </div>
        }
        options={{
          readOnly,
          contextmenu: false,
          fixedOverflowWidgets: true,
          fontSize: ideSettings.fontSize,
          lineHeight: Math.round(ideSettings.fontSize * 1.62),
          fontFamily: ideSettings.fontFamily,
          fontLigatures: true,
          minimap: { enabled: ideSettings.minimap },
          lineNumbers: ideSettings.lineNumbers,
          wordWrap: ideSettings.wordWrap,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: ideSettings.tabSize,
          padding: { top: 14, bottom: 14 },
          smoothScrolling: ideSettings.smoothScrolling,
          cursorBlinking: ideSettings.cursorBlinking,
          renderLineHighlight: 'line',
          quickSuggestions: { other: true, comments: false, strings: true },
          parameterHints: { enabled: true },
          suggestOnTriggerCharacters: true,
          bracketPairColorization: { enabled: ideSettings.bracketPairColorization },
          inlineSuggest: { enabled: true },
        }}
      />
      <ContextMenu menu={ctxMenu} onClose={() => setCtxMenu(null)} />
    </div>
  );
}

export function ZynkDiffViewer({
  filename,
  original,
  modified,
  compact = false,
  sideBySide = false,
}: {
  filename: string;
  original: string;
  modified: string;
  compact?: boolean;
  sideBySide?: boolean;
}) {
  const themeId = useZynkStore((s) => s.themeId);
  return (
    <div className="h-full w-full" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <DiffEditor
        original={original}
        modified={modified}
        language={languageFromFilename(filename)}
        theme={themeId}
        options={{
          readOnly: true,
          fixedOverflowWidgets: true,
          contextmenu: false,
          renderSideBySide: compact ? false : sideBySide,
          minimap: { enabled: false },
          diffAlgorithm: 'advanced',
          fontSize: compact ? 11.5 : 13,
          lineHeight: compact ? 18 : 21,
          automaticLayout: true,
          scrollBeyondLastLine: false,
          stickyScroll: { enabled: false },
          wordWrap: compact ? 'on' : 'off',
          glyphMargin: !compact,
          folding: !compact,
          lineDecorationsWidth: compact ? 4 : 10,
          lineNumbersMinChars: compact ? 3 : 4,
          renderOverviewRuler: !compact,
          ignoreTrimWhitespace: false,
        }}
      />
    </div>
  );
}
