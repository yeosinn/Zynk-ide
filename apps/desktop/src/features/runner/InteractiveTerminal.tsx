import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import {
  isTauriEnvironment,
  listWorkspaceTree,
  ptyKill,
  ptyResize,
  ptySpawn,
  ptyWrite,
  readWorkspaceFile,
  runWorkspaceFile,
} from '../../core/bridge';
import { useZynkStore } from '../../core/store';
import type { ZynkThemeDefinition } from '../../core/themes';
import type { SshProfile, WorkspaceTreeEntry } from '@zynkide/shared';

function buildXtermTheme(theme: ZynkThemeDefinition) {
  return {
    background: theme.vars.canvas,
    foreground: theme.vars.textPrimary,
    cursor: theme.vars.accent,
    cursorAccent: theme.vars.canvas,
    selectionBackground: theme.monacoTokens.selection,
    black: theme.isDark ? '#18181b' : '#374151',
    red: '#f87171',
    green: '#34d399',
    yellow: '#fbbf24',
    blue: '#60a5fa',
    magenta: '#c084fc',
    cyan: '#22d3ee',
    white: theme.vars.textPrimary,
    brightBlack: theme.vars.textMuted,
    brightWhite: theme.isDark ? '#ffffff' : '#111827',
  };
}

function flattenTree(entries: WorkspaceTreeEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    if (e.isDir) {
      out.push(`${e.path}/`);
      out.push(...flattenTree(e.children));
    } else {
      out.push(e.path);
    }
  }
  return out;
}

