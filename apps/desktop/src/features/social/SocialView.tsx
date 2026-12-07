import { useState } from 'react';
import {
  Award,
  Check,
  Circle,
  Cloud,
  Code2,
  Copy,
  Flame,
  FolderCode,
  LogOut,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Terminal,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { GitHubIcon } from '../../components/GitHubIcon';
import { checkServerHealth } from '../../core/apiClient';
import { useT } from '../../core/i18n';
import { VIRTUAL_DEMO_ROOT } from '../../core/virtualWorkspace';
import { createWorkspaceEntry, writeWorkspaceFile } from '../../core/bridge';
import { useZynkStore } from '../../core/store';

const LOCAL_ACHIEVEMENTS = [
  { key: 'first_mission', name: 'Primer Paso', description: 'Completa tu primera misión', icon: Code2 },
  { key: 'bug_hunter', name: 'Caza-Bugs', description: 'Resuelve un reto Bug Hunt', icon: ShieldCheck },
  { key: 'bot_builder', name: 'Bot Architect', description: 'Completa una misión de Bots', icon: Terminal },
  { key: 'five_missions', name: 'En Racha', description: 'Completa 5 misiones distintas', icon: Flame },
];

export function SocialView() {
  const {
    serverUrl,
    currentUser,
    githubUser,
    xp,
    currentStreak,
    completedMissionIds,
    friends,
    presenceUsers,
    achievements,
    snippetFeed,
    previewSnippet,
    workspaceRoot,
    loginSocial,
    registerSocial,
    logoutSocial,
    refreshSocialData,
    sendFriendReq,
    acceptFriendReq,
    removeFriendReq,
    openSnippetBySlug,
    closeSnippetPreview,
    setWorkspaceCollabRoomId,
    openLocalFolder,
    openWorkspaceFile,
    refreshWorkspaceTree,
    setView,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'ok' | 'err'>('idle');

  const handleAuth = async () => {
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginSocial(username || email, password);
      } else {
        await registerSocial(username, email, password);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddFriend = async () => {
    if (!friendQuery.trim()) return;
    try {
      await sendFriendReq(friendQuery);
      setFriendQuery('');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleStartLiveCollabWith = (friendName: string) => {
    const room = `pair-${(currentUser?.username ?? 'dev').slice(0, 5)}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    setWorkspaceCollabRoomId(room);
    navigator.clipboard?.writeText(room).catch(() => {});
    setView('editor');
    pushToast(
      'success',
      `Sala Live Share ${room} copiada. Pásasela a @${friendName} en el IDE.`
    );
  };

  const handleImportSnippetToIde = async () => {
    if (!previewSnippet) return;
    let targetRoot = workspaceRoot;
    if (!targetRoot) {
      await openLocalFolder(VIRTUAL_DEMO_ROOT);
      targetRoot = VIRTUAL_DEMO_ROOT;
    }
    const firstFile = previewSnippet.files_json[0];
    if (!firstFile || !targetRoot) return;
    const safeName = `snippets/${previewSnippet.slug}-${firstFile.name.split(/[/\\]/).pop()}`;
    try {
      const created = await createWorkspaceEntry(targetRoot, safeName, false);
      await writeWorkspaceFile(targetRoot, created, firstFile.content);
      await refreshWorkspaceTree();
      await openWorkspaceFile(created);
      setView('editor');
      pushToast('success', `Snippet importado en el IDE: ${safeName}`);
    } catch (err) {
      pushToast('error', String(err));
    }
  };

  const checkCloud = async () => {
    try {
      await checkServerHealth(serverUrl);
      setCloudStatus('ok');
      pushToast('success', 'Zynk Cloud conectado');
    } catch {
      setCloudStatus('err');
      pushToast('error', 'Sin conexión con Zynk Cloud');
    }
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Top Bar: Single Official Zynk Cloud Indicator */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b pb-5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h1 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
              <Users className="h-4 w-4 text-sky-400" />
              {t.navSocial} · ZynkIDE
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Conecta con otros desarrolladores, comparte snippets en el IDE, programa en vivo con Live Share Yjs y desbloquea logros.
            </p>
          </div>

          <button
            onClick={() => void checkCloud()}
            className="flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition hover:border-indigo-500/40"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            title="Servidor oficial único de ZynkIDE"
          >
            <Cloud
              className={`h-3.5 w-3.5 ${
                cloudStatus === 'err' ? 'text-red-400' : 'text-emerald-400'
              }`}
            />
            <span>Zynk Cloud</span>
          </button>
        </div>

        {/* Auth or Modern Dev Profile Card */}
        {!currentUser ? (
          <section
            className="grid grid-cols-1 gap-6 rounded-xl border p-6 md:grid-cols-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Tu perfil único en Zynk Cloud
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Inicia sesión para guardar tu perfil de programador ({xp} XP · racha {currentStreak}d), añadir amigos con tu código único, publicar extensiones en el Marketplace y activar salas Live Share.
              </p>
              {githubUser && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                  <GitHubIcon className="h-3.5 w-3.5 text-white" />
                  GitHub vinculado localmente: @{githubUser.login}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div
                className="flex gap-4 border-b pb-2 text-xs"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <button
                  onClick={() => setMode('login')}
                  className={
                    mode === 'login' ? 'font-medium text-indigo-400' : 'text-[var(--text-muted)]'
                  }
                >
                  Iniciar sesión
                </button>
                <button
                  onClick={() => setMode('register')}
                  className={
                    mode === 'register'
                      ? 'font-medium text-indigo-400'
                      : 'text-[var(--text-muted)]'
                  }
                >
                  Crear cuenta
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={mode === 'login' ? 'Usuario o email' : 'Username (ej. jordi)'}
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                {mode === 'register' && (
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    className="w-full rounded border px-2.5 py-1.5 outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                )}
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAuth();
                  }}
                  placeholder="Contraseña (mín. 6 caracteres)"
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <button
                  onClick={() => void handleAuth()}
                  disabled={busy}
                  className="w-full rounded bg-indigo-600 py-2 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busy ? 'Conectando...' : mode === 'login' ? 'Entrar a Zynk Cloud' : 'Crear cuenta'}
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section
            className="flex flex-col justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-4">
              {githubUser?.avatarUrl ? (
                <img
                  src={githubUser.avatarUrl}
                  alt={currentUser.username}
                  className="h-12 w-12 rounded-xl border border-indigo-500/30 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 font-mono text-base font-bold text-indigo-300">
                  {currentUser.username[0]?.toUpperCase()}
                </div>
              )}

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    @{currentUser.username}
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(currentUser.friend_code).catch(() => {});
                      pushToast('info', 'Código amigo copiado');
                    }}
                    className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {currentUser.friend_code}
                    <Copy className="h-2.5 w-2.5" />
                  </button>
                  {githubUser && (
                    <span className="flex items-center gap-1 rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                      <GitHubIcon className="h-3 w-3" />@{githubUser.login}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 font-mono text-[11px] text-[var(--text-secondary)]">
                  <span>{xp} XP</span>
                  <span className="flex items-center gap-1">
                    <Flame className="h-3 w-3 text-amber-400" />
                    {currentStreak}d racha
                  </span>
                  <span>{friends.filter((f) => f.status === 'accepted').length} amigos</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => void refreshSocialData()}
                className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sincronizar
              </button>
              <button
                onClick={() => void logoutSocial()}
                className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Salir
              </button>
            </div>
          </section>
        )}

        {/* Friends Activity + Community Snippets Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Friends & Live Share */}
          <section
            className="space-y-4 rounded-xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Amigos & Pair Programming
              </span>
              <span className="font-mono text-[10.5px] text-emerald-400">
                {presenceUsers.length} en línea
              </span>
            </div>

            {currentUser && (
              <div className="flex gap-1.5">
                <input
                  value={friendQuery}
                  onChange={(e) => setFriendQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddFriend();
                  }}
                  placeholder="@username o código ZYNK-XXXX"
                  className="flex-1 rounded border px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <button
                  onClick={() => void handleAddFriend()}
                  className="flex items-center gap-1 rounded bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Añadir
                </button>
              </div>
            )}

            <div className="divide-y divide-white/[0.06]" style={{ borderColor: 'var(--border-hairline)' }}>
              {friends.length === 0 ? (
                <div className="py-5 text-xs text-[var(--text-muted)]">
                  {currentUser
                    ? 'Añade amigos con su @username o código ZYNK-XXXX para programar juntos en vivo.'
                    : 'Inicia sesión para conectar con amigos e invitarles a Live Share.'}
                </div>
              ) : (
                friends.map((f) => {
                  const live = presenceUsers.find((p) => p.userId === f.friend_user_id);
                  const incomingPending =
                    f.status === 'pending' && f.requester_id !== currentUser?.id;
                  return (
                    <div
                      key={f.friendship_id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                          <Circle
                            className={`h-2 w-2 shrink-0 ${
                              live ? 'fill-emerald-500 text-emerald-500' : 'fill-zinc-600 text-zinc-600'
                            }`}
                          />
                          <span className="truncate">@{f.username}</span>
                          {f.status === 'pending' && (
                            <span className="text-[10px] text-amber-400">
                              ({incomingPending ? 'te invitó' : 'pendiente'})
                            </span>
                          )}
                        </div>
                        <div className="pl-4 text-[11px] text-[var(--text-muted)]">
                          {live?.missionTitle
                            ? `En Aprender: ${live.missionTitle}`
                            : live?.status === 'coding'
                              ? 'Programando en el IDE'
                              : live
                                ? 'En línea'
                                : `${f.xp} XP · Desconectado`}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {f.status === 'accepted' && (
                          <button
                            onClick={() => handleStartLiveCollabWith(f.username)}
                            className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] text-indigo-300 hover:border-indigo-500/40"
                            title="Crear sala Live Share e invitar"
                          >
                            <Share2 className="h-3 w-3" />
                            Live Share
                          </button>
                        )}
                        {incomingPending && (
                          <button
                            onClick={() => void acceptFriendReq(f.friendship_id)}
                            className="rounded border border-emerald-500/40 bg-emerald-500/10 p-1 text-emerald-400"
                            title="Aceptar"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => void removeFriendReq(f.friendship_id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-red-400"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Community Snippets */}
          <section
            className="space-y-4 rounded-xl border p-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Snippets compartidos
              </span>
              <div className="flex gap-1.5">
                <input
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && slugInput) void openSnippetBySlug(slugInput);
                  }}
                  placeholder="Código snippet..."
                  className="w-36 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <button
                  onClick={() => slugInput && void openSnippetBySlug(slugInput)}
                  className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:border-indigo-500/40"
                >
                  <Search className="h-3 w-3" />
                  Abrir
                </button>
              </div>
            </div>

            {previewSnippet ? (
              <div
                className="space-y-3 rounded-lg border p-3.5"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'rgba(99, 102, 241, 0.4)' }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {previewSnippet.title}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      por @{previewSnippet.author?.username ?? 'anónimo'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => void handleImportSnippetToIde()}
                      className="flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-indigo-500"
                    >
                      <FolderCode className="h-3 w-3" />
                      Abrir en mi IDE
                    </button>
                    <button
                      onClick={closeSnippetPreview}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {previewSnippet.files_json.map((f) => (
                  <pre
                    key={f.name}
                    className="selectable-text max-h-44 overflow-auto rounded border p-2.5 font-mono text-[11px] text-[var(--text-secondary)]"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    {f.content}
                  </pre>
                ))}
              </div>
            ) : snippetFeed.length === 0 ? (
              <div className="py-5 text-xs text-[var(--text-muted)]">
                Todavía no hay snippets compartidos en tu red.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]" style={{ borderColor: 'var(--border-hairline)' }}>
                {snippetFeed.map((s) => (
                  <button
                    key={s.slug}
                    onClick={() => void openSnippetBySlug(s.slug)}
                    className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:bg-white/[0.02]"
                  >
                    <span>
                      <span className="font-medium text-[var(--text-primary)]">{s.title}</span>
                      <span className="ml-2 text-[var(--text-muted)]">@{s.username}</span>
                    </span>
                    <span className="font-mono text-[11px] text-indigo-400">{s.slug}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Visual Achievements */}
        <section className="space-y-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <Award className="h-3.5 w-3.5 text-amber-400" />
            Logros de desarrollador
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(achievements.length > 0
              ? achievements
              : LOCAL_ACHIEVEMENTS.map((a) => ({
                  ...a,
                  unlocked:
                    (a.key === 'first_mission' && completedMissionIds.length > 0) ||
                    (a.key === 'bug_hunter' && completedMissionIds.some((id) => id.includes('bug'))) ||
                    (a.key === 'bot_builder' && completedMissionIds.some((id) => id.startsWith('bot-'))) ||
                    (a.key === 'five_missions' && completedMissionIds.length >= 5),
                  unlockedAt: null,
                }))
            ).map((item) => (
              <div
                key={item.key}
                className={`rounded-lg border p-3.5 text-xs ${
                  item.unlocked ? 'border-emerald-500/30' : 'opacity-50'
                }`}
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: item.unlocked ? undefined : 'var(--border-hairline)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">{item.name}</span>
                  <span className="font-mono text-[11px] text-emerald-400">
                    {item.unlocked ? '✓' : '—'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
