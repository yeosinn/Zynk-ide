import { useState, type ChangeEvent } from 'react';
import type { McpToolInfo } from '@zynkide/shared';
import {
  Blocks,
  Check,
  FileCode2,
  Palette,
  Play,
  Plug,
  ShieldCheck,
  Upload,
  Wrench,
} from 'lucide-react';
import { mcpCallTool, mcpListTools } from '../../core/bridge';
import { useZynkStore } from '../../core/store';

export function ExtensionsView() {
  const {
    themes,
    themeId,
    workspaceRoot,
    workspaceExtensions,
    activeSkillNames,
    mcpServers,
    loadedSnippetsCount,
    setThemeById,
    importVsCodeTheme,
    toggleSkillActive,
    pushToast,
  } = useZynkStore();

  const [tab, setTab] = useState<'themes' | 'skills' | 'mcp'>('themes');
  const [rawThemeJson, setRawThemeJson] = useState('');

  // Live MCP Inspector state
  const [selectedServer, setSelectedServer] = useState<string | null>(null);
  const [mcpTools, setMcpTools] = useState<McpToolInfo[]>([]);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [selectedToolName, setSelectedToolName] = useState<string>('');
  const [toolArgsJson, setToolArgsJson] = useState('{}');
  const [toolOutput, setToolOutput] = useState<string | null>(null);

  const handleUploadThemeFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importVsCodeTheme(text);
    } catch {
      pushToast('error', 'No se pudo leer el archivo .json');
    }
    e.target.value = '';
  };

  const handleInspectServer = async (serverName: string) => {
    if (!workspaceRoot) return;
    setMcpBusy(true);
    setSelectedServer(serverName);
    setMcpTools([]);
    setToolOutput(null);
    try {
      const tools = await mcpListTools(workspaceRoot, serverName);
      setMcpTools(tools);
      setSelectedToolName(tools[0]?.name ?? '');
      pushToast('success', `${tools.length} herramienta(s) MCP detectadas en ${serverName}`);
    } catch (err) {
      pushToast('error', String(err));
    } finally {
      setMcpBusy(false);
    }
  };

  const handleInvokeTool = async () => {
    if (!workspaceRoot || !selectedServer || !selectedToolName) return;
    setMcpBusy(true);
    setToolOutput(null);
    try {
      const out = await mcpCallTool(workspaceRoot, selectedServer, selectedToolName, toolArgsJson);
      setToolOutput(out);
    } catch (err) {
      setToolOutput(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setMcpBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div
          className="flex flex-col justify-between gap-4 border-b pb-5 sm:flex-row sm:items-center"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h1 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Blocks className="h-4 w-4 text-indigo-400" />
              Temas, Skills, Snippets & MCP
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Temas VS Code JSON, `.code-snippets`, Skills estilo Antigravity (`SKILL.md` / `AGENTS.md`) e inspector real de herramientas MCP (`stdio`).
            </p>
          </div>

          <div
            className="flex gap-1 rounded-md border p-0.5 text-xs"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              onClick={() => setTab('themes')}
              className={`rounded px-3 py-1 transition ${
                tab === 'themes' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Temas ({themes.length})
            </button>
            <button
              onClick={() => setTab('skills')}
              className={`rounded px-3 py-1 transition ${
                tab === 'skills' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Skills ({workspaceExtensions?.skills.length ?? 0})
            </button>
            <button
              onClick={() => setTab('mcp')}
              className={`rounded px-3 py-1 transition ${
                tab === 'mcp' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              MCP ({mcpServers.length}) & Compat
            </button>
          </div>
        </div>

        {tab === 'themes' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {themes.map((t) => {
                const active = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    onClick={() => setThemeById(t.id)}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition ${
                      active ? 'border-indigo-500 ring-1 ring-indigo-500/40' : ''
                    }`}
                    style={{
                      backgroundColor: t.vars.surface,
                      borderColor: active ? t.vars.accent : 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="flex items-center gap-2 text-xs font-semibold"
                        style={{ color: t.vars.textPrimary }}
                      >
                        <Palette className="h-3.5 w-3.5" style={{ color: t.vars.accent }} />
                        {t.name}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>

                    <div className="mt-3 flex gap-1.5">
                      {[
                        t.vars.canvas,
                        t.vars.elevated,
                        t.vars.accent,
                        `#${t.monacoTokens.string}`,
                        `#${t.monacoTokens.number}`,
                      ].map((hex, i) => (
                        <span
                          key={i}
                          className="h-3 w-6 rounded-sm border border-white/10"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              className="space-y-3 rounded-lg border p-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <Upload className="h-3.5 w-3.5 text-indigo-400" />
                  Importar Tema JSON de VS Code
                </span>
                <label className="cursor-pointer rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                  Subir archivo .json
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleUploadThemeFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                rows={4}
                value={rawThemeJson}
                onChange={(e) => setRawThemeJson(e.target.value)}
                placeholder='Pega aquí el JSON de un tema de VS Code ({ "name": "...", "type": "dark", "colors": { "editor.background": "#..." } })'
                className="w-full rounded border p-2.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
              <button
                onClick={() => {
                  importVsCodeTheme(rawThemeJson);
                  setRawThemeJson('');
                }}
                disabled={!rawThemeJson.trim()}
                className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                Importar y aplicar tema
              </button>
            </div>
          </div>
        )}

        {tab === 'skills' && (
          <div className="space-y-4">
            {!workspaceRoot ? (
              <p className="text-xs text-[var(--text-muted)]">
                Abre una carpeta o el proyecto demo en el IDE para detectar `.agents/skills/*/SKILL.md`, `.zynk/skills/*/SKILL.md`, `AGENTS.md` y `.vscode/*.code-snippets`.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                  <span
                    className="rounded border px-2.5 py-1 font-mono text-[11px]"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    Snippets VS Code activos en Monaco: <strong className="text-[var(--text-primary)]">{loadedSnippetsCount}</strong>
                  </span>
                </div>

                {workspaceExtensions?.rulesFiles && workspaceExtensions.rulesFiles.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Reglas detectadas
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {workspaceExtensions.rulesFiles.map((rf) => (
                        <span
                          key={rf}
                          className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-2.5 py-1 font-mono text-xs"
                        >
                          <FileCode2 className="h-3.5 w-3.5 text-indigo-400" />
                          {rf}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Skills compatibles con Antigravity ({workspaceExtensions?.skills.length ?? 0})
                  </span>
                  {!workspaceExtensions || workspaceExtensions.skills.length === 0 ? (
                    <div
                      className="rounded-lg border p-4 text-xs text-[var(--text-secondary)]"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      No se encontraron archivos <code>SKILL.md</code> en este proyecto. Crea{' '}
                      <code>.zynk/skills/mi-skill/SKILL.md</code> o{' '}
                      <code>.agents/skills/mi-skill/SKILL.md</code> y actualiza el explorador.
                    </div>
                  ) : (
                    workspaceExtensions.skills.map((skill) => {
                      const active = activeSkillNames.includes(skill.name);
                      return (
                        <div
                          key={skill.path}
                          className="flex items-start justify-between gap-4 rounded-lg border p-3.5"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                              <span>{skill.name}</span>
                              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-400">
                                {skill.source}
                              </span>
                            </div>
                            <pre className="max-h-24 overflow-hidden whitespace-pre-wrap font-mono text-[11px] text-[var(--text-secondary)]">
                              {skill.preview}
                            </pre>
                          </div>
                          <button
                            onClick={() => toggleSkillActive(skill.name)}
                            className={`shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                              active
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {active ? 'Activa' : 'Activar'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'mcp' && (
          <div className="space-y-4 text-xs">
            <div
              className="space-y-3 rounded-lg border p-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <Plug className="h-4 w-4 text-indigo-400" />
                  Servidores MCP configurados (`.zynk/mcp.json` / `.mcp.json`)
                </span>
              </div>

              {mcpServers.length === 0 ? (
                <p className="text-[var(--text-secondary)]">
                  Abre un proyecto con <code>.zynk/mcp.json</code> o <code>.mcp.json</code> para listar herramientas MCP por <code>stdio</code> en tiempo real.
                </p>
              ) : (
                <div className="space-y-2">
                  {mcpServers.map((srv) => (
                    <div
                      key={srv.name}
                      className="flex items-center justify-between gap-3 rounded border p-3"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-[var(--text-primary)]">{srv.name}</div>
                        <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          {srv.command} {srv.args.join(' ')}
                        </div>
                      </div>
                      <button
                        onClick={() => void handleInspectServer(srv.name)}
                        disabled={mcpBusy}
                        className="flex shrink-0 items-center gap-1.5 rounded bg-indigo-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                      >
                        <Wrench className="h-3 w-3" />
                        Listar Tools
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selectedServer && mcpTools.length > 0 && (
                <div
                  className="space-y-3 border-t pt-3"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Herramientas de {selectedServer} ({mcpTools.length})
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {mcpTools.map((tool) => (
                      <button
                        key={tool.name}
                        onClick={() => setSelectedToolName(tool.name)}
                        className={`rounded border px-2.5 py-1 font-mono text-[11px] transition ${
                          selectedToolName === tool.name
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-300'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {tool.name}
                      </button>
                    ))}
                  </div>

                  {selectedToolName && (
                    <div className="space-y-2">
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {mcpTools.find((t) => t.name === selectedToolName)?.description || 'Sin descripción'}
                      </div>
                      <textarea
                        rows={3}
                        value={toolArgsJson}
                        onChange={(e) => setToolArgsJson(e.target.value)}
                        placeholder='Argumentos JSON, ej: { "path": "." }'
                        className="w-full rounded border p-2 font-mono text-[11px] outline-none"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                      <button
                        onClick={() => void handleInvokeTool()}
                        disabled={mcpBusy}
                        className="flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        <Play className="h-3 w-3" />
                        Ejecutar `{selectedToolName}`
                      </button>
                    </div>
                  )}

                  {toolOutput && (
                    <pre
                      className="max-h-56 overflow-auto rounded border p-3 font-mono text-[11px] text-[var(--text-primary)]"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      {toolOutput}
                    </pre>
                  )}
                </div>
              )}
            </div>

            <div
              className="space-y-2 rounded-lg border p-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Matriz honesta de compatibilidad
              </div>
              <ul className="list-disc space-y-1 pl-5 text-[var(--text-secondary)]">
                <li>
                  <strong>Soportado hoy:</strong> Temas JSON de VS Code, Snippets <code>.code-snippets</code>, IntelliSense multi-archivo TS/JS de Monaco, Terminal PTY real (<code>portable-pty</code> + <code>xterm.js</code>), Antigravity <code>SKILL.md</code> / <code>AGENTS.md</code> y cliente MCP <code>stdio</code> JSON-RPC 2.0 en Desktop.
                </li>
                <li>
                  <strong>Hoja de ruta v1.1+:</strong> Clientes LSP genéricos para Python (<code>pyright</code>), Rust (<code>rust-analyzer</code>) y Go (<code>gopls</code>).
                </li>
                <li>
                  <strong>Limitación transparente:</strong> Las extensiones binarias <code>.vsix</code> que dependen de la API propietaria <code>vscode.*</code> no son nativas sin embeber un Extension Host completo.
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