export function InteractiveTerminal({
  sessionId = 'main',
  restartToken,
  sshProfile = null,
  visible = true,
}: {
  sessionId?: string;
  restartToken: number;
  sshProfile?: SshProfile | null;
  visible?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const workspaceRoot = useZynkStore((s) => s.workspaceRoot);
  const themeId = useZynkStore((s) => s.themeId);
  const themes = useZynkStore((s) => s.themes);
  const ideSettings = useZynkStore((s) => s.ideSettings);
  const workspaceRootRef = useRef<string | null>(workspaceRoot);
  workspaceRootRef.current = workspaceRoot;
  const sshProfileRef = useRef<SshProfile | null>(sshProfile);
  sshProfileRef.current = sshProfile;

  // Keep terminal palette and typography synced with active Zynk theme & settings
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    const active = themes.find((t) => t.id === themeId) ?? themes[0];
    if (active) {
      term.options.theme = buildXtermTheme(active);
    }
    term.options.fontSize = ideSettings.terminalFontSize;
    term.options.cursorStyle = ideSettings.terminalCursorStyle;
  }, [themeId, themes, ideSettings.terminalFontSize, ideSettings.terminalCursorStyle]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const currentTheme = themes.find((t) => t.id === themeId) ?? themes[0];
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: ideSettings.terminalCursorStyle,
      fontSize: ideSettings.terminalFontSize,
      lineHeight: 1.35,
      fontFamily: '"JetBrains Mono", "Cascadia Code", "Fira Code", ui-monospace, monospace',
      theme: currentTheme ? buildXtermTheme(currentTheme) : undefined,
      convertEol: !isTauriEnvironment(),
    });
    const fitAddon = new FitAddon();
    fitRef.current = fitAddon;
    term.loadAddon(fitAddon);
    term.open(el);
    termRef.current = term;

    const fitSafely = () => {
      try {
        if (el.clientWidth > 40 && el.clientHeight > 40) {
          fitAddon.fit();
        }
      } catch {
        // ignore layout transition resize errors
      }
    };

    fitSafely();

    let disposed = false;
    let unlistenOut: (() => void) | undefined;
    let unlistenExit: (() => void) | undefined;
    let webLineBuffer = '';

    const writePrompt = () => {
      const rootLabel = workspaceRootRef.current?.split(/[/\\]/).pop() || 'zynk';
      term.write(`\r\n\x1b[36m${rootLabel}\x1b[0m \x1b[32m$\x1b[0m `);
    };

    const runWebShellCommand = async (rawLine: string) => {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        writePrompt();
        return;
      }
      const [cmd, ...rest] = trimmed.split(/\s+/);
      const arg = rest.join(' ');
      const root = workspaceRootRef.current;

      if (cmd === 'help') {
        term.writeln('\r\nComandos disponibles en Web Shell:');
        term.writeln('  help           Muestra esta ayuda');
        term.writeln('  ls             Lista los archivos del workspace');
        term.writeln('  cat <ruta>     Muestra el contenido de un archivo');
        term.writeln('  node <ruta>    Ejecuta un archivo JS/TS en el preview');
        term.writeln('  pwd            Muestra la raíz activa');
        term.writeln('  clear          Limpia la pantalla');
        writePrompt();
        return;
      }

      if (cmd === 'clear') {
        term.clear();
        writePrompt();
        return;
      }

      if (cmd === 'pwd') {
        term.writeln(`\r\n${root ?? 'Sin workspace abierto'}`);
        writePrompt();
        return;
      }

      if (!root) {
        term.writeln('\r\n\x1b[33mAbre un workspace o Proyecto Demo primero.\x1b[0m');
        writePrompt();
        return;
      }

      try {
        if (cmd === 'ls') {
          const tree = await listWorkspaceTree(root);
          const items = flattenTree(tree);
          term.writeln('');
          for (const item of items) term.writeln(`  ${item}`);
        } else if (cmd === 'cat') {
          if (!arg) {
            term.writeln('\r\nUso: cat <archivo>');
          } else {
            const content = await readWorkspaceFile(root, arg);
            term.writeln('');
            term.writeln(content.replace(/\n/g, '\r\n'));
          }
        } else if (cmd === 'node' || cmd === 'run') {
          if (!arg) {
            term.writeln('\r\nUso: node <archivo>');
          } else {
            const res = await runWorkspaceFile(
              root,
              arg,
              useZynkStore.getState().workspaceFileContents
            );
            term.writeln('');
            if (res.stdout) term.writeln(res.stdout.replace(/\n/g, '\r\n'));
            if (res.stderr) term.writeln(`\x1b[31m${res.stderr.replace(/\n/g, '\r\n')}\x1b[0m`);
          }
        } else {
          term.writeln(
            `\r\n\x1b[33mComando '${cmd}' requiere el runtime nativo Tauri Desktop. En Web usa 'help', 'ls', 'cat', 'node'.\x1b[0m`
          );
        }
      } catch (err) {
        term.writeln(`\r\n\x1b[31m${err instanceof Error ? err.message : String(err)}\x1b[0m`);
      }

      writePrompt();
    };

    const dataDisposable = term.onData((data) => {
      if (isTauriEnvironment()) {
        void ptyWrite(sessionId, data);
        return;
      }

      // Minimal line editor for browser preview shell
      for (const ch of data) {
        if (ch === '\r') {
          const toRun = webLineBuffer;
          webLineBuffer = '';
          void runWebShellCommand(toRun);
        } else if (ch === '\u007f' || ch === '\b') {
          if (webLineBuffer.length > 0) {
            webLineBuffer = webLineBuffer.slice(0, -1);
            term.write('\b \b');
          }
        } else if (ch === '\u0003') {
          webLineBuffer = '';
          term.write('^C');
          writePrompt();
        } else if (ch >= ' ') {
          webLineBuffer += ch;
          term.write(ch);
        }
      }
    });

    if (isTauriEnvironment()) {
      void (async () => {
        const { listen } = await import('@tauri-apps/api/event');
        if (disposed) return;

        unlistenOut = await listen<{ sessionId: string; data: string }>('pty-output', (ev) => {
          if (ev.payload.sessionId === sessionId) {
            term.write(ev.payload.data);
          }
        });

        unlistenExit = await listen<{ sessionId: string }>('pty-exit', (ev) => {
          if (ev.payload.sessionId === sessionId) {
            term.writeln('\r\n\x1b[90m[Shell finalizada · pulsa Reiniciar Shell para abrir otra]\x1b[0m');
          }
        });

        try {
          fitSafely();
          const cleanRoot =
            workspaceRootRef.current && !workspaceRootRef.current.startsWith('virtual://')
              ? workspaceRootRef.current
              : null;
          await ptySpawn(
            sessionId,
            cleanRoot,
            term.cols || 96,
            term.rows || 20,
            ideSettings.terminalShell,
            sshProfileRef.current
          );
        } catch (err) {
          term.writeln(`\x1b[31mNo se pudo iniciar PTY nativo: ${String(err)}\x1b[0m`);
        }
      })();
    } else {
      term.writeln('\x1b[90mZynkIDE Web Interactive Shell (escribe "help" para ver comandos)\x1b[0m');
      writePrompt();
    }

    const observer = new ResizeObserver(() => {
      fitSafely();
      if (isTauriEnvironment() && term.cols > 0 && term.rows > 0) {
        void ptyResize(sessionId, term.cols, term.rows);
      }
    });
    observer.observe(el);

    return () => {
      disposed = true;
      observer.disconnect();
      dataDisposable.dispose();
      if (unlistenOut) unlistenOut();
      if (unlistenExit) unlistenExit();
      if (isTauriEnvironment()) {
        void ptyKill(sessionId);
      }
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, [sessionId, restartToken, workspaceRoot, sshProfile?.id, ideSettings.terminalShell]);

  useEffect(() => {
    if (!visible) return;
    const term = termRef.current;
    const fitAddon = fitRef.current;
    const el = containerRef.current;
    if (!term || !fitAddon || !el) return;
    const timer = window.setTimeout(() => {
      try {
        if (el.clientWidth > 40 && el.clientHeight > 40) {
          fitAddon.fit();
          if (isTauriEnvironment() && term.cols > 0 && term.rows > 0) {
            void ptyResize(sessionId, term.cols, term.rows);
          }
        }
      } catch {
        // ignore fit timing race
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [visible, sessionId]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden px-2 py-1"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    />
  );
}
