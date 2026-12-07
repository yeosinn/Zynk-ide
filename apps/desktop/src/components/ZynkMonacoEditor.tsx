import { useEffect, useRef } from 'react';
import Editor, { DiffEditor, type OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { initMonacoEnvironment, languageFromFilename, monacoModelPath } from '../core/monacoSetup';
import type { YjsCollabSession } from '../core/apiClient';
import { useZynkStore } from '../core/store';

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
  yjsSession?: YjsCollabSession | null;
}

export function ZynkMonacoEditor({
  filename,
  workspaceRoot = null,
  value,
  readOnly = false,
  onChange,
  yjsSession,
}: ZynkMonacoEditorProps) {
  const themeId = useZynkStore((s) => s.themeId);
  const pendingRevealLocation = useZynkStore((s) => s.pendingRevealLocation);
  const clearPendingRevealLocation = useZynkStore((s) => s.clearPendingRevealLocation);
  const setCursorPosition = useZynkStore((s) => s.setCursorPosition);
  const setDiagnostics = useZynkStore((s) => s.setDiagnostics);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    activeEditorHandle = editor;

    editor.onDidFocusEditorText(() => {
      activeEditorHandle = editor;
    });

    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition(e.position.lineNumber, e.position.column);
    });

    const markerDisposable = monacoInstance.editor.onDidChangeMarkers((uris: monaco.Uri[]) => {
      const model = editor.getModel();
      if (!model) return;
      if (uris.some((u: monaco.Uri) => u.toString() === model.uri.toString())) {
        const markers = monacoInstance.editor.getModelMarkers({ resource: model.uri });
        const errors = markers.filter(
          (m: monaco.editor.IMarker) => m.severity === monacoInstance.MarkerSeverity.Error
        ).length;
        const warnings = markers.filter(
          (m: monaco.editor.IMarker) => m.severity === monacoInstance.MarkerSeverity.Warning
        ).length;
        setDiagnostics(errors, warnings);
      }
    });

    editor.onDidDispose(() => {
      markerDisposable.dispose();
      if (activeEditorHandle === editor) activeEditorHandle = null;
    });
  };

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
    <div className="h-full w-full" style={{ backgroundColor: 'var(--bg-canvas)' }}>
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
          fontSize: 13.5,
          lineHeight: 22,
          fontFamily: '"JetBrains Mono", "Cascadia Code", "Fira Code", ui-monospace, monospace',
          fontLigatures: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
          padding: { top: 14, bottom: 14 },
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          renderLineHighlight: 'line',
          quickSuggestions: { other: true, comments: false, strings: true },
          parameterHints: { enabled: true },
          suggestOnTriggerCharacters: true,
          bracketPairColorization: { enabled: true },
          inlineSuggest: { enabled: true },
        }}
      />
    </div>
  );
}

export function ZynkDiffViewer({
  filename,
  original,
  modified,
}: {
  filename: string;
  original: string;
  modified: string;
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
          renderSideBySide: false,
          minimap: { enabled: false },
          fontSize: 12,
          automaticLayout: true,
          scrollBeyondLastLine: false,
        }}
      />
    </div>
  );
}
