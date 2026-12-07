import { useState, type ChangeEvent, type DragEvent } from 'react';
import type { McpToolInfo } from '@zynkide/shared';
import {
  Blocks,
  Check,
  CloudUpload,
  Cpu,
  Download,
  FileCode2,
  FolderOpen,
  FolderPlus,
  Palette,
  Play,
  Plug,
  Power,
  RefreshCw,
  Search,
  Shapes,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { mcpCallTool, mcpListTools } from '../../core/bridge';
import { useT } from '../../core/i18n';
import { useZynkStore } from '../../core/store';

export function ExtensionsView() {
  const {
    themes,
    themeId,
    iconStyle,
    workspaceRoot,
    workspaceExtensions,
    globalAntigravitySkills,
    activeSkillNames,
    mcpServers,
    loadedSnippetsCount,
    installedExtensions,
    disabledExtensionIds,
    extensionCommands,
    extensionLogs,
    marketplaceExtensions,
    busyExtensionSlugs,
    lspServers,
    toolchains,
    currentUser,
    setThemeById,
    setIconStyle,
    importVsCodeTheme,
    toggleSkillActive,
    reloadExtensions,
    refreshMarketplace,
    installMarketplaceExt,
    uninstallInstalledExt,
    toggleExtensionEnabled,
    createAndOpenExtension,
    publishInstalledExt,
    removeMarketplaceExt,
    installVsixFile,
    openLocalFolder,
    probeLspServers,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const [tab, setTab] = useState<'marketplace' | 'installed' | 'studio'>('marketplace');
  const [marketQuery, setMarketQuery] = useState('');
  const [marketCat, setMarketCat] = useState('all');
  const [rawThemeJson, setRawThemeJson] = useState('');

  // Live MCP Inspector state
  const [selectedServer, setSelectedServer] = useState<string | null>(null);
  const [mcpTools, setMcpTools] = useState<McpToolInfo[]>([]);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [selectedToolName, setSelectedToolName] = useState('');
  const [toolArgsJson, setToolArgsJson] = useState('{}');
  const [toolOutput, setToolOutput] = useState<string | null>(null);

  // Extension Studio scaffold state
  const [extName, setExtName] = useState('Mi Primera Extensión');
  const [extId, setExtId] = useState('comunidad.mi-plugin');
  const [extDesc, setExtDesc] = useState('Comando rápido personalizado para ZynkIDE');
  const [extTemplate, setExtTemplate] = useState<
    'plugin-js' | 'skill-mcp' | 'theme-snippets' | 'cmake-cpp' | 'android-gradle'
  >('plugin-js');
  const [creating, setCreating] = useState(false);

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

  const handleUploadVsixFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await installVsixFile(file);
    }
    e.target.value = '';
  };

  const handleDropVsix = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = Array.from(e.dataTransfer.files).find((f) =>
      f.name.toLowerCase().endsWith('.vsix')
    );
    if (file) {
      await installVsixFile(file);
    }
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

  const handleCreateExt = async () => {
    if (!extName.trim() || !extId.trim() || creating) return;
    setCreating(true);
    try {
      await createAndOpenExtension({
        extId: extId.trim(),
        name: extName.trim(),
        description: extDesc.trim() || extName.trim(),
        templateKind: extTemplate,
      });
    } catch (err) {
      pushToast('error', String(err));
    } finally {
      setCreating(false);
    }
  };

  const installedIds = new Set(installedExtensions.map((e) => e.manifest.id));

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
              {t.navExt} · Marketplace & MCP
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Instala extensiones de ZynkIDE o crea las tuyas propias y compártelas. Compatible con Skills de Antigravity, MCP `stdio`, LSP y temas/snippets JSON.
            </p>
          </div>

          <div
            className="flex shrink-0 gap-1 rounded-md border p-0.5 text-xs"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              onClick={() => setTab('marketplace')}
              className={`rounded px-3 py-1 transition ${
                tab === 'marketplace' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Marketplace ({marketplaceExtensions.length})
            </button>
            <button
              onClick={() => setTab('installed')}
              className={`rounded px-3 py-1 transition ${
                tab === 'installed' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Instaladas & Config ({installedExtensions.length})
            </button>
            <button
              onClick={() => setTab('studio')}
              className={`rounded px-3 py-1 transition ${
                tab === 'studio' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Crear Extensión
            </button>
          </div>
        </div>

        {/* TAB 1: MARKETPLACE */}
        {tab === 'marketplace' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex min-w-[220px] flex-1 items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  value={marketQuery}
                  onChange={(e) => {
                    const q = e.target.value;
                    setMarketQuery(q);
                    void refreshMarketplace(q, marketCat);
                  }}
                  placeholder="Buscar extensiones oficiales o de la comunidad..."
                  className="w-full bg-transparent outline-none placeholder:text-[var(--text-muted)]"
                />
              </div>

              <select
                value={marketCat}
                onChange={(e) => {
                  const cat = e.target.value;
                  setMarketCat(cat);
                  void refreshMarketplace(marketQuery, cat);
                }}
                className="rounded-md border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <option value="all">Todas las categorías</option>
                <option value="commands">Plugins & Comandos</option>
                <option value="snippets">Snippets</option>
                <option value="themes">Temas & Iconos</option>
                <option value="skills">Skills IA</option>
              </select>

              <button
                onClick={() => void refreshMarketplace(marketQuery, marketCat)}
                className="rounded-md border border-[var(--border-hairline)] p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Actualizar catálogo"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            {marketplaceExtensions.length === 0 ? (
              <div
                className="rounded-lg border p-6 text-center text-xs text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
              >
                Sin resultados en el Marketplace o sin conexión con el servidor (`apide.zynkapp.es`).
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {marketplaceExtensions.map((item) => {
                  const isInstalled = installedIds.has(item.slug);
                  const isMine = currentUser?.username === item.author_username;
                  return (
                    <div
                      key={item.slug}
                      className="flex flex-col justify-between rounded-lg border p-4"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              {item.name}
                            </div>
                            <div className="font-mono text-[10.5px] text-[var(--text-muted)]">
                              {item.slug} · @{item.author_username} · v{item.version}
                            </div>
                          </div>
                          <span className="rounded bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] text-indigo-300">
                            {item.category}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">{item.description}</p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t pt-3 text-[11px]" style={{ borderColor: 'var(--border-hairline)' }}>
                        <span className="font-mono text-[var(--text-muted)]">
                          {item.downloads} descargas
                        </span>

                        <div className="flex items-center gap-1.5">
                          {isMine && (
                            <button
                              onClick={() => void removeMarketplaceExt(item.slug)}
                              className="rounded p-1 text-[var(--text-muted)] hover:text-red-400"
                              title="Retirar del Marketplace"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isInstalled ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setTab('installed')}
                                className="flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400 hover:bg-emerald-500/20"
                                title="Ver y usar esta extensión en Instaladas"
                              >
                                <Check className="h-3 w-3" />
                                Instalada · Usar
                              </button>
                              <button
                                disabled={busyExtensionSlugs.includes(item.slug)}
                                onClick={() => void uninstallInstalledExt(item.slug)}
                                className="rounded border border-[var(--border-hairline)] p-1 text-[var(--text-muted)] hover:border-red-500/40 hover:text-red-400 disabled:opacity-40"
                                title="Desinstalar extensión"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              disabled={busyExtensionSlugs.includes(item.slug)}
                              onClick={() => void installMarketplaceExt(item.slug)}
                              className="flex items-center gap-1 rounded bg-indigo-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
                            >
                              {busyExtensionSlugs.includes(item.slug) ? (
                                <>
                                  <RefreshCw className="h-3 w-3 animate-spin" />
                                  Instalando...
                                </>
                              ) : (
                                <>
                                  <Download className="h-3 w-3" />
                                  Instalar
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: INSTALLED EXTENSIONS, ANTIGRAVITY SKILLS, THEMES, ICONS, MCP, LSP */}
        {tab === 'installed' && (
          <div className="space-y-6 text-xs">
            {/* Installed Zynk Extensions */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Extensiones Zynk Instaladas ({installedExtensions.length})
                </span>
                <button
                  onClick={() => void reloadExtensions()}
                  className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <RefreshCw className="h-3 w-3" />
                  Hot Reload
                </button>
              </div>

              {installedExtensions.length === 0 ? (
                <div
                  className="rounded-lg border p-4 text-[var(--text-secondary)]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                >
                  No tienes extensiones Zynk instaladas todavía. Instala una desde <strong>Marketplace</strong>, importa un archivo <code>.vsix</code> o crea una en <strong>Crear Extensión</strong>.
                </div>
              ) : (
                <div className="space-y-2">
                  {installedExtensions.map((ext) => {
                    const enabled = !disabledExtensionIds.includes(ext.manifest.id);
                    const extCmds = extensionCommands.filter(
                      (c) => c.extensionId === ext.manifest.id
                    );
                    const extThemes = themes.filter((th) =>
                      th.id.startsWith(`ext-${ext.manifest.id}-`)
                    );
                    const extHasErrors = extensionLogs.some(
                      (l) => l.extId === ext.manifest.id && l.level === 'error'
                    );
                    const isBusy = busyExtensionSlugs.includes(ext.manifest.id);
                    return (
                      <div
                        key={ext.manifest.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                            <span>{ext.manifest.name}</span>
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              v{ext.manifest.version} · {ext.scope}
                            </span>
                            {extHasErrors && (
                              <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-400">
                                Error en consola
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {ext.manifest.description}
                          </div>
                          {enabled && extCmds.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {extCmds.map((cmd) => (
                                <button
                                  key={cmd.id}
                                  onClick={() => void cmd.run()}
                                  className="flex items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10.5px] font-medium text-indigo-300 hover:bg-indigo-500/20"
                                >
                                  <Play className="h-2.5 w-2.5" />
                                  {cmd.title}
                                </button>
                              ))}
                            </div>
                          )}
                          {enabled && extThemes.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {extThemes.map((th) => (
                                <button
                                  key={th.id}
                                  onClick={() => setThemeById(th.id)}
                                  className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium transition ${
                                    themeId === th.id
                                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  <Palette className="h-2.5 w-2.5" />
                                  {themeId === th.id ? `Activo: ${th.name}` : `Aplicar ${th.name}`}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-1">
                            {ext.manifest.permissions.map((perm) => (
                              <span
                                key={perm}
                                className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--text-muted)]"
                              >
                                {perm}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {!ext.installDir.startsWith('web://') && (
                            <button
                              onClick={() => void openLocalFolder(ext.installDir)}
                              className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              title="Abrir código fuente de esta extensión en el IDE"
                            >
                              <FolderOpen className="h-3 w-3" />
                              Editar
                            </button>
                          )}
                          <button
                            onClick={() => void publishInstalledExt(ext)}
                            className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
                            title="Subir / actualizar en Zynk Marketplace"
                          >
                            <CloudUpload className="h-3 w-3" />
                            Publicar
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => void toggleExtensionEnabled(ext.manifest.id)}
                            className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium disabled:opacity-50 ${
                              enabled
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'border border-[var(--border-hairline)] text-[var(--text-muted)]'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            {enabled ? 'Activa' : 'Pausada'}
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => void uninstallInstalledExt(ext.manifest.id)}
                            className="rounded p-1.5 text-[var(--text-muted)] hover:text-red-400 disabled:opacity-40"
                            title="Desinstalar"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* VSIX Drag & Drop Importer + Extension Logs */}
              <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-2">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => void handleDropVsix(e)}
                  className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <Upload className="h-4 w-4 text-indigo-400" />
                  <div className="font-medium text-[var(--text-primary)]">
                    Importar extensión VS Code (.vsix)
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Arrastra un paquete <code>.vsix</code> (temas o snippets) o súbelo manualmente.
                  </p>
                  <label className="cursor-pointer rounded border border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                    Seleccionar .vsix
                    <input
                      type="file"
                      accept=".vsix"
                      onChange={(e) => void handleUploadVsixFile(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div
                  className="flex flex-col rounded-lg border p-3"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <Terminal className="h-3 w-3 text-emerald-400" />
                    Consola de Extensiones ({extensionLogs.length})
                  </div>
                  <div className="selectable-text max-h-28 space-y-1 overflow-y-auto font-mono text-[10.5px]">
                    {extensionLogs.length === 0 ? (
                      <div className="text-[var(--text-muted)]">Sin logs recientes.</div>
                    ) : (
                      extensionLogs.map((log) => (
                        <div
                          key={log.id}
                          className={
                            log.level === 'error'
                              ? 'text-red-400'
                              : log.level === 'warn'
                                ? 'text-amber-400'
                                : 'text-[var(--text-secondary)]'
                          }
                        >
                          [{log.extId}] {log.message}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Icon Packs + Themes */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Iconos por archivo y Temas ({themes.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <Shapes className="h-3.5 w-3.5 text-indigo-400" />
                  <button
                    onClick={() => setIconStyle('colored')}
                    className={`rounded px-2.5 py-1 text-[11px] ${
                      iconStyle === 'colored' ? 'bg-indigo-600 text-white' : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Iconos a color
                  </button>
                  <button
                    onClick={() => setIconStyle('mono')}
                    className={`rounded px-2.5 py-1 text-[11px] ${
                      iconStyle === 'mono' ? 'bg-indigo-600 text-white' : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Monocromo
                  </button>
                </div>
              </div>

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
                        <span className="flex items-center gap-2 font-semibold" style={{ color: t.vars.textPrimary }}>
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
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <Upload className="h-3.5 w-3.5 text-indigo-400" />
                    Importar Tema JSON
                  </span>
                  <label className="cursor-pointer rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                    Subir .json
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => void handleUploadThemeFile(e)}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={rawThemeJson}
                  onChange={(e) => setRawThemeJson(e.target.value)}
                  placeholder='Pega JSON de tema ({ "name": "...", "type": "dark", "colors": { "editor.background": "#..." } })'
                  className="w-full rounded border p-2 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
                <button
                  onClick={() => {
                    importVsCodeTheme(rawThemeJson);
                    setRawThemeJson('');
                  }}
                  disabled={!rawThemeJson.trim()}
                  className="rounded bg-indigo-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  Importar y aplicar
                </button>
              </div>
            </section>

            {/* Antigravity Global + Workspace Skills + Snippets + MCP + LSP */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Skills Antigravity (Proyecto + Globales) · Snippets ({loadedSnippetsCount})
                </span>
              </div>

              {[...(workspaceExtensions?.skills ?? []), ...globalAntigravitySkills].length === 0 ? (
                <div
                  className="rounded-lg border p-4 text-[var(--text-secondary)]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                >
                  No se detectaron Skills aún en el proyecto ni en <code>~/.gemini/antigravity/skills</code>.
                </div>
              ) : (
                <div className="space-y-2">
                  {[...(workspaceExtensions?.skills ?? []), ...globalAntigravitySkills].map((skill) => {
                    const active = activeSkillNames.includes(skill.name);
                    return (
                      <div
                        key={skill.path}
                        className="flex items-start justify-between gap-4 rounded-lg border p-3"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                            <Sparkles className="h-3 w-3 text-indigo-400" />
                            <span>{skill.name}</span>
                            <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                              {skill.source}
                            </span>
                          </div>
                          <div className="line-clamp-2 font-mono text-[10.5px] text-[var(--text-muted)]">
                            {skill.preview}
                          </div>
                        </div>
                        <button
                          onClick={() => toggleSkillActive(skill.name)}
                          className={`shrink-0 rounded px-2.5 py-1 text-[11px] font-medium ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {active ? 'Activa' : 'Activar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* MCP + LSP */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div
                  className="space-y-2.5 rounded-lg border p-4"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <Plug className="h-4 w-4 text-indigo-400" />
                    Servidores MCP ({mcpServers.length})
                  </div>
                  {mcpServers.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      Abre un proyecto con <code>.zynk/mcp.json</code> para listar y probar tools `stdio`.
                    </p>
                  ) : (
                    mcpServers.map((srv) => (
                      <div key={srv.name} className="flex items-center justify-between gap-2 rounded border p-2" style={{ borderColor: 'var(--border-hairline)' }}>
                        <span className="truncate font-mono text-[var(--text-primary)]">{srv.name}</span>
                        <button
                          disabled={mcpBusy}
                          onClick={() => void handleInspectServer(srv.name)}
                          className="flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 text-[10.5px] text-white"
                        >
                          <Wrench className="h-3 w-3" />
                          Tools
                        </button>
                      </div>
                    ))
                  )}

                  {selectedServer && mcpTools.length > 0 && (
                    <div className="space-y-2 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="flex flex-wrap gap-1">
                        {mcpTools.map((t) => (
                          <button
                            key={t.name}
                            onClick={() => setSelectedToolName(t.name)}
                            className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                              selectedToolName === t.name ? 'border-indigo-500 text-indigo-300' : 'border-[var(--border-hairline)]'
                            }`}
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>
                      <input
                        value={toolArgsJson}
                        onChange={(e) => setToolArgsJson(e.target.value)}
                        className="w-full rounded border px-2 py-1 font-mono text-[10.5px] outline-none"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                      <button
                        disabled={mcpBusy || !selectedToolName}
                        onClick={() => void handleInvokeTool()}
                        className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[10.5px] text-white"
                      >
                        <Play className="h-3 w-3" />
                        Ejecutar
                      </button>
                      {toolOutput && (
                        <pre className="max-h-32 overflow-auto rounded border p-2 font-mono text-[10px]" style={{ borderColor: 'var(--border-hairline)' }}>
                          {toolOutput}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                <div
                  className="space-y-2.5 rounded-lg border p-4"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                      <Cpu className="h-4 w-4 text-emerald-400" />
                      Bridge LSP Multi-lenguaje
                    </span>
                    <button
                      onClick={() => void probeLspServers()}
                      className="text-[11px] text-indigo-400 hover:underline"
                    >
                      Re-escanear
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {lspServers.map((lsp) => (
                      <div key={lsp.id} className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-[var(--text-secondary)]">
                          {lsp.language} ({lsp.command})
                        </span>
                        <span className={lsp.available ? 'text-emerald-400' : 'text-[var(--text-muted)]'}>
                          {lsp.available ? 'Detectado' : 'No instalado'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {toolchains.length > 0 && (
                    <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="text-[10.5px] font-semibold text-[var(--text-primary)]">
                        Compiladores y Toolchains del equipo
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                        {toolchains.map((tc) => (
                          <div key={tc.id} className="flex items-center justify-between font-mono text-[10.5px]">
                            <span className="text-[var(--text-secondary)]">{tc.name}</span>
                            <span className={tc.available ? 'text-emerald-400' : 'text-[var(--text-muted)]'}>
                              {tc.available ? 'OK' : 'No'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: EXTENSION STUDIO */}
        {tab === 'studio' && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div
              className="space-y-4 rounded-lg border p-5 text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <FolderPlus className="h-4 w-4 text-indigo-400" />
                Zynk Extension Studio
              </div>

              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)]">Nombre de tu extensión</label>
                <input
                  value={extName}
                  onChange={(e) => setExtName(e.target.value)}
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)]">ID / Slug único</label>
                <input
                  value={extId}
                  onChange={(e) => setExtId(e.target.value)}
                  className="w-full rounded border px-2.5 py-1.5 font-mono outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)]">Descripción</label>
                <input
                  value={extDesc}
                  onChange={(e) => setExtDesc(e.target.value)}
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[var(--text-secondary)]">Plantilla</label>
                <select
                  value={extTemplate}
                  onChange={(e) =>
                    setExtTemplate(
                      e.target.value as 'plugin-js' | 'skill-mcp' | 'theme-snippets' | 'cmake-cpp' | 'android-gradle'
                    )
                  }
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="plugin-js">Plugin JS interactivo (API zynk.* + Ctrl+K)</option>
                  <option value="cmake-cpp">Pack CMake & C/C++ (Configure + Build + CTest)</option>
                  <option value="android-gradle">Pack Android Gradle & ADB (APK Debug + Logcat)</option>
                  <option value="skill-mcp">Skill IA estilo Antigravity (SKILL.md)</option>
                  <option value="theme-snippets">Tema personalizado + Snippets JSON</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={creating || installedIds.has('zynk.cmake-cpp-helper')}
                  onClick={() =>
                    void createAndOpenExtension({
                      extId: 'zynk.cmake-cpp-helper',
                      name: 'CMake & C/C++ Helper',
                      description: 'Comandos 1-clic para cmake configure, build y ctest.',
                      templateKind: 'cmake-cpp',
                    })
                  }
                  className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] text-[var(--text-secondary)] hover:border-indigo-500/50 hover:text-[var(--text-primary)] disabled:opacity-45"
                >
                  {installedIds.has('zynk.cmake-cpp-helper') ? 'CMake Pack activo' : '+ Instalar Pack CMake / C++'}
                </button>
                <button
                  type="button"
                  disabled={creating || installedIds.has('zynk.android-gradle-helper')}
                  onClick={() =>
                    void createAndOpenExtension({
                      extId: 'zynk.android-gradle-helper',
                      name: 'Android Gradle & ADB Helper',
                      description: 'APK Debug, installDebug y comandos ADB / Logcat.',
                      templateKind: 'android-gradle',
                    })
                  }
                  className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] text-[var(--text-secondary)] hover:border-indigo-500/50 hover:text-[var(--text-primary)] disabled:opacity-45"
                >
                  {installedIds.has('zynk.android-gradle-helper')
                    ? 'Android Pack activo'
                    : '+ Instalar Pack Android Gradle/ADB'}
                </button>
              </div>

              <button
                disabled={creating}
                onClick={() => void handleCreateExt()}
                className="w-full rounded-md bg-indigo-600 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                {creating ? 'Generando...' : 'Crear extensión y probarla'}
              </button>
            </div>

            <div
              className="space-y-3 rounded-lg border p-5 text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
                <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <FileCode2 className="h-4 w-4 text-emerald-400" />
                  SDK rápido `zynk.*` v4 para creadores
                </div>
                <p className="text-[var(--text-secondary)]">
                  Usa <code>zynk.commands</code>, <code>zynk.editor</code>, <code>zynk.workspace.readFile/writeFile/findFiles</code>, <code>zynk.diagnostics.set</code>, <code>zynk.toolchains.list</code>, <code>zynk.tasks.run</code> y <code>zynk.statusBar</code>. Nota: los plugins JVM nativos de Android Studio (`.jar`) no son compatibles por usar JVM/IntelliJ, pero con el Pack Android Gradle/ADB puedes compilar y depurar con Gradle y `adb`.
                </p>
                <pre
                  className="selectable-text overflow-x-auto rounded border p-3 font-mono text-[11px] leading-relaxed text-[var(--text-primary)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >{`export function activate(zynk) {
  zynk.commands.register({
    id: 'mi-comando',
    title: 'Limpiar selección o insertar fecha',
    run: () => {
      const sel = zynk.editor.getSelection();
      if (sel) {
        zynk.editor.replaceSelection(sel.trim());
      } else {
        zynk.editor.insertAtCursor(new Date().toISOString());
      }
      zynk.ui.showToast('success', 'Hecho!');
    }
  });
  zynk.statusBar.setBadge({
    label: 'MiPlugin',
    commandId: 'mi-comando',
    tooltip: 'Ejecutar MiPlugin'
  });
  zynk.menus.registerEditorAction({
    commandId: 'mi-comando',
    title: 'Limpiar / Fecha en cursor'
  });
}`}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
