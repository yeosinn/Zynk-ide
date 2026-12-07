import { useState } from 'react';
import { Blocks, Check, FileCode2, Palette, Plug, ShieldCheck, Upload } from 'lucide-react';
import { useZynkStore } from '../../core/store';

export function ExtensionsView() {
  const {
    themes,
    themeId,
    workspaceRoot,
    workspaceExtensions,
    activeSkillNames,
    setThemeById,
    importVsCodeTheme,
    toggleSkillActive,
  } = useZynkStore();

  const [tab, setTab] = useState<'themes' | 'skills' | 'mcp'>('themes');
  const [rawThemeJson, setRawThemeJson] = useState('');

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
              Temas, Skills y Compatibilidad
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Personaliza el IDE con temas propios o de VS Code, activa Skills estilo Antigravity (`SKILL.md`) e inspecciona servidores MCP.
            </p>
          </div>

          <div className="flex gap-1 rounded-md border p-0.5 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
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
              MCP & VS Code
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
                      <span className="flex items-center gap-2 text-xs font-semibold" style={{ color: t.vars.textPrimary }}>
                        <Palette className="h-3.5 w-3.5" style={{ color: t.vars.accent }} />
                        {t.name}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>

                    <div className="mt-3 flex gap-1.5">
                      {[t.vars.canvas, t.vars.elevated, t.vars.accent, `#${t.monacoTokens.string}`, `#${t.monacoTokens.number}`].map(
                        (hex, i) => (
                          <span
                            key={i}
                            className="h-3 w-6 rounded-sm border border-white/10"
                            style={{ backgroundColor: hex }}
                          />
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              className="space-y-2.5 rounded-lg border p-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <Upload className="h-3.5 w-3.5 text-indigo-400" />
                Importar Tema JSON de VS Code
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
                Abre una carpeta local para detectar automáticamente `.agents/skills/*/SKILL.md`, `.zynk/skills/*/SKILL.md` y `AGENTS.md`.
              </p>
            ) : (
              <>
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
                  {(!workspaceExtensions || workspaceExtensions.skills.length === 0) ? (
                    <div
                      className="rounded-lg border p-4 text-xs text-[var(--text-secondary)]"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      No se encontraron archivos <code>SKILL.md</code> en este proyecto. Crea{' '}
                      <code>.zynk/skills/mi-skill/SKILL.md</code> o <code>.agents/skills/mi-skill/SKILL.md</code> y actualiza el árbol.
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
              className="space-y-2 rounded-lg border p-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <Plug className="h-4 w-4 text-indigo-400" />
                Configuración MCP detectada (`.zynk/mcp.json`)
              </div>
              {workspaceExtensions?.mcpConfigRaw ? (
                <pre
                  className="max-h-56 overflow-auto rounded border p-3 font-mono text-[11px] text-[var(--text-secondary)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  {workspaceExtensions.mcpConfigRaw}
                </pre>
              ) : (
                <p className="text-[var(--text-secondary)]">
                  Abre un proyecto con `.zynk/mcp.json` o `mcp_config.json` para inspeccionar sus servidores MCP configurados.
                </p>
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
                <li><strong>Compatible hoy:</strong> Temas JSON de VS Code, IntelliSense TS/JS nativo de Monaco, Antigravity `SKILL.md` y reglas `AGENTS.md`.</li>
                <li><strong>Planificado en Mes 3-4 (Super Mega Plan):</strong> Host MCP `stdio` completo en Rust y servidores LSP (`pyright`, `rust-analyzer`, `gopls`).</li>
                <li><strong>Limitación técnica transparente:</strong> Las extensiones `.vsix` binarias que llaman a la API propietaria `vscode.*` no son compatibles sin un Extension Host completo.</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
