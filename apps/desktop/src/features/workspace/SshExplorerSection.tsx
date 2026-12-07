import { useState, type DragEvent, type MouseEvent } from 'react';
import type { SshProfile, WorkspaceTreeEntry } from '@zynkide/shared';
import {
  ChevronDown,
  ChevronRight,
  Columns2,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Server,
  Terminal,
  Trash2,
  Unplug,
} from 'lucide-react';
import { makeSshUri, useZynkStore } from '../../core/store';
import { useT } from '../../core/i18n';
import { FileIcon } from '../../components/FileIcon';

function SshTreeNode({
  entry,
  depth,
  profileId,
}: {
  entry: WorkspaceTreeEntry;
  depth: number;
  profileId: string;
}) {
  const {
    sshChildCache,
    expandSshDir,
    openWorkspaceFile,
    createSshItem,
    deleteSshItem,
    workspaceActiveFile,
  } = useZynkStore();
  const [expanded, setExpanded] = useState(false);
  const [creating, setCreating] = useState<'file' | 'dir' | null>(null);
  const [draftName, setDraftName] = useState('');

  const uri = makeSshUri(profileId, entry.path);
  const active = workspaceActiveFile === uri;
  const children = sshChildCache[entry.path] ?? entry.children ?? [];

  const handleToggle = async () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !(entry.path in sshChildCache)) {
      await expandSshDir(entry.path);
    }
  };

  const handleCreateSubmit = async () => {
    const trimmed = draftName.trim().replace(/^\/+/, '');
    const mode = creating;
    setCreating(null);
    setDraftName('');
    if (!trimmed || !mode) return;
    const base = entry.path.replace(/\/+$/, '');
    await createSshItem(`${base}/${trimmed}`, mode === 'dir');
    await expandSshDir(entry.path);
  };

  const onDragStart = (e: DragEvent<HTMLElement>) => {
    e.dataTransfer.setData(
      'application/x-zynk-entry',
      JSON.stringify({ path: uri, name: entry.name, isDir: entry.isDir })
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  if (entry.isDir) {
    return (
      <div>
        <div
          draggable
          onDragStart={onDragStart}
          className="group flex items-center pr-1 hover:bg-white/[0.04]"
        >
          <button
            onClick={() => void handleToggle()}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {expanded ? (
              <ChevronDown className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            ) : (
              <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            )}
            <FileIcon name={entry.name} isDir expanded={expanded} />
            <span className="truncate">{entry.name}</span>
          </button>
          <button
            onClick={() => {
              setExpanded(true);
              setCreating('file');
              setDraftName('');
            }}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] group-hover:opacity-100"
            title="Nuevo archivo remoto"
          >
            <FilePlus className="h-3 w-3" />
          </button>
          <button
            onClick={() => {
              setExpanded(true);
              setCreating('dir');
              setDraftName('');
            }}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] group-hover:opacity-100"
            title="Nueva carpeta remota"
          >
            <FolderPlus className="h-3 w-3" />
          </button>
          <button
            onClick={() => void deleteSshItem(entry.path, true)}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
            title="Eliminar carpeta remota"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>

        {expanded && (
          <div>
            {creating && (
              <div style={{ paddingLeft: `${20 + depth * 12}px` }} className="pr-2 py-0.5">
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateSubmit();
                    if (e.key === 'Escape') setCreating(null);
                  }}
                  placeholder={creating === 'dir' ? 'carpeta...' : 'archivo.ts'}
                  className="w-full rounded border px-1.5 py-0.5 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--accent)' }}
                />
              </div>
            )}
            {children.map((ch) => (
              <SshTreeNode key={ch.path} entry={ch} depth={depth + 1} profileId={profileId} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      draggable
      onDragStart={onDragStart}
      className={`group flex items-center pr-1 transition ${
        active ? 'bg-emerald-500/15' : 'hover:bg-white/[0.04]'
      }`}
    >
      <button
        onClick={() => void openWorkspaceFile(uri)}
        onDoubleClick={() => void openWorkspaceFile(uri, { pin: true })}
        style={{ paddingLeft: `${20 + depth * 12}px` }}
        className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <FileIcon name={entry.name} />
        <span className="truncate">{entry.name}</span>
      </button>
      <button
        onClick={() => void openWorkspaceFile(uri, { target: 'right', pin: true })}
        className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-indigo-400 group-hover:opacity-100"
        title="Abrir a la derecha (Split)"
      >
        <Columns2 className="h-3 w-3" />
      </button>
      <button
        onClick={() => void deleteSshItem(entry.path, false)}
        className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
        title="Eliminar archivo remoto"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

export function SshExplorerSection({
  containerHeightPx,
  fullHeight = false,
}: {
  containerHeightPx?: number;
  fullHeight?: boolean;
}) {
  const {
    sshProfiles,
    activeSshProfileId,
    sshConnected,
    sshConnecting,
    sshCurrentFolder,
    sshTree,
    sshError,
    sshSplitPercent,
    workspaceRoot,
    setSshSplitPercent,
    saveSshProfile,
    deleteSshProfile,
    connectSshProfile,
    connectSshAsWorkspace,
    disconnectSsh,
    setSshFolder,
    refreshSshTree,
    createSshItem,
    openSshTerminalPty,
    openLocalFolder,
  } = useZynkStore();
  const t = useT();

  const [collapsed, setCollapsed] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const [creatingRootMode, setCreatingRootMode] = useState<'file' | 'dir' | null>(null);
  const [rootItemName, setRootItemName] = useState('');

  const [form, setForm] = useState<SshProfile>({
    id: '',
    name: 'Mi VPS',
    host: '',
    port: 22,
    username: 'root',
    authMethod: 'password',
    privateKeyPath: '',
    password: '',
    remoteFolder: '/home',
  });

  const activeProfile =
    sshProfiles.find((p) => p.id === activeSshProfileId) ?? sshProfiles[0] ?? null;

  const openNewForm = () => {
    setForm({
      id: `ssh-${Date.now()}`,
      name: 'VPS Producción',
      host: '',
      port: 22,
      username: 'moon',
      authMethod: 'password',
      privateKeyPath: '',
      password: '',
      remoteFolder: '/home/moon',
    });
    setEditorOpen(true);
  };

  const openEditForm = (prof: SshProfile) => {
    setForm({ ...prof });
    setEditorOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!form.host.trim() || !form.username.trim()) return;
    const saved: SshProfile = {
      ...form,
      id: form.id || `ssh-${Date.now()}`,
      name: form.name.trim() || `${form.username}@${form.host}`,
      port: Number(form.port) || 22,
      remoteFolder: form.remoteFolder.trim() || '~',
    };
    await saveSshProfile(saved);
    setEditorOpen(false);
    await connectSshProfile(saved.id, saved.remoteFolder);
  };

  const handleDividerDrag = (startEvt: MouseEvent) => {
    startEvt.preventDefault();
    const startY = startEvt.clientY;
    const initialPct = sshSplitPercent;
    const baseHeight = containerHeightPx && containerHeightPx > 240 ? containerHeightPx : 560;

    const onMove = (moveEvt: globalThis.MouseEvent) => {
      const deltaPct = ((startY - moveEvt.clientY) / baseHeight) * 100;
      setSshSplitPercent(initialPct + deltaPct);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleConfirmRootCreate = async () => {
    const trimmed = rootItemName.trim().replace(/^\/+/, '');
    const mode = creatingRootMode;
    setCreatingRootMode(null);
    setRootItemName('');
    if (!trimmed || !mode) return;
    const base = sshCurrentFolder.replace(/\/+$/, '');
    await createSshItem(`${base}/${trimmed}`, mode === 'dir');
  };

  return (
    <div
      className={fullHeight ? 'flex min-h-0 flex-1 flex-col' : 'flex shrink-0 flex-col border-t'}
      style={
        fullHeight
          ? { backgroundColor: 'var(--bg-surface)' }
          : {
              height: collapsed ? 'auto' : `${sshSplitPercent}%`,
              minHeight: collapsed ? undefined : '135px',
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }
      }
    >
      {/* Draggable Horizontal Divider */}
      {!fullHeight && (
        <div
          onMouseDown={handleDividerDrag}
          className="h-1 w-full shrink-0 cursor-row-resize bg-transparent transition hover:bg-indigo-500/50"
          title="Arrastra para redimensionar Explorador Local / SSH Remoto"
        />
      )}

      {/* Section Header */}
      <div
        className="flex h-8 shrink-0 items-center justify-between border-b px-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <button
          onClick={() => !fullHeight && setCollapsed((v) => !v)}
          className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {!fullHeight &&
            (collapsed ? (
              <ChevronRight className="h-3 w-3 shrink-0" />
            ) : (
              <ChevronDown className="h-3 w-3 shrink-0" />
            ))}
          <Server className={`h-3 w-3 shrink-0 ${sshConnected ? 'text-emerald-400' : 'text-indigo-400'}`} />
          <span className="truncate">{t.sshRemote}</span>
          {sshConnected && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
        </button>

        <div className="flex items-center gap-0.5 text-[var(--text-muted)]">
          {fullHeight && !workspaceRoot && (
            <button
              onClick={() => void openLocalFolder()}
              className="mr-1 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              title="Abrir una carpeta local además de SSH"
            >
              + Local
            </button>
          )}
          <button
            onClick={openNewForm}
            className="rounded p-1 hover:text-[var(--text-primary)]"
            title="Añadir conexión SSH"
          >
            <Plus className="h-3 w-3" />
          </button>
          {activeProfile && (
            <button
              onClick={() => openEditForm(activeProfile)}
              className="rounded p-1 hover:text-[var(--text-primary)]"
              title="Editar perfil SSH"
            >
              <Pencil className="h-2.5 w-2.5" />
            </button>
          )}
          {sshConnected && (
            <>
              <button
                onClick={openSshTerminalPty}
                className="rounded p-1 text-emerald-400 hover:bg-white/[0.06]"
                title="Abrir Terminal SSH interactiva"
              >
                <Terminal className="h-3 w-3" />
              </button>
              <button
                onClick={() => void refreshSshTree()}
                className="rounded p-1 hover:text-[var(--text-primary)]"
                title="Actualizar árbol SSH"
              >
                <RefreshCw className="h-2.5 w-2.5" />
              </button>
              <button
                onClick={disconnectSsh}
                className="rounded p-1 hover:text-red-400"
                title={t.sshDisconnect}
              >
                <Unplug className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {(!collapsed || fullHeight) && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {editorOpen ? (
            <div className="space-y-1.5 overflow-y-auto p-2.5 text-[11px]">
              <div className="flex items-center justify-between font-medium text-[var(--text-primary)]">
                <span>Perfil SSH</span>
                {form.id && sshProfiles.some((p) => p.id === form.id) && (
                  <button
                    onClick={() => {
                      void deleteSshProfile(form.id);
                      setEditorOpen(false);
                    }}
                    className="text-[10px] text-red-400 hover:underline"
                  >
                    Eliminar
                  </button>
                )}
              </div>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nombre (ej. VPS Zynk)"
                className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
              <div className="flex gap-1">
                <input
                  value={form.host}
                  onChange={(e) => setForm({ ...form, host: e.target.value })}
                  placeholder="Host / IP"
                  className="min-w-0 flex-1 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
                <input
                  type="number"
                  value={form.port}
                  onChange={(e) => setForm({ ...form, port: Number(e.target.value) || 22 })}
                  placeholder="22"
                  className="w-14 rounded border px-1.5 py-1 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="Usuario (ej. moon)"
                className="w-full rounded border px-2 py-1 font-mono text-[11px] outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
              <select
                value={form.authMethod}
                onChange={(e) =>
                  setForm({ ...form, authMethod: e.target.value as 'key' | 'password' })
                }
                className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              >
                <option value="password">Contraseña</option>
                <option value="key">Clave privada (~/.ssh/...)</option>
              </select>
              {form.authMethod === 'password' ? (
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Contraseña SSH"
                  className="w-full rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              ) : (
                <input
                  value={form.privateKeyPath}
                  onChange={(e) => setForm({ ...form, privateKeyPath: e.target.value })}
                  placeholder="Ruta clave privada (opcional)"
                  className="w-full rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              )}
              <input
                value={form.remoteFolder}
                onChange={(e) => setForm({ ...form, remoteFolder: e.target.value })}
                placeholder="Carpeta remota (/home/moon/...)"
                className="w-full rounded border px-2 py-1 font-mono text-[11px] outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  onClick={() => setEditorOpen(false)}
                  className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] text-[var(--text-secondary)]"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => void handleSaveProfile()}
                  className="rounded bg-indigo-600 px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-indigo-500"
                >
                  Guardar y conectar
                </button>
              </div>
            </div>
          ) : sshProfiles.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-3 text-center text-[11px] text-[var(--text-muted)]">
              <span>Conecta tu VPS o servidor Linux y establece una carpeta remota.</span>
              <button
                onClick={openNewForm}
                className="flex items-center gap-1 rounded bg-indigo-600/90 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                <Plug className="h-3 w-3" />
                Configurar SSH
              </button>
            </div>
          ) : (
            <>
              {/* Profile Selector + Connect + Remote Folder Bar */}
              <div className="space-y-1.5 border-b p-2 text-[11px]" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-1">
                  <select
                    value={activeProfile?.id ?? ''}
                    onChange={(e) => {
                      setFolderDraft('');
                      void connectSshProfile(e.target.value);
                    }}
                    className="min-w-0 flex-1 truncate rounded border px-1.5 py-1 text-[11px] outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    {sshProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.username}@{p.host})
                      </option>
                    ))}
                  </select>
                  {!sshConnected && activeProfile && (
                    <button
                      disabled={sshConnecting}
                      onClick={() => void connectSshProfile(activeProfile.id)}
                      className="rounded bg-indigo-600 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      {sshConnecting ? t.sshConnecting : t.sshConnect}
                    </button>
                  )}
                  {sshConnected && !fullHeight && activeProfile && (
                    <button
                      onClick={() => void connectSshAsWorkspace(activeProfile.id)}
                      className="rounded border border-emerald-500/35 px-1.5 py-0.5 text-[9.5px] text-emerald-300 hover:bg-emerald-500/10"
                      title={t.sshOpenAsWorkspace}
                    >
                      Workspace
                    </button>
                  )}
                </div>

                {sshConnected && (
                  <div className="flex items-center gap-1">
                    <FolderOpen className="h-3 w-3 shrink-0 text-emerald-400" />
                    <input
                      value={folderDraft || sshCurrentFolder}
                      onChange={(e) => setFolderDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (folderDraft || sshCurrentFolder).trim()) {
                          void setSshFolder((folderDraft || sshCurrentFolder).trim());
                          setFolderDraft('');
                        }
                      }}
                      placeholder="/ruta/carpeta"
                      className="min-w-0 flex-1 rounded border px-1.5 py-0.5 font-mono text-[10.5px] outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    />
                    <button
                      onClick={() => {
                        const target = (folderDraft || sshCurrentFolder).trim();
                        if (target) {
                          void setSshFolder(target);
                          setFolderDraft('');
                        }
                      }}
                      className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      title="Establecer carpeta remota"
                    >
                      Ir
                    </button>
                    <button
                      onClick={() => {
                        setCreatingRootMode('file');
                        setRootItemName('');
                      }}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="Nuevo archivo en carpeta SSH"
                    >
                      <FilePlus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => {
                        setCreatingRootMode('dir');
                        setRootItemName('');
                      }}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="Nueva carpeta en carpeta SSH"
                    >
                      <FolderPlus className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {sshError && (
                  <div className="truncate font-mono text-[10px] text-red-400" title={sshError}>
                    {sshError}
                  </div>
                )}
              </div>

              {creatingRootMode && (
                <div className="border-b px-2 py-1" style={{ borderColor: 'var(--border-hairline)' }}>
                  <input
                    autoFocus
                    value={rootItemName}
                    onChange={(e) => setRootItemName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleConfirmRootCreate();
                      if (e.key === 'Escape') setCreatingRootMode(null);
                    }}
                    placeholder={creatingRootMode === 'dir' ? 'carpeta...' : 'archivo.ts'}
                    className="w-full rounded border px-1.5 py-0.5 font-mono text-[11px] outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--accent)' }}
                  />
                </div>
              )}

              <div className="flex-1 overflow-y-auto py-1">
                {sshConnected && activeProfile ? (
                  sshTree.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-[var(--text-muted)]">
                      Carpeta remota vacía.
                    </div>
                  ) : (
                    sshTree.map((entry) => (
                      <SshTreeNode
                        key={entry.path}
                        entry={entry}
                        depth={0}
                        profileId={activeProfile.id}
                      />
                    ))
                  )
                ) : (
                  <div className="px-3 py-2 text-[11px] text-[var(--text-muted)]">
                    Pulsa Conectar para explorar archivos de {activeProfile?.host}.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
